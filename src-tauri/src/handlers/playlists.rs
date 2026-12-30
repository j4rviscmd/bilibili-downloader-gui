use std::collections::HashMap;

use tauri::AppHandle;
use tokio::time::{sleep, Duration};

use crate::handlers::bilibili::{build_cookie_header, fetch_wbi_view, BiliApi};
use crate::handlers::cookie::read_cookie;
use crate::models::bilibili_api::{
    NavNumApiResponse, PlaylistArchive, SeasonMeta, SeasonsArchivesListApiResponse,
    SeriesArchivesApiResponse, SeriesMeta, SeriesMetaApiResponse, UserCardApiResponse,
};
use crate::models::frontend_dto::{
    Playlist, PlaylistOwner, PlaylistPart, PlaylistRef, PlaylistVideo, SpacePage,
};

const PAGE_SIZE: usize = 100;
const MAX_PAGES: i32 = 100;
// Why: the season/series list endpoints are risk-controlled (-352 per
// references/bilibili-api-docs/docs/video/collection.md; mapped to
// ERR::RATE_LIMITED in playlist_error), so pages after the first are
// paced (issue #1065).
const PAGE_DELAY: Duration = Duration::from_millis(250);

pub async fn fetch_playlist(app: &AppHandle, playlist: PlaylistRef) -> Result<Playlist, String> {
    let cookies = read_cookie(app)?.unwrap_or_default();
    let api = BiliApi::from_cookie_header(build_cookie_header(&cookies))?;
    fetch_playlist_via(&api, &playlist).await
}

pub async fn fetch_space_page(app: &AppHandle, mid: i64, pn: i32) -> Result<SpacePage, String> {
    let cookies = read_cookie(app)?.unwrap_or_default();
    let api = BiliApi::from_cookie_header(build_cookie_header(&cookies))?;
    fetch_space_page_via(&api, mid, pn).await
}

async fn video_in_season(api: &BiliApi, bvid: &str, season_id: i64) -> Result<bool, String> {
    let body = fetch_wbi_view(api, bvid).await?;
    Ok(body
        .data
        .and_then(|data| data.ugc_season)
        .is_some_and(|season| season.id == season_id))
}

async fn fetch_playlist_via(api: &BiliApi, playlist: &PlaylistRef) -> Result<Playlist, String> {
    if playlist.kind == "space" {
        return fetch_space(api, playlist.id, 1).await;
    }
    // Why: an untyped ("auto") sid is ambiguous — season and series ids are
    // independent per-uploader numbering, so a series id is only accepted
    // when its meta owner (mid) matches the link; anything else falls back
    // to the season endpoint, with bvid membership resolving /list links
    // (issue #1065).
    let series_meta = match playlist.kind.as_str() {
        "season" => None,
        "series" => Some(fetch_series_meta(api, playlist.id).await?),
        _ => {
            let season_member = match (playlist.mid, playlist.bvid.as_deref()) {
                (None, Some(bvid)) => match video_in_season(api, bvid, playlist.id).await {
                    Ok(member) => member,
                    // Deleted/unavailable anchor video (-404) is a
                    // non-member; transient lookup failures propagate.
                    Err(err) if err.contains("ERR::VIDEO_NOT_FOUND") => false,
                    Err(err) => return Err(err),
                },
                _ => false,
            };
            match (playlist.mid, playlist.bvid.as_deref(), season_member) {
                (Some(mid), _, _) => match fetch_series_meta(api, playlist.id).await {
                    Ok(meta) if mid == meta.mid => Some(meta),
                    Ok(_) => None,
                    Err(err) if err.contains("ERR::PLAYLIST_NOT_FOUND") => None,
                    Err(err) => return Err(err),
                },
                (_, _, true) => None,
                (_, _, false) => match fetch_series_meta(api, playlist.id).await {
                    Ok(meta) => Some(meta),
                    Err(err) if err.contains("ERR::PLAYLIST_NOT_FOUND") => None,
                    Err(err) => return Err(err),
                },
            }
        }
    };

    match series_meta {
        Some(meta) => fetch_series(api, playlist.id, meta).await,
        None => fetch_season(api, playlist.id, playlist.mid).await,
    }
}

fn playlist_error(code: i64) -> String {
    // Note: 147002 is bilibili's "视频列表已失效" (playlist expired/removed)
    // code, seen on the series endpoint — treated as not-found like -404
    // (issue #1065).
    // Note: -799 is "too many requests" and -412 is an IP-level risk-control
    // block (references/bilibili-api-docs/docs/misc/errcode.md).
    match code {
        -101 => "ERR::UNAUTHORIZED".to_string(),
        -799 | -352 | -412 => "ERR::RATE_LIMITED".to_string(),
        -404 | 147002 => "ERR::PLAYLIST_NOT_FOUND".to_string(),
        _ => "ERR::API_ERROR".to_string(),
    }
}

async fn get_json<T: serde::de::DeserializeOwned>(api: &BiliApi, path: &str) -> Result<T, String> {
    api.get(path)
        .await?
        .json::<T>()
        .await
        .map_err(|e| format!("Failed to parse playlist response JSON: {e}"))
}

async fn fetch_series_meta(api: &BiliApi, id: i64) -> Result<SeriesMeta, String> {
    let body: SeriesMetaApiResponse =
        get_json(api, &format!("/x/series/series?series_id={id}")).await?;
    if body.code != 0 {
        return Err(playlist_error(body.code));
    }
    body.data
        .and_then(|d| d.meta)
        .ok_or_else(|| "No data in response".to_string())
}

