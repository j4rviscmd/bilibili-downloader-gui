---
title: How to Download Bilibili Videos [{year} Update] — Free & Easy
description: A complete guide to downloading and saving Bilibili videos in {year}. Covers the free open-source Bilibili Downloader GUI app step by step, how quality (480p–8K) depends on login status, saving videos with subtitles, online tools vs desktop apps, and fixes for common download errors.
pubDate: 2026-10-07
updated: 2027-01-01
keywords:
  [
    "bilibili download",
    "bilibili video downloader",
    "download bilibili videos {year}",
    "save bilibili videos",
  ]
order: 1
---

Bilibili is one of China's largest video platforms, home to anime, music, gaming content, courses, and much more. However, the platform offers everyday users almost no way to save videos for offline viewing. If you want to watch videos without a stable connection or keep favorites locally, you need a downloader.

This guide covers the ways to download and save Bilibili videos, organized into three approaches: free desktop apps, online tools, and mobile apps. Every step is written for beginners.

## What is Bilibili?

Founded in 2009, Bilibili is a Chinese video sharing platform best known for its danmu (bullet comments) that scroll across the video, much like Nico Nico Douga. Its core content includes anime, bangumi (officially licensed dramas and anime series), gaming, music, and educational videos. For viewers outside China, Bilibili is often the only source for anime titles and VOCALOID music not distributed elsewhere.

Bilibili content falls into three broad types:

- **User-uploaded videos (UGC)**: videos posted by regular users
- **Bangumi**: officially licensed anime and dramas, organized into episodes
- **Courses**: paid and free lecture-style content split into multiple parts

Bilibili Downloader GUI handles user-uploaded videos, bangumi, and free courses uploaded as ordinary multi-part videos; course-platform links (`/cheese/...`) are not supported. Note that some content is region-locked to mainland China and cannot be accessed from overseas at all.

## Before you download: copyright and terms of service

Downloading is only acceptable for **personal viewing**. Respect Bilibili's terms of service and copyright law, and avoid the following:

- Re-uploading or redistributing videos without the rights holder's permission
- Sharing saved paid content with others
- Any commercial use of saved videos

Everything in this guide assumes offline saving strictly for your own viewing.

## Method 1: Use the free app "Bilibili Downloader GUI" (recommended)

The first method is **Bilibili Downloader GUI**, a free, open-source desktop app developed by the author of this article. It runs on Windows, macOS, and Linux (community-supported), with no ads and no account registration required. The full source code is published on GitHub.

Why we recommend it:

- Completely free (no ads, no sign-up)
- Downloads in up to 8K quality (membership tiers apply)
- Embeds subtitles in multiple languages
- Batch episode selection and download for bangumi (anime/drama)
- MP3/M4A extraction from saved videos (Tools → Audio)
- A download queue that keeps saving while you browse, with several parts downloading at once

### Installation (Windows / macOS / Linux)

