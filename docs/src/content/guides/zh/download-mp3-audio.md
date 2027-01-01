---
title: 【bilibili音频提取】只保存MP3音频的方法(免费)
description: 用免费应用Bilibili Downloader GUI从bilibili视频中单独提取并保存MP3音频的方法:适合音乐、电台、ASMR的音频保存,附音质说明与失败排查。
pubDate: 2026-10-07
updated: 2027-01-01
keywords: ["bilibili mp3", "b站 音频 提取", "bilibili 只保存音频"]
order: 5
---

bilibili虽是视频站,但音乐完整版、电台节目、ASMR、课程等"用来听"的内容很多。只提取音频既省空间,又方便通勤、学习时使用。本文介绍用免费应用[Bilibili Downloader GUI](/bilibili-downloader-gui/zh/)将bilibili音频保存为MP3的方法:先下载视频,再用应用自带的音频提取工具提取音轨。

## 适合只存音频的场景

- **音乐**:VOCALOID、华语流行、游戏主题曲完整版
- **电台/直播回放**:以说话为主、画面信息不重要
- **ASMR/环境音**:配合定时关闭睡前听
- **课程/语言学习**:听音频足够复习

应用会先下载视频,之后再提取音频。两步都在应用内完成,无需额外的转换软件。

## MP3保存步骤

1. 启动[Bilibili Downloader GUI](/bilibili-downloader-gui/zh/),粘贴视频链接
2. 选择想要的画质,并在出现**音质**选项时选择音质(部分番剧流媒体的音频已嵌入视频,界面会显示提示),然后开始下载
3. 打开工具中的**音频提取**,选择已保存的MP4,选择MP3或M4A(AAC)与码率预设,指定输出文件后按下**提取音频**

音频提取工具一次处理一个文件。整季番剧请先批量下载(见[番剧指南](/bilibili-downloader-gui/zh/guides/download-bangumi-batch/)),再逐个提取。

## 音质说明

- 提取出的音质最多只能与已保存视频中的音频相当,所以请在下载界面选择最高的**音质**;音频提取工具中高于源码率的预设会被禁用,因为向上转换没有意义(最低的128 kbps预设始终可选,源比特率未知时所有预设均可选)
- M4A(AAC)在相同码率下比MP3音质更好;MP3则是兼容性更广的选择
- 杜比全景声与Hi-Res片源可能需要登录或付费会员,且并非每个视频都有;高音质普遍需要登录(Firefox Cookie、二维码或手动粘贴Cookie)

## 常见问题

### 保存出来的文件是什么?

得到可在任何播放器或音乐App中播放的MP3或M4A文件。下载的视频仍保留在原位,不再需要时可自行删除。

### 能保留字幕吗?

提取的音频不含画面,也不含字幕。需要字幕请保留带嵌入字幕的下载视频,见[字幕下载指南](/bilibili-downloader-gui/zh/guides/download-with-subtitles/)。

### 没有高音质可选?

请检查登录状态;未登录时只能拿到较低画质片源,部分档位还需付费会员。网络错误会自动重试,持续失败请稍后再试。

## 总结

- 先下载视频,再用工具中的音频提取工具提取为MP3/M4A
- [Bilibili Downloader GUI](/bilibili-downloader-gui/zh/)免费、无广告地支持音频提取
- 想要高音质请先登录并选高画质

基础流程见[视频下载方法指南](/bilibili-downloader-gui/zh/guides/how-to-download/),工具对比见[下载器推荐比较](/bilibili-downloader-gui/zh/guides/best-downloaders/)。