async fn fetch_series(api: &BiliApi, id: i64, meta: SeriesMeta) -> Result<Playlist, String> {
    let mut archives: Vec<PlaylistArchive> = Vec::new();
    for pn in 1..=MAX_PAGES {
        if pn > 1 {
            sleep(PAGE_DELAY).await;
        }
        let body: SeriesArchivesApiResponse = get_json(
            api,
            &format!(
                "/x/series/archives?mid={}&series_id={id}&pn={pn}&ps={PAGE_SIZE}",
                meta.mid
            ),
        )
        .await?;
        if body.code != 0 {
            return Err(playlist_error(body.code));
        }
        let data = body.data.ok_or_else(|| "No data in response".to_string())?;
        let page_archives = data.archives.unwrap_or_default();
        let fetched = page_archives.len();
        archives.extend(page_archives);
        let reached_total = data
            .page
            .map(|p| p.size > 0 && (p.num * p.size) as i64 >= p.total)
            .unwrap_or(false);
        if reached_total || fetched < PAGE_SIZE {
            break;
        }
    }

    let owner = fetch_owner(api, meta.mid).await;
    Ok(Playlist {
        kind: "series".to_string(),
        id,
        title: meta.name,
        cover: archives.first().map(|a| a.pic.clone()),
        description: meta.description,
        owner,
        pubdate: meta.ctime,
        total: archives.len() as i64,
        videos: archives.iter().map(|a| to_video(a, None)).collect(),
        next_page: None,
    })
}

async fn fetch_space(api: &BiliApi, mid: i64, pn: i32) -> Result<Playlist, String> {
    let page = fetch_space_page_via(api, mid, pn).await?;
    // Why: scroll-loaded later pages reuse the cached first-page metadata, so
    // only pn == 1 spends the card/navnum requests
    // (space_page_fetches_only_its_page_without_owner).
    let (owner, title, cover, total) = if pn == 1 {
        let owner = fetch_owner(api, mid).await;
        // Why: upload lists work logged out; when the card request fails, use
        // the mid so the header and default subfolder still have a title
        // (space_works_logged_out_and_falls_back_to_mid_without_a_card).
        let title = owner
            .as_ref()
            .map(|o| o.name.clone())
            .unwrap_or_else(|| mid.to_string());
        let cover = page.videos.first().map(|v| v.cover.clone());
        let total = fetch_upload_count(api, mid).await.unwrap_or(page.total);
        (owner, title, cover, total)
    } else {
        (None, String::new(), None, page.total)
    };
    Ok(Playlist {
        kind: "space".to_string(),
        id: mid,
        title,
        cover,
        description: None,
        owner,
        pubdate: None,
        total,
        videos: page.videos,
        next_page: page.next_page,
    })
}

// Note: navnum's video count excludes deleted videos and takes precedence
// over the list endpoint's page.total
// (space_first_page_fetches_one_page_and_owner; e2e-tests/local/playlist.local.e2e.ts).
async fn fetch_upload_count(api: &BiliApi, mid: i64) -> Option<i64> {
    let body: NavNumApiResponse = get_json(api, &format!("/x/space/navnum?mid={mid}"))
        .await
        .ok()?;
    if body.code != 0 {
        return None;
    }
    body.data.map(|d| d.video)
}

async fn fetch_space_page_via(api: &BiliApi, mid: i64, pn: i32) -> Result<SpacePage, String> {
    let body: SeriesArchivesApiResponse = get_json(
        api,
        &format!("/x/series/recArchivesByKeywords?mid={mid}&keywords=&ps={PAGE_SIZE}&pn={pn}"),
    )
    .await?;
    if body.code != 0 {
        return Err(playlist_error(body.code));
    }
    let data = body.data.ok_or_else(|| "No data in response".to_string())?;
    let page_info = data.page;
    let archives = data.archives.unwrap_or_default();
    let total = page_info
        .as_ref()
        .map(|p| p.total)
        .filter(|t| *t > 0)
        .unwrap_or(archives.len() as i64);
    // Why: the endpoint can return fewer than `ps` items while later pages
    // still exist, so completeness is decided by page.num * page.size <
    // page.total, not by the returned count (space_short_page_keeps_next_page).
    let next_page = page_info
        .as_ref()
        .filter(|p| p.size > 0 && ((p.num * p.size) as i64) < p.total && !archives.is_empty())
        .map(|_| pn + 1);
    Ok(SpacePage {
        total,
        videos: archives.iter().map(|a| to_video(a, None)).collect(),
        next_page,
    })
}

async fn fetch_season(api: &BiliApi, id: i64, mid: Option<i64>) -> Result<Playlist, String> {
    let mut archives: Vec<PlaylistArchive> = Vec::new();
    let mut meta: Option<SeasonMeta> = None;
    for page_num in 1..=MAX_PAGES {
        if page_num > 1 {
            sleep(PAGE_DELAY).await;
        }
        let body: SeasonsArchivesListApiResponse = get_json(
            api,
            &format!(
                "/x/polymer/web-space/seasons_archives_list?mid={mid}&season_id={id}&page_num={page_num}&page_size={PAGE_SIZE}",
                mid = mid.unwrap_or(0),
            ),
        )
        .await?;
        if body.code != 0 {
            return Err(playlist_error(body.code));
        }
        let data = body.data.ok_or_else(|| "No data in response".to_string())?;
        if meta.is_none() {
            meta = data.meta;
        }
        let page_archives = data.archives.unwrap_or_default();
        let fetched = page_archives.len();
        archives.extend(page_archives);
        let reached_total = data
            .page
            .map(|p| p.total > 0 && archives.len() as i64 >= p.total)
            .unwrap_or(false);
        if reached_total || fetched < PAGE_SIZE {
            break;
        }
    }
    let meta = meta.ok_or_else(|| "No data in response".to_string())?;

    let parts = match archives.first() {
        Some(first) => season_parts(api, &first.bvid).await,
        None => None,
    };
    let owner = fetch_owner(api, meta.mid).await;

    Ok(Playlist {
        kind: "season".to_string(),
        id,
        title: meta.name,
        cover: meta.cover,
        description: meta.description,
        owner,
        pubdate: meta.ptime,
        total: archives.len() as i64,
        videos: archives
            .iter()
            .map(|a| {
                let video_parts = parts
                    .as_ref()
                    .and_then(|m| m.get(&a.bvid))
                    .filter(|v| !v.is_empty())
                    .map(|v| v.as_slice());
                to_video(a, video_parts)
            })
            .collect(),
        next_page: None,
    })
}

