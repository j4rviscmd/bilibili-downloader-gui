//! Bilibili Favorites API Integration Module
//!
//! This module handles interactions with Bilibili's favorite folder APIs:
//!
//! ## Main Features
//!
//! - **Folder List Retrieval**: Fetches all favorite folders for a user
//! - **Folder Contents Retrieval**: Fetches videos within a specific folder
//!
//! ## API Endpoints
//!
//! - Folder list: `GET https://api.bilibili.com/x/v3/fav/folder/created/list-all`
//! - Folder contents: `GET https://api.bilibili.com/x/v3/fav/resource/list`

use serde_json;
use tauri::AppHandle;

use crate::handlers::bilibili::{build_cookie_header_from_cache, BiliApi};
use crate::handlers::cookie::read_cookie;
use crate::models::bilibili_api::{
    FavoriteFolderListApiResponse, FavoriteResourceIdsApiResponse, FavoriteResourceListApiResponse,
};
use crate::models::frontend_dto::{
    FavoriteFolder, FavoriteFolderUpperDto, FavoriteVideo, FavoriteVideoListResponse,
    FavoriteVideoUpperDto,
};

/// Fetches all favorite folders for the logged-in user.
///
/// This function retrieves the user's collection of favorite folders from Bilibili's API,
/// converting the raw API response into the frontend-friendly DTO format.
///
/// # Arguments
///
/// * `app` - Tauri application handle for accessing cookie cache
/// * `mid` - User's member ID (mid) - identifies which user's folders to fetch
///
/// # Returns
///
/// `Vec<FavoriteFolder>` - A list of favorite folders containing:
/// - `id`: Unique folder identifier
/// - `title`: Display name of the folder
/// - `cover`: Cover image URL
/// - `media_count`: Number of videos in the folder
/// - `upper`: Optional creator information (for public folders)
///
/// # Errors
///
/// Returns an error if:
/// - `CookieMissing`: Authentication cookies are not available in cache
/// - `ApiRequestFailed`: Network request to Bilibili API fails
/// - `ApiResponseParseFailed`: JSON response cannot be parsed
/// - `ApiErrorCode`: Bilibili API returns non-zero error code with message
///
/// # Examples
///
/// Why: needs a live AppHandle with authenticated Bilibili API access; doctests run
/// in CI (rust-test job) and must stay hermetic
/// ```ignore
/// use tauri::AppHandle;
///
/// // Fetch favorite folders for user with mid = 123456
/// let folders = fetch_favorite_folders(&app, 123456).await?;
/// println!("Found {} favorite folders", folders.len());
/// ```
pub async fn fetch_favorite_folders(
    app: &AppHandle,
    mid: i64,
) -> Result<Vec<FavoriteFolder>, String> {
    log::info!(
        "[BE] fetch_favorite_folders: requesting folders for mid={}",
        mid
    );
    let cookie_header = build_cookie_header_from_cache(app)?;

    // Why: BiliApi::get status-checks the response, which this module's fetchers
    // previously skipped; a 429/5xx used to fall through to the JSON parse below
    // and surface as a parse error instead of an ERR:: code the frontend can map
    // (src/shared/lib/mapBackendError.ts).
    let api = BiliApi::from_cookie_header(cookie_header)?;
    fetch_favorite_folders_via(&api, mid, None).await
}

pub async fn fetch_video_favorite_folders(
    app: &AppHandle,
    mid: i64,
    rid: i64,
) -> Result<Vec<FavoriteFolder>, String> {
    log::info!(
        "[BE] fetch_video_favorite_folders: mid={}, rid={}",
        mid,
        rid
    );
    let cookie_header = build_cookie_header_from_cache(app)?;
    let api = BiliApi::from_cookie_header(cookie_header)?;
    fetch_favorite_folders_via(&api, mid, Some(rid)).await
}

