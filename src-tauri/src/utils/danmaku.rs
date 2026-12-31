//! Bilibili danmaku: XML parsing and ASS rendering for video burn-in.

use quick_xml::events::Event;
use quick_xml::reader::Reader;
use quick_xml::XmlVersion;

#[derive(Debug, Clone, PartialEq)]
pub struct Danmaku {
    pub progress_secs: f64,
    pub mode: u8,
    pub font_size: u8,
    pub color: u32,
    pub pool: u8,
    pub text: String,
}

const BASE_WIDTH: f64 = 1920.0;
const BASE_FONT: f64 = 40.0;
const SCROLL_DURATION_SECS: f64 = 8.0;
const FIXED_SECS: f64 = 4.0;
const SCREEN_RATIO: f64 = 0.5;

pub fn parse_danmaku_xml(xml: &str) -> Result<Vec<Danmaku>, String> {
    let cleaned: String = xml.chars().filter(|c| is_xml_char(*c)).collect();
    let mut reader = Reader::from_str(&cleaned);
    let version = XmlVersion::Implicit1_0;
    let mut items = Vec::new();
    let mut open: Option<(Danmaku, String)> = None;
    loop {
        match reader
            .read_event()
            .map_err(|e| format!("Failed to parse danmaku XML: {e}"))?
        {
            Event::Start(e) => {
                if e.name().as_ref() == "d" && open.is_none() {
                    let attrs = e
                        .attributes()
                        .filter_map(|a| a.ok())
                        .find(|a| a.key.as_ref() == "p")
                        .and_then(|a| a.normalized_value(version).ok());
                    open = attrs
                        .and_then(|p| parse_attrs(&p))
                        .map(|d| (d, String::new()));
                }
            }
            Event::Text(t) => {
                if let Some((_, text)) = open.as_mut() {
                    text.push_str(&t.xml_content(version));
                }
            }
            Event::GeneralRef(r) => {
                if let Some((_, text)) = open.as_mut() {
                    match r.resolve_char_ref() {
                        Ok(Some(ch)) => text.push(ch),
                        Ok(None) => {
                            if let Some(resolved) = quick_xml::escape::resolve_predefined_entity(&r)
                            {
                                text.push_str(resolved);
                            } else {
                                text.push('&');
                                text.push_str(&r);
                                text.push(';');
                            }
                        }
                        Err(_) => open = None,
                    }
                }
            }
            Event::CData(c) => {
                if let Some((_, text)) = open.as_mut() {
                    text.push_str(&c.xml_content(version));
                }
            }
            Event::End(e) => {
                if e.name().as_ref() == "d" {
                    if let Some((mut item, text)) = open.take() {
                        if !text.is_empty() {
                            item.text = text;
                            items.push(item);
                        }
                    }
                }
            }
            Event::Eof => break,
            _ => {}
        }
    }
    Ok(items)
}

fn is_xml_char(c: char) -> bool {
    matches!(c, '\t' | '\n' | '\r' | '\u{20}'..='\u{D7FF}' | '\u{E000}'..='\u{FFFD}' | '\u{10000}'..)
}

// Note: field indexes follow bilibili's documented p-attribute layout
// (references/bilibili-api-docs/docs/danmaku/danmaku_xml.md)
fn parse_attrs(p: &str) -> Option<Danmaku> {
    let f: Vec<&str> = p.split(',').collect();
    Some(Danmaku {
        progress_secs: f.first()?.trim().parse::<f64>().ok()?.max(0.0),
        mode: f.get(1)?.trim().parse().ok()?,
        font_size: f.get(2).and_then(|v| v.trim().parse().ok()).unwrap_or(25),
        color: f.get(3)?.trim().parse().ok()?,
        pool: f.get(5).and_then(|v| v.trim().parse().ok()).unwrap_or(0),
        text: String::new(),
    })
}

