---
title: How to Download Bilibili Videos with Subtitles
description: How to save Bilibili videos with embedded or burned-in subtitles. Explains the difference between soft and hard subtitles, AI-generated subtitles, and how to export standalone subtitle files.
pubDate: 2026-10-07
updated: 2027-01-01
keywords:
  [
    "bilibili subtitles download",
    "bilibili video with subtitles",
    "bilibili eng subtitles",
  ]
order: 3
---

Bilibili videos often carry subtitles in Chinese and other languages, added by uploaders or the community. Saving the subtitles together with the video keeps them available offline and lets you use your player's subtitle features. This guide explains how to save videos with subtitles using the free [Bilibili Downloader GUI](/bilibili-downloader-gui/) app.

## Soft subtitles vs hard subtitles

Subtitle saving comes in two modes; [Bilibili Downloader GUI](/bilibili-downloader-gui/) supports both.

| Mode           | How it works                                                                           | Best for                                                        |
| -------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Soft subtitles | Embedded in the MP4 as switchable tracks; players can toggle them and switch languages | People who want to switch subtitles later                       |
| Hard subtitles | Burned into the video; always visible on any device                                    | Watching on phones, TVs, or any player without subtitle support |

A plain download without subtitles is of course also available.

## Steps (subtitle settings in the app)

1. Launch the app and paste the Bilibili video URL
2. Alongside quality, pick a subtitle mode (soft / hard / none); with hard subs, the language is picked by priority (see below)
3. Start the download: soft mode embeds the selected subtitle languages as switchable tracks, hard mode burns the chosen language into the video, and none adds no subtitles
4. Progress is shown live

**Note**: downloading subtitles requires being logged in to Bilibili — Firefox cookie, QR code, and manual cookie paste all work. For login details, see the [main how-to guide](/bilibili-downloader-gui/guides/how-to-download/).

### Set a default subtitle mode once, for every video

In Settings → Download, **Default Subtitle Mode** preselects your choice (off / soft / hard) for every video you load, so the download screen is ready without extra clicks. With **Hard Sub** active, the **Hard Sub Language Priority** list decides which language gets burned: your languages are tried in the order you arrange them, and the first one available in a part is used. Adding "All other languages" to the list covers parts that carry none of your picks.

## Supported languages and AI subtitles

Bilibili videos can carry community-contributed subtitles in many languages. Popular videos tend to have richer subtitle coverage.

**AI-generated subtitles (CC)** are supported as well. Bilibili's speech-recognition subtitles in Chinese can be saved and embedded just like human-made ones.

Available languages vary per video. When you load a video, the app lists the subtitle languages actually available for it.

## Switching tracks in your player, and exporting subtitle files

Soft subtitles travel inside the MP4, so there is no separate file to manage: in VLC, mpv, MPC-HC, and other major players, use the subtitle-track menu to switch languages or turn subtitles off.

**On phones and TVs** without track switching, choose hard subtitles when downloading to guarantee display.

**Need standalone `.srt` files** (to translate or edit them, or to load them manually with a player's "add subtitle track" option)? Open **Subtitle Export** under Tools, paste the video URL, check the parts and languages, and save. The files are named after the video with the language code appended, so placed next to a video saved under the same name they load automatically.

## FAQ

### No subtitles to select or nothing appears?

Either the video has no subtitles at all, or you're not logged in. Log in to Bilibili in the app and try again.

### Can I save English subtitles?

Yes, if the video has English subtitles registered. Otherwise, AI subtitles (Chinese) may be the only option.

### Soft or hard — which should I pick?

Hard subtitles for phones and TVs, soft subtitles if you want language switching in desktop players.

## Summary

- Two modes: soft (embedded track) and hard (burned in)
- [Bilibili Downloader GUI](/bilibili-downloader-gui/) handles multiple languages plus AI subtitles, free
- Login is required for subtitle downloads

If you don't need subtitles, see the [main how-to guide](/bilibili-downloader-gui/guides/how-to-download/). For tool selection, the [downloader comparison](/bilibili-downloader-gui/guides/best-downloaders/) has you covered.