/// Lists the avids of every video in one favorite folder.
///
/// `GET /x/v3/fav/resource/ids` returns the whole folder in one response
/// (no paging); only video archives (`type == 2`) are kept.
async fn fetch_favorite_folder_ids_via(api: &BiliApi, media_id: i64) -> Result<Vec<i64>, String> {
    let raw_text = api
        .get(&format!(
            "/x/v3/fav/resource/ids?media_id={media_id}&platform=web"
        ))
        .await?
        .text()
        .await
        .map_err(|e| format!("Failed to read favorite resource ids response: {e}"))?;

    let response: FavoriteResourceIdsApiResponse =
        serde_json::from_str(&raw_text).map_err(|e| {
            format!("Failed to parse favorite resource ids response: {e}\nRaw: {raw_text}")
        })?;

    if response.code == -101 {
        return Err("ERR::UNAUTHORIZED".into());
    }
    if response.code != 0 {
        return Err(format!(
            "API error (code {}): {}",
            response.code, response.message
        ));
    }

    Ok(response
        .data
        .unwrap_or_default()
        .into_iter()
        .filter(|r| r.media_type == 2)
        .map(|r| r.id)
        .collect())
}

/// Lists the avids of every video the user has favorited, across folders.
///
/// One folder-list request plus one id-list request per folder, so list
/// screens can show "favorited" markers without a request per card.
async fn fetch_favorited_video_ids_via(api: &BiliApi, mid: i64) -> Result<Vec<i64>, String> {
    let folders = fetch_favorite_folders_via(api, mid, None).await?;
    let mut ids = Vec::new();
    for folder in &folders {
        ids.extend(fetch_favorite_folder_ids_via(api, folder.id).await?);
    }
    Ok(ids)
}

/// Fetches the avids of every favorited video of the logged-in user.
///
/// # Arguments
///
/// * `app` - Tauri application handle for accessing cookie cache
/// * `mid` - User's member ID (mid)
///
/// # Errors
///
/// Returns an error if cookies are unavailable or any request fails
/// (`CookieMissing`, `ApiRequestFailed`, `ApiErrorCode`).
///
/// # Examples
///
/// Why: needs a live AppHandle with authenticated Bilibili API access; doctests run
/// in CI (rust-test job) and must stay hermetic
/// ```ignore
/// let ids = fetch_favorited_video_ids(&app, 123456).await?;
/// println!("{} favorited videos", ids.len());
/// ```
pub async fn fetch_favorited_video_ids(app: &AppHandle, mid: i64) -> Result<Vec<i64>, String> {
    log::info!("[BE] fetch_favorited_video_ids: mid={}", mid);
    let cookie_header = build_cookie_header_from_cache(app)?;
    let api = BiliApi::from_cookie_header(cookie_header)?;
    fetch_favorited_video_ids_via(&api, mid).await
}

/// `attr` bit 1 marks "other folder"; the per-account default folder has it
/// clear (references/bilibili-api-docs/docs/fav/info.md). Bit 0 is privacy.
fn is_default_folder(attr: i32) -> bool {
    (attr >> 1) & 1 == 0
}

/// Transport-injectable variant of [`fetch_favorite_folders`] (test seam:
/// wiremock tests pass a BiliApi whose base URL points at a local server).
async fn fetch_favorite_folders_via(
    api: &BiliApi,
    mid: i64,
    rid: Option<i64>,
) -> Result<Vec<FavoriteFolder>, String> {
    let rid_query = rid.map(|r| format!("&rid={r}")).unwrap_or_default();
    let raw_text = api
        .get(&format!(
            "/x/v3/fav/folder/created/list-all?up_mid={mid}&type=2{rid_query}"
        ))
        .await?
        .text()
        .await
        .map_err(|e| format!("Failed to read favorite folders response: {e}"))?;

    let response: FavoriteFolderListApiResponse = serde_json::from_str(&raw_text)
        .map_err(|e| format!("Failed to parse favorite folders response: {e}\nRaw: {raw_text}"))?;

    if response.code == -101 {
        return Err("ERR::UNAUTHORIZED".into());
    }
    if response.code != 0 {
        return Err(format!(
            "API error (code {}): {}",
            response.code, response.message
        ));
    }

    // Convert API response to frontend DTO
    // Safely extract folder list with option chaining, default to empty if missing
    let folders = response
        .data
        .and_then(|d| d.list)
        .unwrap_or_default()
        .into_iter()
        .map(|f| FavoriteFolder {
            id: f.id,
            title: f.title,
            cover: f.cover,
            media_count: f.media_count,
            is_default: is_default_folder(f.attr),
            // Why: the API reports `fav_state` (whether the rid exists in the
            // folder) only when the `rid` query param is sent, so it stays
            // None on the plain folder listing
            // (references/bilibili-api-docs/docs/fav/info.md, list-all)
            fav_state: rid.and(f.fav_state),
            // Convert optional creator info to DTO
            upper: f.upper.map(|u| FavoriteFolderUpperDto {
                mid: u.mid,
                name: u.name,
                face: u.face,
            }),
        })
        .collect();

    Ok(folders)
}