// Why: any season episode's wbi/view payload embeds the whole ugc_season
// incl. every episode's pages, so ONE request fills parts for the entire
// playlist; series listing endpoints carry no pages, which is why series
// videos keep parts: null and fetch them on demand (issue #1065).
async fn season_parts(api: &BiliApi, bvid: &str) -> Option<HashMap<String, Vec<PlaylistPart>>> {
    let body = fetch_wbi_view(api, bvid).await.ok()?;
    let season = body.data?.ugc_season?;
    Some(
        season
            .sections
            .iter()
            .flat_map(|s| s.episodes.iter())
            .map(|ep| {
                let parts = ep
                    .pages
                    .iter()
                    .map(|p| PlaylistPart {
                        cid: p.cid,
                        page: p.page,
                        title: p.part.clone(),
                        duration: p.duration,
                    })
                    .collect();
                (ep.bvid.clone(), parts)
            })
            .collect(),
    )
}

async fn fetch_owner(api: &BiliApi, mid: i64) -> Option<PlaylistOwner> {
    let body: UserCardApiResponse = get_json(api, &format!("/x/web-interface/card?mid={mid}"))
        .await
        .ok()?;
    if body.code != 0 {
        return None;
    }
    let card = body.data?.card?;
    Some(PlaylistOwner {
        mid,
        name: card.name,
        face: card.face,
    })
}