pub fn danmaku_to_ass(items: &[Danmaku], width: u32, height: u32) -> (String, usize) {
    let scale = f64::from(width) / BASE_WIDTH;
    let lane_h = scaled_font(BASE_FONT * scale);
    let outline = ((2.0 * scale).round() as u32).max(1);
    let lanes = ((f64::from(height) * SCREEN_RATIO / f64::from(lane_h)).floor() as usize).max(1);

    let mut out = String::new();
    for line in [
        "[Script Info]",
        "ScriptType: v4.00+",
        &format!("PlayResX: {width}"),
        &format!("PlayResY: {height}"),
        "WrapStyle: 2",
        "ScaledBorderAndShadow: yes",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
        &format!(
            "Style: Danmaku,Sans,{lane_h},&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,{outline},0,7,0,0,0,0"
        ),
        "[Events]",
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ] {
        out.push_str(line);
        out.push('\n');
    }

    let mut rendered = 0usize;
    let mut scroll = vec![Lane::FREE; lanes];
    let mut reverse = vec![Lane::FREE; lanes];
    let mut top = vec![f64::NEG_INFINITY; lanes];
    let mut bottom = vec![f64::NEG_INFINITY; lanes];
    // Why: pool 1 is bilibili's subtitle pool and modes 7-9 (advanced/code/BAS)
    // are programmatically positioned comments this lane renderer cannot draw
    // (references/bilibili-api-docs/docs/danmaku/danmaku_xml.md)
    let mut renderable: Vec<&Danmaku> = items
        .iter()
        .filter(|d| d.pool != 1 && !(7..=9).contains(&d.mode))
        .collect();
    renderable.sort_by(|a, b| a.progress_secs.total_cmp(&b.progress_secs));

    for d in renderable {
        let t = d.progress_secs;
        let font = match d.font_size {
            18 => scaled_font(BASE_FONT * 18.0 / 25.0 * scale),
            36 => scaled_font(BASE_FONT * 36.0 / 25.0 * scale),
            _ => lane_h,
        };
        let normalized = d.text.replace("\r\n", "\n");
        let line_count = normalized.split('\n').count();
        let text_width = normalized
            .split('\n')
            .map(|l| l.chars().count())
            .max()
            .unwrap_or(0) as u32
            * font;
        let needed = line_count * font.div_ceil(lane_h) as usize;
        let (end, tag) = match d.mode {
            4 | 5 => {
                let pool = if d.mode == 4 { &mut bottom } else { &mut top };
                let Some(lane) = free_run(pool.len(), needed, |j| pool[j] <= t) else {
                    continue;
                };
                pool[lane..lane + needed].fill(t + FIXED_SECS);
                let y_top = lane as u32 * lane_h;
                let y = if d.mode == 4 {
                    height.saturating_sub(font * line_count as u32 + y_top)
                } else {
                    y_top
                };
                (t + FIXED_SECS, format!("\\an8\\pos({},{y})", width / 2))
            }
            mode => {
                let pool = if mode == 6 { &mut reverse } else { &mut scroll };
                let speed = f64::from(text_width + width) / SCROLL_DURATION_SECS;
                let block = f64::from(text_width + lane_h) / speed;
                let Some(lane) = free_run(pool.len(), needed, |j| {
                    t - pool[j].start >= pool[j].block.max(block)
                }) else {
                    continue;
                };
                pool[lane..lane + needed].fill(Lane { start: t, block });
                let y_top = lane as u32 * lane_h;
                let (from, to) = if mode == 6 {
                    (-(text_width as i64), i64::from(width))
                } else {
                    (i64::from(width), -(text_width as i64))
                };
                (
                    t + SCROLL_DURATION_SECS,
                    format!("\\an7\\move({from},{y_top},{to},{y_top})"),
                )
            }
        };
        let mut tag = tag;
        if font != lane_h {
            tag.insert_str(0, &format!("\\fs{font}"));
        }
        if d.color & 0xFF_FFFF != 0xFF_FFFF {
            let rgb = d.color & 0xFF_FFFF;
            tag.push_str(&format!(
                "\\c&H{:02X}{:02X}{:02X}&",
                rgb & 0xFF,
                (rgb >> 8) & 0xFF,
                (rgb >> 16) & 0xFF
            ));
        }
        out.push_str(&format!(
            "Dialogue: 2,{},{},Danmaku,,0,0,0,,{{{tag}}}{}\n",
            ass_time(t),
            ass_time(end),
            escape_ass(&d.text)
        ));
        rendered += 1;
    }
    (out, rendered)
}