/// Fetches videos from a specific favorite folder with pagination.
///
/// This function retrieves videos from a specific favorite folder, supporting pagination
/// to handle large collections. The API supports up to 20 items per page.
///
/// # Arguments
///
/// * `app` - Tauri application handle for accessing cookie cache
/// * `media_id` - Favorite folder ID (identifies which folder to fetch videos from)
/// * `page_num` - Page number (1-indexed, starts from 1)
/// * `page_size` - Number of items per page (maximum 20, Bilibili API limitation)
///
/// # Returns
///
/// `FavoriteVideoListResponse` containing:
/// - `videos`: List of video metadata
/// - `has_more`: Boolean indicating if more pages are available
/// - `total_count`: Total number of videos in the folder
///
/// Each video in the list includes:
/// - Basic info: `id`, `bvid`, `title`, `cover`, `duration`
/// - Creator info: `upper` (mid, name, face)
/// - Engagement metrics: `play_count`, `collect_count`
/// - Additional metadata: `page`, `attr`, `link`
///
/// # Errors
///
/// Returns an error if:
/// - `CookieMissing`: Authentication cookies are not available in cache
/// - `ApiRequestFailed`: Network request to Bilibili API fails
/// - `ApiResponseParseFailed`: JSON response cannot be parsed
/// - `ApiErrorCode`: Bilibili API returns non-zero error code with message
/// - `NoDataInResponse`: API response contains no data field
///
/// # Examples
///
/// Why: needs a live AppHandle with authenticated Bilibili API access; doctests run
/// in CI (rust-test job) and must stay hermetic
/// ```ignore
/// use tauri::AppHandle;
///
/// // Fetch first page (10 items) from folder with ID 98765
/// let response = fetch_favorite_videos(&app, 98765, 1, 10).await?;
/// println!("Retrieved {} videos, has_more: {}", response.videos.len(), response.has_more);
///
/// // Fetch next page if available
/// if response.has_more {
///     let next_page = fetch_favorite_videos(&app, 98765, 2, 10).await?;
/// }
/// ```
pub async fn fetch_favorite_videos(
    app: &AppHandle,
    media_id: i64,
    page_num: i32,
    page_size: i32,
) -> Result<FavoriteVideoListResponse, String> {
    log::info!(
        "[BE] fetch_favorite_videos: requesting media_id={}, page={}, size={}",
        media_id,
        page_num,
        page_size
    );
    let cookie_header = build_cookie_header_from_cache(app)?;

    // Why: BiliApi::get status-checks the response, which this module's fetchers
    // previously skipped; a 429/5xx used to fall through to the JSON parse below
    // and surface as a parse error instead of an ERR:: code the frontend can map
    // (src/shared/lib/mapBackendError.ts).
    let api = BiliApi::from_cookie_header(cookie_header)?;
    fetch_favorite_videos_via(&api, media_id, page_num, page_size).await
}

