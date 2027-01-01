---
title: How to Batch Download Bilibili Anime (Bangumi) Episodes
description: How to select and batch download Bilibili anime and drama (bangumi) episodes with the free Bilibili Downloader GUI app. Covers episode selection, combining with subtitles, file management, and copyright notes.
pubDate: 2026-10-07
updated: 2027-01-01
keywords:
  [
    "bilibili anime download",
    "bilibili bangumi batch download",
    "download bilibili episodes",
  ]
order: 4
---

Bilibili is the center of anime streaming in the Chinese-speaking world, including titles never distributed elsewhere. Saving episodes one by one is a chore — this guide shows how to select episodes and batch download bangumi with the free [Bilibili Downloader GUI](/bilibili-downloader-gui/) app.

## What is bangumi?

Bangumi is Bilibili's umbrella for officially distributed anime, dramas, and movies. Each series is organized into episodes under a season page — similar to a series page on Western streaming sites.

- Each episode has its own URL; paste any episode URL and the app lists every episode of that season (season-page URLs are not accepted)
- Some content is paid (big-member exclusive); full access and high quality require login
- Free courses uploaded as ordinary multi-part videos work the same way; course-platform links (`/cheese/...`) are not supported

## Batch download steps (episode selection)

1. Open any episode page of the series (`/bangumi/play/ep…`) in your browser and copy the URL
2. Paste it into [Bilibili Downloader GUI](/bilibili-downloader-gui/) — the episode list for the series appears
3. Check the episodes you want (select-all works too)
4. Choose quality and, if needed, subtitles, then start the download
5. Episodes save one after another into your output folder

High quality (1080p and above) requires login — any login method works. See the [main how-to guide](/bilibili-downloader-gui/guides/how-to-download/) for login steps.

## Collections, series, favorites, and watch history

The same batch flow covers user-made lists and your own library:

- **Collections (合集) and series (系列)**: paste the link into the app and a batch screen lists its videos. Every video is selected at first; pick whole videos or single parts, set quality, subtitles, and folder once, and add them all to the queue. Part lists load only when you ask, so long lists open quickly
- **Favorites and Watch History**: open the page, scroll down to load the videos you want, select several videos (Ctrl+A / Cmd+A selects all loaded videos), and add them to the download queue in one go

## Combining with subtitles

Batch downloads support subtitle embedding at the same time:

- **Hard subtitles**: burned in, ready for phones and TVs
- **Soft subtitles**: embedded in the MP4 as switchable tracks

Subtitle details are in the [subtitles guide](/bilibili-downloader-gui/guides/download-with-subtitles/).

## Managing saved files

- The output folder is configurable in settings (Downloads by default)
- Long series produce many files; grouping one folder per series is recommended
- By default, videos from a collection or series go into a subfolder named after it, so a whole list stays together
- Network errors retry automatically, so long batches can run unattended

## Copyright notes

Bangumi includes official paid content. Keep saving strictly for **personal viewing**. Redistribution, sharing, or commercial use of saved files may constitute copyright infringement. Big-member episodes can only be saved within what your own account can watch.

## FAQ

### The episode list doesn't appear?

Check that the URL is a bangumi episode page (`/bangumi/play/ep…`) — a season page or a plain user-uploaded video URL won't show a list. If it still fails, re-check your login.

### Why do some episodes fail?

Region-locked (mainland-China-only) or big-member episodes may not be fetchable depending on login and membership state.

### Can I save audio only?

Not in one step. Batch download the episodes as videos first, then extract each file to MP3 or M4A with the Audio tool under Tools. See the [MP3 guide](/bilibili-downloader-gui/guides/download-mp3-audio/).

## Summary

- Paste an episode URL, pick episodes, batch download
- Login for quality and for subtitles
- Personal viewing only

Start from the [main how-to guide](/bilibili-downloader-gui/guides/how-to-download/) for basics, or see the [downloader comparison](/bilibili-downloader-gui/guides/best-downloaders/) to weigh options.