#[derive(Clone, Copy)]
struct Lane {
    start: f64,
    block: f64,
}

impl Lane {
    const FREE: Lane = Lane {
        start: f64::NEG_INFINITY,
        block: 0.0,
    };
}

fn scaled_font(px: f64) -> u32 {
    (px.round() as u32).max(8)
}

fn free_run(len: usize, needed: usize, free: impl Fn(usize) -> bool) -> Option<usize> {
    (0..=len.checked_sub(needed)?).find(|&i| (i..i + needed).all(&free))
}

fn ass_time(secs: f64) -> String {
    let cs = (secs * 100.0).floor() as u64;
    format!(
        "{}:{:02}:{:02}.{:02}",
        cs / 360_000,
        (cs / 6_000) % 60,
        (cs / 100) % 60,
        cs % 100
    )
}

fn escape_ass(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut chars = text.chars().peekable();
    while let Some(c) = chars.next() {
        match c {
            '{' => out.push_str("\\{"),
            '}' => out.push_str("\\}"),
            '\\' => out.push('\u{FF3C}'),
            '\r' => {
                if chars.peek() == Some(&'\n') {
                    chars.next();
                }
                out.push_str("\\N");
            }
            '\n' => out.push_str("\\N"),
            _ => out.push(c),
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE: &str = r#"<?xml version="1.0" encoding="UTF-8"?><i><chatserver>chat.bilibili.com</chatserver><maxlimit>3000</maxlimit><state>0</state>
<d p="0.00000,5,25,15138834,1587615763,0,9eeacb3b,31705576815722501,10">注意：&lt;此&gt;视频</d>
<d p="12.500,1,25,16777215,1587615763,1,abc,123">字幕池</d>
<d p="bad,1,25,16777215,1,0,a,1">x</d>
<d p="1.0,7,25,16777215,1,0,a,1,5"><![CDATA[a & b]]></d>
<d>no attr</d>
</i>"#;

    fn dm(t: f64, mode: u8, text: &str) -> Danmaku {
        Danmaku {
            progress_secs: t,
            mode,
            font_size: 25,
            color: 16777215,
            pool: 0,
            text: text.into(),
        }
    }

    fn sized(t: f64, mode: u8, font_size: u8, text: &str) -> Danmaku {
        Danmaku {
            font_size,
            ..dm(t, mode, text)
        }
    }

    fn dialogues(ass: &str) -> Vec<&str> {
        ass.lines()
            .filter(|l| l.starts_with("Dialogue: "))
            .collect()
    }

    #[test]
    fn decodes_entities_and_cdata() {
        let items = parse_danmaku_xml(SAMPLE).unwrap();
        assert_eq!(items[0].text, "注意：<此>视频");
        assert_eq!(items[2].text, "a & b");
    }

    #[test]
    fn skips_malformed_entries_and_accepts_eight_fields() {
        let items = parse_danmaku_xml(SAMPLE).unwrap();
        assert_eq!(items.len(), 3);
        assert_eq!(
            items[1],
            Danmaku {
                progress_secs: 12.5,
                mode: 1,
                font_size: 25,
                color: 16777215,
                pool: 1,
                text: "字幕池".into()
            }
        );
        assert_eq!(
            (items[0].mode, items[0].color, items[0].pool),
            (5, 15138834, 0)
        );
    }

    #[test]
    fn empty_document_is_ok_and_empty() {
        assert!(parse_danmaku_xml("<i></i>").unwrap().is_empty());
    }

    #[test]
    fn strips_characters_xml_forbids() {
        let items =
            parse_danmaku_xml("<i><d p=\"0,1,25,16777215,1,0,a,1,5\">a\u{1}b</d></i>").unwrap();
        assert_eq!(items[0].text, "ab");
    }

    #[test]
    fn landscape_header_and_first_scroll_line() {
        let ass = danmaku_to_ass(&[dm(1.0, 1, "あいうえお")], 1920, 1080).0;
        assert_eq!(dialogues(&ass).len(), 1);
        assert!(ass.contains("PlayResX: 1920\nPlayResY: 1080"));
        assert!(ass.contains("Style: Danmaku,Sans,40,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,0,7,0,0,0,0"));
        assert_eq!(
            dialogues(&ass),
            vec!["Dialogue: 2,0:00:01.00,0:00:09.00,Danmaku,,0,0,0,,{\\an7\\move(1920,0,-200,0)}あいうえお"]
        );
    }

    #[test]
    fn scroll_lane_is_reusable_once_the_tail_entered() {
        let ass = danmaku_to_ass(
            &[dm(1.0, 1, "あいうえお"), dm(1.5, 1, "か"), dm(2.0, 1, "き")],
            1920,
            1080,
        )
        .0;
        let d = dialogues(&ass);
        assert!(d[1].contains("{\\an7\\move(1920,40,-40,40)}か"));
        assert!(d[2].contains("{\\an7\\move(1920,0,-40,0)}き"));
    }

    #[test]
    fn long_danmaku_scroll_faster_but_stay_for_the_same_eight_seconds() {
        let items = [
            dm(0.0, 1, &"長".repeat(50)),
            dm(2.0, 1, &"中".repeat(20)),
            dm(4.5, 1, "短"),
        ];
        let ass = danmaku_to_ass(&items, 1920, 1080).0;
        let d = dialogues(&ass);
        // (1920 + 2000) / 8 = 490 px/s, faster than the 800 px one (340 px/s).
        assert!(d[0].contains("0:00:00.00,0:00:08.00,") && d[0].contains("\\move(1920,0,-2000,0)"));
        // The lane of the long one stays blocked for (2000 + 40) / 490 s.
        assert!(
            d[1].contains("0:00:02.00,0:00:10.00,") && d[1].contains("\\move(1920,40,-800,40)")
        );
        assert!(d[2].contains("0:00:04.50,0:00:12.50,") && d[2].contains("\\move(1920,0,-40,0)"));
    }

    #[test]
    fn fixed_danmaku_use_top_and_bottom_lanes_for_four_seconds() {
        let ass = danmaku_to_ass(
            &[
                dm(3.0, 5, "上1"),
                dm(3.0, 5, "上2"),
                dm(3.0, 4, "下1"),
                dm(3.0, 4, "下2"),
            ],
            1920,
            1080,
        )
        .0;
        let d = dialogues(&ass);
        assert!(d[0].contains("0:00:03.00,0:00:07.00") && d[0].contains("{\\an8\\pos(960,0)}上1"));
        assert!(d[1].contains("{\\an8\\pos(960,40)}上2"));
        assert!(d[2].contains("{\\an8\\pos(960,1040)}下1"));
        assert!(d[3].contains("{\\an8\\pos(960,1000)}下2"));
    }

    #[test]
    fn colors_use_bgr_and_white_gets_no_tag() {
        let mut red = dm(0.0, 5, "赤");
        red.color = 0xFF0000;
        let ass = danmaku_to_ass(&[red, dm(0.0, 5, "白")], 1920, 1080).0;
        let d = dialogues(&ass);
        assert!(d[0].contains("{\\an8\\pos(960,0)\\c&H0000FF&}赤"));
        assert!(d[1].contains("{\\an8\\pos(960,40)}白"));
    }

    #[test]
    fn skips_subtitle_pool_and_advanced_modes_and_drops_when_lanes_are_full() {
        let mut pool = dm(0.0, 1, "pool");
        pool.pool = 1;
        let adv = dm(0.0, 7, "adv");
        let mut items = vec![pool, adv];
        items.extend((0..14).map(|i| dm(0.0, 1, &format!("n{i}"))));
        let ass = danmaku_to_ass(&items, 1920, 1080).0;
        let d = dialogues(&ass);
        assert_eq!(d.len(), 13);
        assert!(d[0].ends_with("}n0") && d[12].ends_with("}n12"));
        assert!(d.iter().all(|l| !l.contains("n13")));
    }

    #[test]
    fn portrait_video_uses_its_own_size() {
        let ass = danmaku_to_ass(&[dm(0.0, 5, "縦")], 1080, 1920).0;
        assert!(ass.contains("PlayResX: 1080\nPlayResY: 1920"));
        assert!(ass.contains("Style: Danmaku,Sans,23,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,1,0,7,0,0,0,0"));
        assert!(dialogues(&ass)[0].contains("{\\an8\\pos(540,0)}縦"));
    }

    #[test]
    fn escapes_override_braces_backslash_and_newlines() {
        let ass = danmaku_to_ass(&[dm(0.0, 5, "a{b}\r\nc\\d")], 1920, 1080).0;
        assert!(dialogues(&ass)[0].ends_with("}a\\{b\\}\\Nc＼d"));
    }

    #[test]
    fn sorts_by_progress_and_formats_hours() {
        let ass = danmaku_to_ass(&[dm(3661.5, 5, "late"), dm(2.0, 5, "early")], 1920, 1080).0;
        let d = dialogues(&ass);
        assert!(d[0].contains("}early") && d[1].starts_with("Dialogue: 2,1:01:01.50,1:01:05.50,"));
    }

    #[test]
    fn empty_input_has_no_events() {
        let (ass, rendered) = danmaku_to_ass(&[], 1920, 1080);
        assert_eq!(rendered, 0);
        assert!(dialogues(&ass).is_empty());
        assert!(ass.contains("[Events]"));
    }

    #[test]
    fn clamps_negative_progress_and_rejects_missing_fields() {
        let items = parse_danmaku_xml(
            r#"<i><d p="-2.0, 1, 25, 16777215, 1">neg</d><d p="0,1,25">short</d><d p="x,1,25,16777215,1,0,a,1">bad</d><d p="0,1,25,16777215">four</d></i>"#,
        )
        .unwrap();
        assert_eq!(items.len(), 2);
        assert_eq!(items[0].progress_secs, 0.0);
        assert_eq!(items[0].pool, 0);
        assert_eq!(items[1].text, "four");
    }

    #[test]
    fn resolves_numeric_and_unknown_entities_and_skips_empty_text() {
        let items = parse_danmaku_xml(
            r#"<i><d p="0,1,25,16777215,1,0,a,1,5">&#65;&amp;b&foo;c</d><d p="0,1,25,16777215,1,0,a,1,5"></d><d p="0,1,25,16777215,1,0,a,1,5">e</d></i>"#,
        )
        .unwrap();
        assert_eq!(items.len(), 2);
        assert_eq!(items[0].text, "A&b&foo;c");
        assert_eq!(items[1].text, "e");
    }

    #[test]
    fn invalid_char_reference_drops_the_entry() {
        let items = parse_danmaku_xml(
            r#"<i><d p="0,1,25,16777215,1,0,a,1,5">ok&#zz;bad</d><d p="0,1,25,16777215,1,0,a,1,5">kept</d></i>"#,
        )
        .unwrap();
        assert_eq!(items.len(), 1);
        assert_eq!(items[0].text, "kept");
    }

    #[test]
    fn malformed_xml_is_an_error() {
        let err =
            parse_danmaku_xml(r#"<i><d p="0,1,25,16777215,1,0,a,1,5">x</b></i>"#).unwrap_err();
        assert!(err.contains("Failed to parse"));
    }

    #[test]
    fn escape_turns_lone_newlines_and_carriage_returns_into_breaks() {
        let ass = danmaku_to_ass(&[dm(0.0, 5, "a\nb\rc")], 1920, 1080).0;
        assert!(dialogues(&ass)[0].ends_with("}a\\Nb\\Nc"));
    }

    #[test]
    fn tiny_width_clamps_font_size() {
        let ass = danmaku_to_ass(&[dm(0.0, 5, "x")], 100, 100).0;
        assert!(ass.contains("Style: Danmaku,Sans,8,"));
    }

    #[test]
    fn reads_the_font_size_field() {
        let items = parse_danmaku_xml(
            "<i><d p=\"0,1,36,16777215,1,0,a,1,5\">a</d><d p=\"0,1,x,16777215,1,0,a,1,5\">b</d></i>",
        )
        .unwrap();
        assert_eq!(items[0].font_size, 36);
        assert_eq!(items[1].font_size, 25);
    }

    #[test]
    fn font_sizes_follow_the_three_tiers() {
        let items = [
            sized(0.0, 5, 18, "小"),
            sized(0.0, 5, 25, "標準"),
            sized(0.0, 5, 36, "大"),
        ];
        let ass = danmaku_to_ass(&items, 1920, 1080).0;
        let d = dialogues(&ass);
        assert!(d[0].contains("{\\fs29\\an8\\pos(960,0)}小"));
        assert!(d[1].contains("{\\an8\\pos(960,40)}標準"));
        assert!(d[2].contains("{\\fs58\\an8\\pos(960,80)}大"));
    }

    #[test]
    fn large_danmaku_reserve_two_lanes() {
        let mut items: Vec<Danmaku> = (0..11).map(|i| dm(0.0, 1, &format!("n{i}"))).collect();
        items.push(sized(0.0, 1, 36, "大"));
        items.push(dm(0.0, 1, "last"));
        let ass = danmaku_to_ass(&items, 1920, 1080).0;
        let d = dialogues(&ass);
        assert_eq!(d.len(), 12);
        assert!(d[11].contains("{\\fs58\\an7\\move(1920,440,-58,440)}大"));
        assert!(d.iter().all(|l| !l.ends_with("}last")));
    }

    #[test]
    fn small_bottom_danmaku_sits_flush_with_the_bottom_edge() {
        let ass = danmaku_to_ass(&[sized(0.0, 4, 18, "小")], 1920, 1080).0;
        assert!(dialogues(&ass)[0].contains("{\\fs29\\an8\\pos(960,1051)}小"));
    }

    #[test]
    fn reverse_danmaku_scroll_left_to_right_in_their_own_lanes() {
        let ass = danmaku_to_ass(&[dm(1.0, 1, "右から"), dm(1.0, 6, "左から")], 1920, 1080).0;
        let d = dialogues(&ass);
        assert!(d[0].contains("{\\an7\\move(1920,0,-120,0)}右から"));
        assert!(d[1].contains("{\\an7\\move(-120,0,1920,0)}左から"));
    }

    #[test]
    fn multiline_danmaku_reserve_one_lane_per_rendered_line() {
        let ass = danmaku_to_ass(&[dm(0.0, 5, "one\ntwo"), dm(0.0, 5, "three")], 1920, 1080).0;
        let d = dialogues(&ass);
        assert!(d[0].contains("{\\an8\\pos(960,0)}one\\Ntwo"));
        assert!(d[1].contains("{\\an8\\pos(960,80)}three"));
    }

    #[test]
    fn multiline_bottom_danmaku_stay_inside_the_frame() {
        let ass = danmaku_to_ass(&[dm(0.0, 4, "a\nb")], 1920, 1080).0;
        assert!(dialogues(&ass)[0].contains("{\\an8\\pos(960,1000)}a\\Nb"));
    }

    #[test]
    fn multiline_scroll_width_uses_the_longest_line() {
        let ass = danmaku_to_ass(&[dm(0.0, 1, "short\nlongerline")], 1920, 1080).0;
        assert!(dialogues(&ass)[0].contains("\\move(1920,0,-400,0)"));
    }
}