/// Transport-injectable variant of [`fetch_favorite_videos`] (test seam:
/// wiremock tests pass a BiliApi whose base URL points at a local server).
async fn fetch_favorite_videos_via(
    api: &BiliApi,
    media_id: i64,
    page_num: i32,
    page_size: i32,
) -> Result<FavoriteVideoListResponse, String> {
    let response = api
        .get(&format!(
            "/x/v3/fav/resource/list?media_id={}&pn={}&ps={}&order=mtime&type=0&platform=web",
            media_id, page_num, page_size
        ))
        .await?
        .json::<FavoriteResourceListApiResponse>()
        .await
        .map_err(|e| format!("Failed to parse favorite videos response: {e}"))?;

    if response.code == -101 {
        return Err("ERR::UNAUTHORIZED".into());
    }
    if response.code != 0 {
        return Err(format!(
            "API error (code {}): {}",
            response.code, response.message
        ));
    }

    let data = response.data.ok_or("No data in response")?;
    let total_count = data.info.media_count;

    // Convert API response to frontend DTO
    // Handle optional media list safely, map each media item to video DTO
    let videos = data
        .medias
        .unwrap_or_default()
        .into_iter()
        .map(|m| FavoriteVideo {
            id: m.id,
            bvid: m.bvid,
            title: m.title,
            cover: m.cover,
            duration: m.duration,
            page: m.page,
            // Creator info is guaranteed in video response
            upper: FavoriteVideoUpperDto {
                mid: m.upper.mid,
                name: m.upper.name,
                face: m.upper.face,
            },
            attr: m.attr,
            // Extract engagement metrics from nested structure
            play_count: m.cnt_info.play,
            collect_count: m.cnt_info.collect,
            link: m.link,
        })
        .collect();

    Ok(FavoriteVideoListResponse {
        videos,
        has_more: data.has_more,
        total_count,
    })
}

// Why: the favorite write endpoints authenticate with `csrf`, which bilibili
// defines as the `bili_jct` cookie
// (references/bilibili-api-docs/docs/video/action.md, /x/v3/fav/resource/deal)
fn bili_jct_from_cache(app: &AppHandle) -> Result<String, String> {
    read_cookie(app)?
        .unwrap_or_default()
        .into_iter()
        .find(|c| c.name == "bili_jct")
        .map(|c| c.value)
        .ok_or_else(|| "ERR::FAV_CSRF_MISSING".to_string())
}

// Why: 11201 "already favorited" / 11202 "already unfavorited" mean the write
// already happened — treat them as success; the remaining codes come from the
// deal/batch-del code tables
// (references/bilibili-api-docs/docs/video/action.md, docs/fav/action.md)
fn map_fav_write_code(code: i64) -> Result<(), String> {
    match code {
        0 | 11201 | 11202 => Ok(()),
        -101 => Err("ERR::UNAUTHORIZED".into()),
        -111 => Err("ERR::FAV_CSRF_MISSING".into()),
        11203 => Err("ERR::FAV_LIMIT_REACHED".into()),
        10003 | 11010 => Err("ERR::FAV_VIDEO_GONE".into()),
        _ => Err("ERR::FAV_FAILED".into()),
    }
}

async fn fav_write_code(api: &BiliApi, path: &str, form: &[(&str, String)]) -> Result<(), String> {
    let body: serde_json::Value = api
        .post_form(path, form)
        .await?
        .json()
        .await
        .map_err(|e| format!("Failed to parse {path} response: {e}"))?;
    let code = body["code"].as_i64().ok_or("ERR::FAV_FAILED")?;
    map_fav_write_code(code)
}

fn join_ids(ids: &[i64]) -> String {
    ids.iter()
        .map(|i| i.to_string())
        .collect::<Vec<_>>()
        .join(",")
}

async fn deal_favorite_via(
    api: &BiliApi,
    csrf: &str,
    rid: i64,
    add_media_ids: &[i64],
    del_media_ids: &[i64],
) -> Result<(), String> {
    fav_write_code(
        api,
        "/x/v3/fav/resource/deal",
        &[
            ("rid", rid.to_string()),
            ("type", "2".to_string()),
            ("add_media_ids", join_ids(add_media_ids)),
            ("del_media_ids", join_ids(del_media_ids)),
            ("csrf", csrf.to_string()),
        ],
    )
    .await
}

pub async fn deal_favorite(
    app: &AppHandle,
    rid: i64,
    add_media_ids: Vec<i64>,
    del_media_ids: Vec<i64>,
) -> Result<(), String> {
    log::info!(
        "[BE] deal_favorite: rid={}, add={:?}, del={:?}",
        rid,
        add_media_ids,
        del_media_ids
    );
    let csrf = bili_jct_from_cache(app)?;
    let cookie_header = build_cookie_header_from_cache(app)?;
    let api = BiliApi::from_cookie_header(cookie_header)?;
    deal_favorite_via(&api, &csrf, rid, &add_media_ids, &del_media_ids).await
}