fn to_video(a: &PlaylistArchive, parts: Option<&[PlaylistPart]>) -> PlaylistVideo {
    PlaylistVideo {
        bvid: a.bvid.clone(),
        aid: a.aid,
        title: a.title.clone(),
        cover: a.pic.clone(),
        duration: a.duration,
        pubdate: a.pubdate,
        view_count: Some(a.stat.view),
        part_count: parts.map(|p| p.len() as i64),
        parts: parts.map(|p| p.to_vec()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::handlers::bilibili::{build_client, tests::nav_wbi_mock_body};
    use wiremock::matchers::{method, path, query_param};
    use wiremock::{Mock, MockServer, ResponseTemplate};

    fn api_at(base: &str, cookie: &str) -> BiliApi {
        BiliApi::new(build_client().unwrap(), base, cookie)
    }

    fn archive(bvid: &str, title: &str) -> serde_json::Value {
        serde_json::json!({
            "aid": 1, "bvid": bvid, "title": title, "pic": "https://pic/x.jpg",
            "duration": 60, "pubdate": 1700000000, "stat": { "view": 5 }
        })
    }

    fn season_body(archives: Vec<serde_json::Value>, total: i64) -> serde_json::Value {
        serde_json::json!({
            "code": 0, "message": "OK",
            "data": {
                "archives": archives,
                "meta": {
                    "season_id": 587216, "mid": 37737161, "name": "拾枝杂谈",
                    "cover": "https://c/x.jpg", "description": "d", "total": total,
                    "ptime": 1700000000
                },
                "page": { "page_num": 1, "page_size": 100, "total": total }
            }
        })
    }

    fn series_body(code: i64) -> serde_json::Value {
        serde_json::json!({
            "code": code, "message": "0",
            "data": { "meta": {
                "series_id": 534501, "mid": 39665558, "name": "易懂教程",
                "description": "", "total": 1, "ctime": 1600000000
            } }
        })
    }

    async fn mount_common(server: &MockServer) {
        Mock::given(method("GET"))
            .and(path("/x/web-interface/nav"))
            .respond_with(ResponseTemplate::new(200).set_body_json(nav_wbi_mock_body()))
            .mount(server)
            .await;
        Mock::given(method("GET"))
            .and(path("/x/web-interface/card"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "code": 0, "data": { "card": { "name": "u", "face": "https://face/u.jpg" } }
            })))
            .mount(server)
            .await;
    }

    fn season_ref() -> PlaylistRef {
        PlaylistRef {
            kind: "season".into(),
            id: 587216,
            mid: Some(37737161),
            bvid: None,
        }
    }

    fn space_ref() -> PlaylistRef {
        PlaylistRef {
            kind: "space".into(),
            id: 42,
            mid: Some(42),
            bvid: None,
        }
    }

    async fn mount_uploads(
        server: &MockServer,
        pn: i32,
        archives: Vec<serde_json::Value>,
        total: i64,
    ) {
        Mock::given(method("GET"))
            .and(path("/x/series/recArchivesByKeywords"))
            .and(query_param("mid", "42"))
            .and(query_param("ps", "100"))
            .and(query_param("pn", pn.to_string()))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "code": 0, "message": "0",
                "data": {
                    "archives": archives,
                    "page": { "num": pn, "size": 100, "total": total }
                }
            })))
            .mount(server)
            .await;
    }

    fn upload_batch(range: std::ops::Range<i32>) -> Vec<serde_json::Value> {
        range.map(|i| archive(&format!("BV{i}"), "v")).collect()
    }

    async fn mount_navnum(server: &MockServer, video: i64) {
        Mock::given(method("GET"))
            .and(path("/x/space/navnum"))
            .and(query_param("mid", "42"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "code": 0, "message": "0", "data": { "video": video }
            })))
            .mount(server)
            .await;
    }

    async fn mount_season_list(server: &MockServer, body: serde_json::Value) {
        Mock::given(method("GET"))
            .and(path("/x/polymer/web-space/seasons_archives_list"))
            .and(query_param("season_id", "587216"))
            .respond_with(ResponseTemplate::new(200).set_body_json(body))
            .mount(server)
            .await;
    }

    #[tokio::test]
    async fn season_reads_all_pages_and_parts_from_ugc_season() {
        let server = MockServer::start().await;
        mount_common(&server).await;
        mount_season_list(
            &server,
            season_body(vec![archive("BV1", "v1"), archive("BV2", "v2")], 2),
        )
        .await;
        Mock::given(method("GET"))
            .and(path("/x/web-interface/wbi/view"))
            .and(query_param("bvid", "BV1"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "code": 0, "message": "0",
                "data": {
                    "bvid": "BV1", "title": "v1", "pic": "p", "cid": 11,
                    "ugc_season": {
                        "id": 587216, "title": "拾枝杂谈", "mid": 37737161, "ep_count": 2,
                        "sections": [ { "episodes": [ {
                            "bvid": "BV1", "aid": 1, "title": "v1",
                            "pages": [
                                { "cid": 11, "page": 1, "part": "P1", "duration": 60 },
                                { "cid": 12, "page": 2, "part": "P2", "duration": 30 }
                            ]
                        } ] } ]
                    }
                }
            })))
            .mount(&server)
            .await;

        let p = fetch_playlist_via(&api_at(&server.uri(), "SESSDATA=x"), &season_ref())
            .await
            .unwrap();
        assert_eq!(p.kind, "season");
        assert_eq!(p.title, "拾枝杂谈");
        assert_eq!(p.total, 2);
        assert_eq!(p.videos.len(), 2);
        assert_eq!(p.videos[0].part_count, Some(2));
        let parts = p.videos[0].parts.as_ref().unwrap();
        assert_eq!(parts[1].page, 2);
        assert_eq!(parts[1].cid, 12);
        assert_eq!(parts[1].title, "P2");
        assert!(p.videos[1].parts.is_none());
        assert_eq!(p.owner.as_ref().unwrap().name, "u");
    }

    #[tokio::test]
    async fn season_follows_pagination_until_total() {
        let server = MockServer::start().await;
        mount_common(&server).await;
        let many: Vec<serde_json::Value> =
            (0..100).map(|i| archive(&format!("BV{i}"), "v")).collect();
        for (page_num, archives) in [(1, many), (2, vec![archive("BV100", "last")])] {
            let mut body = season_body(archives, 101);
            body["data"]["page"]["page_num"] = serde_json::json!(page_num);
            Mock::given(method("GET"))
                .and(path("/x/polymer/web-space/seasons_archives_list"))
                .and(query_param("season_id", "587216"))
                .and(query_param("page_num", page_num.to_string()))
                .respond_with(ResponseTemplate::new(200).set_body_json(body))
                .mount(&server)
                .await;
        }

        let p = fetch_playlist_via(&api_at(&server.uri(), "SESSDATA=x"), &season_ref())
            .await
            .unwrap();
        assert_eq!(p.videos.len(), 101);
        assert_eq!(p.videos[100].bvid, "BV100");
        let list_hits = server
            .received_requests()
            .await
            .unwrap()
            .iter()
            .filter(|r| r.url.path().ends_with("seasons_archives_list"))
            .count();
        assert_eq!(list_hits, 2);
    }

    #[tokio::test]
    async fn auto_resolves_to_series_when_series_meta_exists() {
        let server = MockServer::start().await;
        mount_common(&server).await;
        Mock::given(method("GET"))
            .and(path("/x/series/series"))
            .and(query_param("series_id", "534501"))
            .respond_with(ResponseTemplate::new(200).set_body_json(series_body(0)))
            .mount(&server)
            .await;
        Mock::given(method("GET"))
            .and(path("/x/series/archives"))
            .and(query_param("series_id", "534501"))
            .and(query_param("mid", "39665558"))
            .and(query_param("ps", "100"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "code": 0, "message": "0",
                "data": {
                    "archives": [archive("BVs1", "s1")],
                    "page": { "num": 1, "size": 100, "total": 1 }
                }
            })))
            .mount(&server)
            .await;

        let p = fetch_playlist_via(
            &api_at(&server.uri(), "SESSDATA=x"),
            &PlaylistRef {
                kind: "auto".into(),
                id: 534501,
                mid: None,
                bvid: None,
            },
        )
        .await
        .unwrap();
        assert_eq!(p.kind, "series");
        assert_eq!(p.title, "易懂教程");
        assert_eq!(p.videos.len(), 1);
        assert!(p.videos[0].parts.is_none());
        assert_eq!(p.cover.as_deref(), Some("https://pic/x.jpg"));
    }

    #[tokio::test]
    async fn auto_falls_back_to_season_when_series_meta_fails() {
        let server = MockServer::start().await;
        mount_common(&server).await;
        Mock::given(method("GET"))
            .and(path("/x/series/series"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "code": 147002, "message": "视频列表已失效", "data": null
            })))
            .mount(&server)
            .await;
        mount_season_list(&server, season_body(vec![archive("BV1", "v1")], 1)).await;

        let p = fetch_playlist_via(
            &api_at(&server.uri(), "SESSDATA=x"),
            &PlaylistRef {
                kind: "auto".into(),
                id: 587216,
                mid: Some(37737161),
                bvid: None,
            },
        )
        .await
        .unwrap();
        assert_eq!(p.kind, "season");
        assert_eq!(p.videos.len(), 1);
    }

    #[tokio::test]
    async fn auto_falls_back_to_season_when_series_belongs_to_another_uploader() {
        let server = MockServer::start().await;
        mount_common(&server).await;
        Mock::given(method("GET"))
            .and(path("/x/series/series"))
            .respond_with(ResponseTemplate::new(200).set_body_json(series_body(0)))
            .mount(&server)
            .await;
        mount_season_list(&server, season_body(vec![archive("BV1", "v1")], 1)).await;

        let p = fetch_playlist_via(
            &api_at(&server.uri(), "SESSDATA=x"),
            &PlaylistRef {
                kind: "auto".into(),
                id: 587216,
                mid: Some(37737161),
                bvid: None,
            },
        )
        .await
        .unwrap();
        assert_eq!(p.kind, "season");
        assert_eq!(p.videos.len(), 1);
    }

    #[tokio::test]
    async fn auto_resolves_to_series_when_the_series_belongs_to_the_linked_uploader() {
        let server = MockServer::start().await;
        mount_common(&server).await;
        Mock::given(method("GET"))
            .and(path("/x/series/series"))
            .respond_with(ResponseTemplate::new(200).set_body_json(series_body(0)))
            .mount(&server)
            .await;
        Mock::given(method("GET"))
            .and(path("/x/series/archives"))
            .and(query_param("series_id", "534501"))
            .and(query_param("mid", "39665558"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "code": 0, "message": "0",
                "data": {
                    "archives": [archive("BVs1", "s1")],
                    "page": { "num": 1, "size": 100, "total": 1 }
                }
            })))
            .mount(&server)
            .await;

        let p = fetch_playlist_via(
            &api_at(&server.uri(), "SESSDATA=x"),
            &PlaylistRef {
                kind: "auto".into(),
                id: 534501,
                mid: Some(39665558),
                bvid: None,
            },
        )
        .await
        .unwrap();
        assert_eq!(p.kind, "series");
        assert_eq!(p.videos.len(), 1);
        let hit_season_endpoint = server
            .received_requests()
            .await
            .unwrap()
            .iter()
            .any(|req| req.url.path().contains("seasons_archives_list"));
        assert!(!hit_season_endpoint);
    }

    #[tokio::test]
    async fn auto_list_link_resolves_the_season_that_contains_the_video() {
        let server = MockServer::start().await;
        mount_common(&server).await;
        Mock::given(method("GET"))
            .and(path("/x/series/series"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "code": 0, "message": "0",
                "data": { "meta": {
                    "series_id": 587216, "mid": 1238396682, "name": "马尾教学",
                    "description": "", "total": 0, "ctime": 0
                } }
            })))
            .mount(&server)
            .await;
        Mock::given(method("GET"))
            .and(path("/x/web-interface/wbi/view"))
            .and(query_param("bvid", "BV1"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "code": 0, "message": "0",
                "data": {
                    "bvid": "BV1", "title": "v1", "pic": "p", "cid": 11,
                    "ugc_season": {
                        "id": 587216, "title": "拾枝杂谈", "mid": 37737161, "ep_count": 1,
                        "sections": [ { "episodes": [ {
                            "bvid": "BV1", "aid": 1, "title": "v1",
                            "pages": [ { "cid": 11, "page": 1, "part": "P1", "duration": 60 } ]
                        } ] } ]
                    }
                }
            })))
            .mount(&server)
            .await;
        mount_season_list(&server, season_body(vec![archive("BV1", "v1")], 1)).await;

        let p = fetch_playlist_via(
            &api_at(&server.uri(), "SESSDATA=x"),
            &PlaylistRef {
                kind: "auto".into(),
                id: 587216,
                mid: None,
                bvid: Some("BV1".into()),
            },
        )
        .await
        .unwrap();
        assert_eq!(p.kind, "season");
        assert_eq!(p.videos.len(), 1);
    }

    #[tokio::test]
    async fn auto_list_link_falls_back_to_series_when_the_video_is_not_in_that_season() {
        let server = MockServer::start().await;
        mount_common(&server).await;
        Mock::given(method("GET"))
            .and(path("/x/series/series"))
            .respond_with(ResponseTemplate::new(200).set_body_json(series_body(0)))
            .mount(&server)
            .await;
        Mock::given(method("GET"))
            .and(path("/x/series/archives"))
            .and(query_param("series_id", "534501"))
            .and(query_param("mid", "39665558"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "code": 0, "message": "0",
                "data": {
                    "archives": [archive("BVs1", "s1")],
                    "page": { "num": 1, "size": 100, "total": 1 }
                }
            })))
            .mount(&server)
            .await;
        Mock::given(method("GET"))
            .and(path("/x/web-interface/wbi/view"))
            .and(query_param("bvid", "BVs1"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "code": 0, "message": "0", "data": { "bvid": "BVs1", "title": "s1", "pic": "p", "cid": 21 }
            })))
            .mount(&server)
            .await;

        let p = fetch_playlist_via(
            &api_at(&server.uri(), "SESSDATA=x"),
            &PlaylistRef {
                kind: "auto".into(),
                id: 534501,
                mid: None,
                bvid: Some("BVs1".into()),
            },
        )
        .await
        .unwrap();
        assert_eq!(p.kind, "series");
        assert_eq!(p.videos.len(), 1);
    }

    #[tokio::test]
    async fn auto_propagates_transient_anchor_video_lookup_failures() {
        let server = MockServer::start().await;
        mount_common(&server).await;
        Mock::given(method("GET"))
            .and(path("/x/series/series"))
            .respond_with(ResponseTemplate::new(200).set_body_json(series_body(0)))
            .mount(&server)
            .await;
        Mock::given(method("GET"))
            .and(path("/x/web-interface/wbi/view"))
            .and(query_param("bvid", "BVs1"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "code": -352, "message": "risk control", "data": null
            })))
            .mount(&server)
            .await;

        let err = fetch_playlist_via(
            &api_at(&server.uri(), "SESSDATA=x"),
            &PlaylistRef {
                kind: "auto".into(),
                id: 534501,
                mid: None,
                bvid: Some("BVs1".into()),
            },
        )
        .await
        .unwrap_err();
        assert_eq!(err, "ERR::API_ERROR");
    }

    #[tokio::test]
    async fn auto_falls_back_to_series_when_anchor_video_is_gone() {
        let server = MockServer::start().await;
        mount_common(&server).await;
        Mock::given(method("GET"))
            .and(path("/x/series/series"))
            .respond_with(ResponseTemplate::new(200).set_body_json(series_body(0)))
            .mount(&server)
            .await;
        Mock::given(method("GET"))
            .and(path("/x/series/archives"))
            .and(query_param("series_id", "534501"))
            .and(query_param("mid", "39665558"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "code": 0, "message": "0",
                "data": {
                    "archives": [archive("BVs1", "s1")],
                    "page": { "num": 1, "size": 100, "total": 1 }
                }
            })))
            .mount(&server)
            .await;
        Mock::given(method("GET"))
            .and(path("/x/web-interface/wbi/view"))
            .and(query_param("bvid", "BVs1"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "code": -404, "message": "gone", "data": null
            })))
            .mount(&server)
            .await;

        let p = fetch_playlist_via(
            &api_at(&server.uri(), "SESSDATA=x"),
            &PlaylistRef {
                kind: "auto".into(),
                id: 534501,
                mid: None,
                bvid: Some("BVs1".into()),
            },
        )
        .await
        .unwrap();
        assert_eq!(p.kind, "series");
        assert_eq!(p.videos.len(), 1);
    }
    #[tokio::test]
    async fn fetch_playlist_works_logged_out() {
        let server = MockServer::start().await;
        mount_common(&server).await;
        mount_season_list(&server, season_body(vec![archive("BV1", "v1")], 1)).await;

        let p = fetch_playlist_via(&api_at(&server.uri(), ""), &season_ref())
            .await
            .unwrap();
        assert_eq!(p.videos.len(), 1);
        assert!(p.videos[0].parts.is_none());
        assert_eq!(p.videos[0].part_count, None);
    }

    #[tokio::test]
    async fn owner_is_none_when_card_fails() {
        let server = MockServer::start().await;
        Mock::given(method("GET"))
            .and(path("/x/web-interface/card"))
            .respond_with(ResponseTemplate::new(500))
            .mount(&server)
            .await;
        mount_season_list(&server, season_body(vec![archive("BV1", "v1")], 1)).await;

        let p = fetch_playlist_via(&api_at(&server.uri(), "SESSDATA=x"), &season_ref())
            .await
            .unwrap();
        assert!(p.owner.is_none());
        assert_eq!(p.videos.len(), 1);
    }

    #[tokio::test]
    async fn auto_propagates_non_not_found_series_meta_errors() {
        let server = MockServer::start().await;
        mount_common(&server).await;
        Mock::given(method("GET"))
            .and(path("/x/series/series"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "code": -101, "message": "not logged in", "data": null
            })))
            .mount(&server)
            .await;

        let err = fetch_playlist_via(
            &api_at(&server.uri(), "SESSDATA=x"),
            &PlaylistRef {
                kind: "auto".into(),
                id: 587216,
                mid: Some(37737161),
                bvid: None,
            },
        )
        .await
        .unwrap_err();
        assert_eq!(err, "ERR::UNAUTHORIZED");
    }

    #[tokio::test]
    async fn maps_remaining_error_codes() {
        for (code, expected) in [
            (-412, "ERR::RATE_LIMITED"),
            (147002, "ERR::PLAYLIST_NOT_FOUND"),
            (-999, "ERR::API_ERROR"),
        ] {
            let server = MockServer::start().await;
            mount_common(&server).await;
            let mut body = season_body(vec![], 0);
            body["code"] = serde_json::json!(code);
            mount_season_list(&server, body).await;
            let err = fetch_playlist_via(&api_at(&server.uri(), "SESSDATA=x"), &season_ref())
                .await
                .unwrap_err();
            assert_eq!(err, expected, "code {code}");
        }
    }

    #[tokio::test]
    async fn season_empty_playlist_returns_no_videos_and_skips_parts_fetch() {
        let server = MockServer::start().await;
        mount_common(&server).await;
        mount_season_list(&server, season_body(vec![], 0)).await;

        let p = fetch_playlist_via(&api_at(&server.uri(), "SESSDATA=x"), &season_ref())
            .await
            .unwrap();
        assert_eq!(p.total, 0);
        assert!(p.videos.is_empty());
        let requests = server.received_requests().await.unwrap();
        assert!(!requests.iter().any(|r| r.url.path().ends_with("/wbi/view")));
    }

    #[tokio::test]
    async fn season_null_data_is_an_error() {
        let server = MockServer::start().await;
        mount_common(&server).await;
        let mut body = season_body(vec![], 0);
        body["data"] = serde_json::json!(null);
        mount_season_list(&server, body).await;

        let err = fetch_playlist_via(&api_at(&server.uri(), "SESSDATA=x"), &season_ref())
            .await
            .unwrap_err();
        assert_eq!(err, "No data in response");
    }

    #[tokio::test]
    async fn series_follows_pagination_until_total() {
        let server = MockServer::start().await;
        mount_common(&server).await;
        Mock::given(method("GET"))
            .and(path("/x/series/series"))
            .respond_with(ResponseTemplate::new(200).set_body_json(series_body(0)))
            .mount(&server)
            .await;
        let many: Vec<serde_json::Value> =
            (0..100).map(|i| archive(&format!("BVs{i}"), "v")).collect();
        for (pn, archives) in [(1, many), (2, vec![archive("BVs100", "last")])] {
            Mock::given(method("GET"))
                .and(path("/x/series/archives"))
                .and(query_param("series_id", "534501"))
                .and(query_param("pn", pn.to_string()))
                .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                    "code": 0, "message": "0",
                    "data": {
                        "archives": archives,
                        "page": { "num": pn, "size": 100, "total": 101 }
                    }
                })))
                .mount(&server)
                .await;
        }

        let p = fetch_playlist_via(
            &api_at(&server.uri(), "SESSDATA=x"),
            &PlaylistRef {
                kind: "series".into(),
                id: 534501,
                mid: None,
                bvid: None,
            },
        )
        .await
        .unwrap();
        assert_eq!(p.videos.len(), 101);
        assert_eq!(p.videos[100].bvid, "BVs100");
        let hits = server
            .received_requests()
            .await
            .unwrap()
            .iter()
            .filter(|r| r.url.path().ends_with("/x/series/archives"))
            .count();
        assert_eq!(hits, 2);
    }

    #[tokio::test]
    async fn owner_is_none_when_card_code_is_nonzero() {
        let server = MockServer::start().await;
        Mock::given(method("GET"))
            .and(path("/x/web-interface/card"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "code": -101, "message": "not logged in", "data": null
            })))
            .mount(&server)
            .await;
        mount_season_list(&server, season_body(vec![archive("BV1", "v1")], 1)).await;

        let p = fetch_playlist_via(&api_at(&server.uri(), "SESSDATA=x"), &season_ref())
            .await
            .unwrap();
        assert!(p.owner.is_none());
    }

    #[tokio::test]
    async fn maps_error_codes() {
        let server = MockServer::start().await;
        mount_common(&server).await;
        let mut not_found = season_body(vec![], 0);
        not_found["code"] = serde_json::json!(-404);
        mount_season_list(&server, not_found).await;
        let err = fetch_playlist_via(&api_at(&server.uri(), "SESSDATA=x"), &season_ref())
            .await
            .unwrap_err();
        assert_eq!(err, "ERR::PLAYLIST_NOT_FOUND");

        let server = MockServer::start().await;
        mount_common(&server).await;
        Mock::given(method("GET"))
            .and(path("/x/series/series"))
            .respond_with(ResponseTemplate::new(200).set_body_json(series_body(0)))
            .mount(&server)
            .await;
        Mock::given(method("GET"))
            .and(path("/x/series/archives"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "code": -352, "message": "风控校验失败", "data": null
            })))
            .mount(&server)
            .await;
        let err = fetch_playlist_via(
            &api_at(&server.uri(), "SESSDATA=x"),
            &PlaylistRef {
                kind: "series".into(),
                id: 534501,
                mid: None,
                bvid: None,
            },
        )
        .await
        .unwrap_err();
        assert_eq!(err, "ERR::RATE_LIMITED");

        let server = MockServer::start().await;
        mount_common(&server).await;
        let mut unauthorized = season_body(vec![], 0);
        unauthorized["code"] = serde_json::json!(-101);
        mount_season_list(&server, unauthorized).await;
        let err = fetch_playlist_via(&api_at(&server.uri(), "SESSDATA=x"), &season_ref())
            .await
            .unwrap_err();
        assert_eq!(err, "ERR::UNAUTHORIZED");
    }

    #[tokio::test]
    async fn space_first_page_fetches_one_page_and_owner() {
        let server = MockServer::start().await;
        mount_common(&server).await;
        mount_uploads(&server, 1, upload_batch(0..100), 150).await;
        mount_navnum(&server, 120).await;

        let p = fetch_playlist_via(&api_at(&server.uri(), "SESSDATA=x"), &space_ref())
            .await
            .unwrap();
        assert_eq!(p.kind, "space");
        assert_eq!(p.id, 42);
        assert_eq!(p.title, "u");
        assert_eq!(p.total, 120);
        assert_eq!(p.next_page, Some(2));
        assert_eq!(p.videos.len(), 100);
        assert_eq!(p.videos[0].bvid, "BV0");
        assert!(p.videos[0].parts.is_none());
        assert!(p.pubdate.is_none());
        assert_eq!(p.owner.as_ref().unwrap().mid, 42);
        assert_eq!(p.cover.as_deref(), Some("https://pic/x.jpg"));
        let requests = server.received_requests().await.unwrap();
        assert_eq!(
            requests
                .iter()
                .filter(|r| r.url.path().ends_with("recArchivesByKeywords"))
                .count(),
            1
        );
        assert_eq!(
            requests
                .iter()
                .filter(|r| r.url.path().ends_with("/x/space/navnum"))
                .count(),
            1
        );
    }

    #[tokio::test]
    async fn space_short_page_keeps_next_page() {
        let server = MockServer::start().await;
        mount_common(&server).await;
        mount_uploads(&server, 1, upload_batch(0..98), 300).await;

        let p = fetch_playlist_via(&api_at(&server.uri(), "SESSDATA=x"), &space_ref())
            .await
            .unwrap();
        assert_eq!(p.videos.len(), 98);
        assert_eq!(p.total, 300);
        assert_eq!(p.next_page, Some(2));
    }

    #[tokio::test]
    async fn space_page_fetches_only_its_page_without_owner() {
        let server = MockServer::start().await;
        mount_common(&server).await;
        mount_uploads(&server, 2, upload_batch(100..150), 150).await;

        let page = fetch_space_page_via(&api_at(&server.uri(), "SESSDATA=x"), 42, 2)
            .await
            .unwrap();
        assert_eq!(page.total, 150);
        assert_eq!(page.videos.len(), 50);
        assert_eq!(page.videos[0].bvid, "BV100");
        assert!(page.next_page.is_none());
        let requests = server.received_requests().await.unwrap();
        assert_eq!(
            requests
                .iter()
                .filter(|r| r.url.path().ends_with("recArchivesByKeywords"))
                .count(),
            1
        );
        assert!(!requests
            .iter()
            .any(|r| r.url.path().ends_with("/x/web-interface/card")));
        assert!(!requests
            .iter()
            .any(|r| r.url.path().ends_with("/x/space/navnum")));
    }

    #[tokio::test]
    async fn space_without_page_info_does_not_advance() {
        let server = MockServer::start().await;
        mount_common(&server).await;
        Mock::given(method("GET"))
            .and(path("/x/series/recArchivesByKeywords"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "code": 0, "message": "0",
                "data": { "archives": [archive("BV1", "v1")] }
            })))
            .mount(&server)
            .await;

        let page = fetch_space_page_via(&api_at(&server.uri(), "SESSDATA=x"), 42, 1)
            .await
            .unwrap();
        assert_eq!(page.total, 1);
        assert_eq!(page.videos.len(), 1);
        assert!(page.next_page.is_none());
    }

    #[tokio::test]
    async fn space_empty_uploads_return_no_videos() {
        let server = MockServer::start().await;
        mount_common(&server).await;
        mount_uploads(&server, 1, vec![], 0).await;

        let p = fetch_playlist_via(&api_at(&server.uri(), "SESSDATA=x"), &space_ref())
            .await
            .unwrap();
        assert_eq!(p.total, 0);
        assert!(p.videos.is_empty());
        assert!(p.next_page.is_none());
    }

    #[tokio::test]
    async fn space_maps_rate_limit_codes_and_http_412() {
        for (code, expected) in [
            (-352, "ERR::RATE_LIMITED"),
            (-412, "ERR::RATE_LIMITED"),
            (-799, "ERR::RATE_LIMITED"),
            (-101, "ERR::UNAUTHORIZED"),
        ] {
            let server = MockServer::start().await;
            mount_common(&server).await;
            Mock::given(method("GET"))
                .and(path("/x/series/recArchivesByKeywords"))
                .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                    "code": code, "message": "x", "data": null
                })))
                .mount(&server)
                .await;
            let err = fetch_playlist_via(&api_at(&server.uri(), "SESSDATA=x"), &space_ref())
                .await
                .unwrap_err();
            assert_eq!(err, expected, "code {code}");
        }

        let server = MockServer::start().await;
        mount_common(&server).await;
        Mock::given(method("GET"))
            .and(path("/x/series/recArchivesByKeywords"))
            .respond_with(ResponseTemplate::new(412))
            .mount(&server)
            .await;
        let err = fetch_playlist_via(&api_at(&server.uri(), "SESSDATA=x"), &space_ref())
            .await
            .unwrap_err();
        assert_eq!(err, "ERR::RATE_LIMITED");
    }

    #[tokio::test]
    async fn space_null_data_is_an_error() {
        let server = MockServer::start().await;
        mount_common(&server).await;
        Mock::given(method("GET"))
            .and(path("/x/series/recArchivesByKeywords"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "code": 0, "message": "0", "data": null
            })))
            .mount(&server)
            .await;

        let err = fetch_playlist_via(&api_at(&server.uri(), "SESSDATA=x"), &space_ref())
            .await
            .unwrap_err();
        assert_eq!(err, "No data in response");
    }

    #[tokio::test]
    async fn space_works_logged_out_and_falls_back_to_mid_without_a_card() {
        let server = MockServer::start().await;
        Mock::given(method("GET"))
            .and(path("/x/web-interface/card"))
            .respond_with(ResponseTemplate::new(500))
            .mount(&server)
            .await;
        mount_uploads(&server, 1, vec![archive("BV1", "v1")], 1).await;

        let p = fetch_playlist_via(&api_at(&server.uri(), ""), &space_ref())
            .await
            .unwrap();
        assert!(p.owner.is_none());
        assert_eq!(p.title, "42");
        assert_eq!(p.cover.as_deref(), Some("https://pic/x.jpg"));
        assert!(p.next_page.is_none());
    }
}