1. Get the installer for your OS from the [download section of the official site](/bilibili-downloader-gui/#download)
2. On Windows, run the installer; on macOS, open the dmg and drag the app to Applications
3. On Linux, install the `.deb` package or run the AppImage (requires glibc 2.39+ — Debian 13+, Ubuntu 24.04+)
4. If your OS shows a security prompt on first launch, allow it and start the app

### Basic steps: paste the URL and download

1. Open the Bilibili video page in your browser and copy the URL from the address bar
2. Paste the URL into the app; the video info (title, qualities, episodes) appears
3. Pick the quality you want and start the download
4. The finished file lands in the output folder configured in settings (Downloads by default)

Video and audio streams are merged automatically — no extra steps needed.

Want to skip the browser entirely? The app also has built-in search — see [search and download inside the app](/bilibili-downloader-gui/guides/search-and-download/).

### The download queue: it keeps going while you browse

Started downloads run in a queue on the Downloads page, so you can keep searching and queueing more videos while they finish. Several parts download at the same time — how many is controlled by the **Simultaneous Part Downloads** setting (Settings → Download, 1–4 parts, default 2). Raising it finishes batches sooner, but more parallel connections can trip Bilibili rate limiting; if downloads become unstable, lower it. Within each part, segments also download in parallel — how many is set by **Segment Download Parallelism** (1/2/4/6/8, default 8); if Bilibili CDN throttling makes speeds unstable, lower it.

### Choosing quality (480p–8K and how login affects it)

Available quality depends on your Bilibili login state and membership tier:

| State                  | Available quality                                           |
| ---------------------- | ----------------------------------------------------------- |
| Not logged in          | 360p–480p                                                   |
| Logged in              | up to 1080p                                                 |
| Big member (paid tier) | 1080p high bitrate, 1080p60fps, 4K, HDR10, Dolby Vision, 8K |

Log in to your Bilibili account inside the app before downloading if you want high quality.

### Saving videos with subtitles

Subtitles can be saved as soft subtitles (embedded in the MP4 as switchable tracks) or hard subtitles (burned into the video). AI-generated subtitles are handled too. See the [subtitles download guide](/bilibili-downloader-gui/guides/download-with-subtitles/) for details.

Note: downloading subtitles requires being logged in to Bilibili (any login method works).

### How to log in (Firefox cookie / QR code / manual cookie paste)

The app supports three login methods:

- **Firefox cookie auto-detection**: log in to Bilibili in Firefox once — no manual steps needed
- **QR code login**: scan the QR code shown in the app with the Bilibili mobile app
- **Manual cookie paste**: copy the `Cookie` header from your browser's DevTools and paste it into the app; it is verified and stored like a QR session

You can switch between the methods at any time.

### Batch downloading anime (bangumi)

For bangumi, you can pick exactly the episodes you want and download them in one batch. Free courses uploaded as ordinary multi-part videos work the same way; course-platform links (`/cheese/...`) are not supported. See the [bangumi batch download guide](/bilibili-downloader-gui/guides/download-bangumi-batch/) for the full walkthrough.

Collections (合集) and series (系列) work the same way: paste the link and a batch screen opens where you pick whole videos or single parts with one quality, subtitle, and folder setting. On the Favorites and Watch History pages, select several videos (Ctrl+A / Cmd+A selects all loaded videos — scroll down to load the rest first) and add them to the download queue at once. By default, files from a collection or series are saved in a subfolder named after it.

## Method 2: Use an online tool (Tool A–B)

If you can't install software, online tools (we'll call them Tool A and Tool B) let you paste a URL in the browser and grab the video. Convenient, but with real trade-offs:

- Free tiers usually cap quality (often at 720p or below)
- Pages often carry ads and fake download buttons
- You send the video URL to a third-party server — a privacy consideration
- Batch episode downloads and subtitle embedding are rarely supported

For one-off, low-quality saves they work. For anything regular, a desktop app is far more comfortable. See the full [downloader comparison guide](/bilibili-downloader-gui/guides/best-downloaders/) for a type-by-type breakdown.

## Method 3: Save with mobile apps

On iPhone/Android, the official Bilibili app offers downloads for some content, but availability is limited and playback stays inside the app. Third-party mobile downloaders exist but are frequently removed by app store review, so they are not a stable choice.

If you own a PC, saving on the desktop and transferring the file to your phone is the more reliable path.

## Troubleshooting download failures

Most failures come down to one of these:

1. **Region lock**: the content is mainland-China-only and cannot be fetched
2. **Wrong URL**: make sure you pasted a video, bangumi, collection, or series page URL — a homepage or another site's URL won't resolve
3. **Expired login**: if high qualities are missing or bangumi fails, log in again
4. **Network errors**: the app retries automatically; if failures persist, wait and retry later

If nothing helps, report the issue on the GitHub repository's Issues page.

## FAQ

### Does it work on iPhone/Android?

No. Bilibili Downloader GUI is a desktop app for Windows, macOS, and Linux (community-supported). You can transfer saved videos from your PC to your phone for viewing.

### Is it safe? Any viruses?

Yes. It is open source, the full code is published on GitHub, and anyone can inspect it. No ads are bundled.

### Can I save just the audio as MP3?

Yes. Download the video, then extract the audio track to MP3 or M4A with the Audio tool under Tools. See the [MP3 saving guide](/bilibili-downloader-gui/guides/download-mp3-audio/).

## Summary

- **Desktop apps** (Bilibili Downloader GUI): the main choice for high quality, subtitles, and batch downloads
- **Online tools**: no install, but heavily limited
- **Mobile apps**: convenient but unstable

If you want free, high quality, subtitles, and batch downloads in one package, the open-source [Bilibili Downloader GUI](/bilibili-downloader-gui/) is the first candidate. To compare options, read the [Best Bilibili Video Downloaders](/bilibili-downloader-gui/guides/best-downloaders/), and check the [FAQ](/bilibili-downloader-gui/faq/) for other questions.