async fn remove_favorite_videos_via(
    api: &BiliApi,
    csrf: &str,
    media_id: i64,
    resources: &[i64],
) -> Result<(), String> {
    // Why: `resources` takes "{avid}:{type}" pairs; 2 = video archive
    // (references/bilibili-api-docs/docs/fav/action.md, batch-del)
    let resources: Vec<String> = resources.iter().map(|a| format!("{a}:2")).collect();
    fav_write_code(
        api,
        "/x/v3/fav/resource/batch-del",
        &[
            ("media_id", media_id.to_string()),
            ("resources", resources.join(",")),
            ("platform", "web".to_string()),
            ("csrf", csrf.to_string()),
        ],
    )
    .await
}

pub async fn remove_favorite_videos(
    app: &AppHandle,
    media_id: i64,
    resources: Vec<i64>,
) -> Result<(), String> {
    log::info!(
        "[BE] remove_favorite_videos: media_id={}, resources={:?}",
        media_id,
        resources
    );
    let csrf = bili_jct_from_cache(app)?;
    let cookie_header = build_cookie_header_from_cache(app)?;
    let api = BiliApi::from_cookie_header(cookie_header)?;
    remove_favorite_videos_via(&api, &csrf, media_id, &resources).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::handlers::bilibili::{build_client, BiliApi};
    use wiremock::matchers::{method, path, query_param};
    use wiremock::{Mock, MockServer, ResponseTemplate};

    fn form_body(req: &wiremock::Request) -> std::collections::HashMap<String, String> {
        let body = String::from_utf8(req.body.clone())
            .unwrap()
            .replace("%2C", ",")
            .replace("%3A", ":");
        body.split('&')
            .map(|kv| kv.split_once('=').unwrap())
            .map(|(k, v)| (k.to_string(), v.to_string()))
            .collect()
    }

    fn api_at(base: &str) -> BiliApi {
        BiliApi::new(build_client().unwrap(), base, "SESSDATA=x")
    }

    #[tokio::test]
    async fn folders_maps_api_response_to_dto() {
        let server = MockServer::start().await;
        Mock::given(method("GET"))
            .and(path("/x/v3/fav/folder/created/list-all"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "code": 0,
                "message": "0",
                "data": {
                    "count": 2,
                    "list": [
                        {
                            "id": 11, "fid": 11, "mid": 1, "attr": 0,
                            "title": "Default", "media_count": 3,
                            "upper": {"mid": 1, "name": "u1", "face": "https://face/1"}
                        },
                        { "id": 22, "fid": 22, "mid": 1, "attr": 22, "title": "NoUpper", "media_count": 0 }
                    ]
                }
            })))
            .mount(&server)
            .await;

        let folders = fetch_favorite_folders_via(&api_at(&server.uri()), 1, None)
            .await
            .unwrap();
        assert_eq!(folders.len(), 2);
        assert_eq!(folders[0].id, 11);
        assert_eq!(folders[0].title, "Default");
        assert_eq!(folders[0].media_count, 3);
        let upper = folders[0].upper.as_ref().expect("upper present");
        assert_eq!(upper.mid, 1);
        assert_eq!(upper.name, "u1");
        assert!(folders[1].upper.is_none(), "missing upper maps to None");
        assert!(folders[0].fav_state.is_none(), "no rid means no fav_state");
        assert!(folders[0].is_default, "attr 0 is the default folder");
        assert!(!folders[1].is_default, "attr bit 1 set: other folder");
    }

    #[test]
    fn default_folder_comes_from_attr_bit_1() {
        assert!(is_default_folder(0), "public default folder");
        assert!(is_default_folder(1), "private default folder");
        assert!(!is_default_folder(2), "bit 1 set: other folder");
        assert!(!is_default_folder(22), "mixed flag bits");
    }

    #[tokio::test]
    async fn folders_without_data_list_returns_empty() {
        let server = MockServer::start().await;
        Mock::given(method("GET"))
            .and(path("/x/v3/fav/folder/created/list-all"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "code": 0, "message": "0"
            })))
            .mount(&server)
            .await;

        let folders = fetch_favorite_folders_via(&api_at(&server.uri()), 1, None)
            .await
            .unwrap();
        assert!(
            folders.is_empty(),
            "missing data.list must map to empty vec"
        );
    }

    #[tokio::test]
    async fn folders_unauthorized_maps_to_err_code() {
        let server = MockServer::start().await;
        Mock::given(method("GET"))
            .and(path("/x/v3/fav/folder/created/list-all"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "code": -101, "message": "账号未登录"
            })))
            .mount(&server)
            .await;

        let err = fetch_favorite_folders_via(&api_at(&server.uri()), 1, None)
            .await
            .unwrap_err();
        assert_eq!(err, "ERR::UNAUTHORIZED");
    }

    #[tokio::test]
    async fn folders_nonzero_code_is_an_error() {
        let server = MockServer::start().await;
        Mock::given(method("GET"))
            .and(path("/x/v3/fav/folder/created/list-all"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "code": -400, "message": "请求错误"
            })))
            .mount(&server)
            .await;

        let err = fetch_favorite_folders_via(&api_at(&server.uri()), 1, None)
            .await
            .unwrap_err();
        assert!(err.contains("API error (code -400)"), "got: {err}");
    }

    #[tokio::test]
    async fn videos_maps_api_response_to_dto() {
        let server = MockServer::start().await;
        Mock::given(method("GET"))
            .and(path("/x/v3/fav/resource/list"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "code": 0,
                "message": "0",
                "data": {
                    "has_more": true,
                    "info": {"id": 98765, "fid": 98765, "mid": 1, "attr": 0, "title": "Fav", "cover": "https://c/f", "upper": {"mid": 1, "name": "u1", "face": "https://face/1"}, "cover_type": 0, "cnt_info": {"collect": 0, "play": 0, "thumb_up": 0, "share": 0}, "type": 0, "intro": "", "ctime": 0, "mtime": 0, "state": 0, "fav_state": 0, "media_count": 7},
                    "medias": [
                        {
                            "id": 5, "type": 2, "title": "Video", "cover": "https://c/1",
                            "intro": "", "page": 1, "duration": 60,
                            "upper": {"mid": 2, "name": "upper2", "face": "https://face/2"},
                            "attr": 0,
                            "cnt_info": {"collect": 10, "play": 100, "danmaku": 5},
                            "link": "https://b23.tv/x",
                            "ctime": 0, "pubtime": 0, "fav_time": 0,
                            "bv_id": "BV1xx", "bvid": "BV1xx"
                        }
                    ]
                }
            })))
            .mount(&server)
            .await;

        let resp = fetch_favorite_videos_via(&api_at(&server.uri()), 98765, 1, 20)
            .await
            .unwrap();
        assert!(resp.has_more);
        assert_eq!(resp.total_count, 7);
        assert_eq!(resp.videos.len(), 1);
        let v = &resp.videos[0];
        assert_eq!(v.bvid, "BV1xx");
        assert_eq!(v.play_count, 100);
        assert_eq!(v.collect_count, 10);
        assert_eq!(v.upper.name, "upper2");
    }

    #[tokio::test]
    async fn videos_missing_data_is_an_error() {
        let server = MockServer::start().await;
        Mock::given(method("GET"))
            .and(path("/x/v3/fav/resource/list"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "code": 0, "message": "0"
            })))
            .mount(&server)
            .await;

        let err = fetch_favorite_videos_via(&api_at(&server.uri()), 1, 1, 20)
            .await
            .unwrap_err();
        assert_eq!(err, "No data in response");
    }

    #[tokio::test]
    async fn videos_unauthorized_maps_to_err_code() {
        let server = MockServer::start().await;
        Mock::given(method("GET"))
            .and(path("/x/v3/fav/resource/list"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "code": -101, "message": "账号未登录"
            })))
            .mount(&server)
            .await;

        let err = fetch_favorite_videos_via(&api_at(&server.uri()), 1, 1, 20)
            .await
            .unwrap_err();
        assert_eq!(err, "ERR::UNAUTHORIZED");
    }

    fn folders_body(fav_state: i32) -> serde_json::Value {
        serde_json::json!({
            "code": 0,
            "message": "0",
            "data": {
                "count": 1,
                "list": [
                    {"id": 11, "fid": 11, "mid": 1, "attr": 0, "title": "Default",
                     "media_count": 3, "fav_state": fav_state}
                ]
            }
        })
    }

    #[tokio::test]
    async fn favorited_ids_union_every_folder_and_keep_only_videos() {
        let server = MockServer::start().await;
        Mock::given(method("GET"))
            .and(path("/x/v3/fav/folder/created/list-all"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "code": 0, "message": "0",
                "data": { "count": 2, "list": [
                    { "id": 11, "fid": 11, "mid": 1, "attr": 0, "title": "Default", "media_count": 3 },
                    { "id": 22, "fid": 22, "mid": 1, "attr": 0, "title": "Other", "media_count": 1 }
                ] }
            })))
            .mount(&server)
            .await;
        Mock::given(method("GET"))
            .and(path("/x/v3/fav/resource/ids"))
            .and(query_param("media_id", "11"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "code": 0, "message": "0", "ttl": 1,
                "data": [
                    { "id": 42, "type": 2, "bv_id": "BV1", "bvid": "BV1" },
                    { "id": 7, "type": 12 },
                    { "id": 43, "type": 2 }
                ]
            })))
            .mount(&server)
            .await;
        Mock::given(method("GET"))
            .and(path("/x/v3/fav/resource/ids"))
            .and(query_param("media_id", "22"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "code": 0, "message": "0", "data": null
            })))
            .mount(&server)
            .await;

        let ids = fetch_favorited_video_ids_via(&api_at(&server.uri()), 1)
            .await
            .unwrap();
        assert_eq!(ids, vec![42, 43]);
    }

    #[tokio::test]
    async fn folders_with_rid_reports_fav_state() {
        let server = MockServer::start().await;
        Mock::given(method("GET"))
            .and(path("/x/v3/fav/folder/created/list-all"))
            .and(query_param("rid", "42"))
            .respond_with(ResponseTemplate::new(200).set_body_json(folders_body(1)))
            .mount(&server)
            .await;

        let folders = fetch_favorite_folders_via(&api_at(&server.uri()), 1, Some(42))
            .await
            .unwrap();
        assert_eq!(folders[0].fav_state, Some(1));
    }

    #[tokio::test]
    async fn folders_without_rid_has_no_fav_state() {
        let server = MockServer::start().await;
        Mock::given(method("GET"))
            .and(path("/x/v3/fav/folder/created/list-all"))
            .and(|r: &wiremock::Request| !r.url.query_pairs().any(|(k, _)| k == "rid"))
            .respond_with(ResponseTemplate::new(200).set_body_json(folders_body(1)))
            .mount(&server)
            .await;

        let folders = fetch_favorite_folders_via(&api_at(&server.uri()), 1, None)
            .await
            .unwrap();
        assert_eq!(folders[0].fav_state, None);
    }

    fn mount_write_mock(endpoint: &str, code: i64) -> Mock {
        Mock::given(method("POST"))
            .and(path(endpoint))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "code": code, "message": "0", "ttl": 1, "data": 0
            })))
    }

    #[tokio::test]
    async fn deal_sends_form_with_csrf() {
        let server = MockServer::start().await;
        mount_write_mock("/x/v3/fav/resource/deal", 0)
            .mount(&server)
            .await;

        let api = BiliApi::new(
            build_client().unwrap(),
            server.uri(),
            "SESSDATA=x; bili_jct=jct-val",
        );
        deal_favorite_via(&api, "jct-val", 42, &[11, 22], &[])
            .await
            .unwrap();

        let req = &server.received_requests().await.unwrap()[0];
        let form = form_body(req);
        assert_eq!(form["rid"], "42");
        assert_eq!(form["type"], "2");
        assert_eq!(form["add_media_ids"], "11,22");
        assert_eq!(form["del_media_ids"], "");
        assert_eq!(form["csrf"], "jct-val");
        assert!(!form.contains_key("platform"));
    }

    #[tokio::test]
    async fn deal_treats_already_codes_as_success() {
        for code in [11201, 11202] {
            let server = MockServer::start().await;
            mount_write_mock("/x/v3/fav/resource/deal", code)
                .mount(&server)
                .await;
            deal_favorite_via(&api_at(&server.uri()), "jct", 42, &[], &[11])
                .await
                .unwrap();
        }
    }

    #[test]
    fn map_fav_write_code_table() {
        for (code, expected_str) in [
            (0, None),
            (11201, None),
            (11202, None),
            (-101, Some("ERR::UNAUTHORIZED")),
            (-111, Some("ERR::FAV_CSRF_MISSING")),
            (11203, Some("ERR::FAV_LIMIT_REACHED")),
            (10003, Some("ERR::FAV_VIDEO_GONE")),
            (11010, Some("ERR::FAV_VIDEO_GONE")),
            (2001000, Some("ERR::FAV_FAILED")),
            (-352, Some("ERR::FAV_FAILED")),
            (-412, Some("ERR::FAV_FAILED")),
            (-400, Some("ERR::FAV_FAILED")),
        ] {
            assert_eq!(
                map_fav_write_code(code).err().as_deref(),
                expected_str,
                "code {code}"
            );
        }
    }

    #[tokio::test]
    async fn write_response_without_code_fails() {
        let server = MockServer::start().await;
        Mock::given(method("POST"))
            .and(path("/x/v3/fav/resource/deal"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({})))
            .mount(&server)
            .await;

        let err = deal_favorite_via(&api_at(&server.uri()), "jct", 42, &[11], &[])
            .await
            .unwrap_err();
        assert_eq!(err, "ERR::FAV_FAILED");
    }

    #[tokio::test]
    async fn write_maps_http_429_to_rate_limited() {
        let server = MockServer::start().await;
        Mock::given(method("POST"))
            .and(path("/x/v3/fav/resource/deal"))
            .respond_with(ResponseTemplate::new(429))
            .mount(&server)
            .await;

        let err = deal_favorite_via(&api_at(&server.uri()), "jct", 42, &[11], &[])
            .await
            .unwrap_err();
        assert_eq!(err, "ERR::RATE_LIMITED");
    }

    #[tokio::test]
    async fn write_with_non_json_body_fails_instead_of_reporting_success() {
        let server = MockServer::start().await;
        Mock::given(method("POST"))
            .and(path("/x/v3/fav/resource/batch-del"))
            .respond_with(ResponseTemplate::new(200).set_body_string("<html>blocked</html>"))
            .mount(&server)
            .await;

        let err = remove_favorite_videos_via(&api_at(&server.uri()), "jct", 11, &[42])
            .await
            .unwrap_err();
        assert!(err.contains("Failed to parse"), "got: {err}");
    }

    #[tokio::test]
    async fn batch_del_sends_resources_with_type_and_platform() {
        let server = MockServer::start().await;
        mount_write_mock("/x/v3/fav/resource/batch-del", 0)
            .mount(&server)
            .await;

        let api = BiliApi::new(
            build_client().unwrap(),
            server.uri(),
            "SESSDATA=x; bili_jct=jct-val",
        );
        remove_favorite_videos_via(&api, "jct-val", 11, &[42, 43])
            .await
            .unwrap();

        let req = &server.received_requests().await.unwrap()[0];
        let form = form_body(req);
        assert_eq!(form["media_id"], "11");
        assert_eq!(form["resources"], "42:2,43:2");
        assert_eq!(form["platform"], "web");
        assert_eq!(form["csrf"], "jct-val");
    }

    #[tokio::test]
    async fn batch_del_maps_errors() {
        let server = MockServer::start().await;
        mount_write_mock("/x/v3/fav/resource/batch-del", 11010)
            .mount(&server)
            .await;

        let err = remove_favorite_videos_via(&api_at(&server.uri()), "jct", 11, &[42])
            .await
            .unwrap_err();
        assert_eq!(err, "ERR::FAV_VIDEO_GONE");
    }
}
