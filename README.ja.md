[English](README.md) | 日本語 | [简体中文](README.zh.md) | [한국어](README.ko.md) | [Español](README.es.md) | [Français](README.fr.md)

<div align="center">

# Bilibili Downloader GUI

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./public/app-image(searched)_ja.png">
  <img src="./public/app-image(searched)_ja_light.png" alt="App Image">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./public/app-image(url)_ja.png">
  <img src="./public/app-image(url)_ja_light.png" alt="App Image (Fetch by URL)">
</picture>

<img src="./public/app-image(themes)_ja.webp" alt="App Image (Theme Presets)">

<img src="./public/app-demo_en.webp" alt="App Demo">

[![Windows](https://img.shields.io/badge/Windows-Supported-0078D6?style=flat&logo=data:image/svg%2bxml;base64,PHN2ZyByb2xlPSJpbWciIHZpZXdCb3g9IjAgMCAyNCAyNCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48dGl0bGU+V2luZG93cyAxMTwvdGl0bGU+PHBhdGggZmlsbD0iIzAwQTRFRiIgZD0iTTAsMEgxMS4zNzdWMTEuMzcySDBaTTEyLjYyMywwSDI0VjExLjM3MkgxMi42MjNaTTAsMTIuNjIzSDExLjM3N1YyNEgwWm0xMi42MjMsMEgyNFYyNEgxMi42MjMiLz48L3N2Zz4=)](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_Windows_x64-setup.exe)
[![macOS](https://img.shields.io/badge/macOS-Supported-000000?style=flat&logo=apple&logoColor=white)](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_macOS_arm64.dmg)
[![Linux](https://img.shields.io/badge/Linux-Community_Supported-FCC624?style=flat&logo=linux&logoColor=black)](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_Linux_x64.deb)
[![Downloads](https://img.shields.io/github/downloads/j4rviscmd/bilibili-downloader-gui/total?style=flat&color=blue&logo=github&logoColor=white)](https://github.com/j4rviscmd/bilibili-downloader-gui/releases)<br/>
[![Latest Release](https://img.shields.io/github/v/release/j4rviscmd/bilibili-downloader-gui?style=flat&color=green&label=Latest&logo=github&logoColor=white)](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest)
[![Last Commit](https://img.shields.io/github/last-commit/j4rviscmd/bilibili-downloader-gui/main?style=flat&color=1F6FEB&label=Last%20Update&logo=git&logoColor=white)](https://github.com/j4rviscmd/bilibili-downloader-gui/commits/main)
[![CI](https://img.shields.io/github/actions/workflow/status/j4rviscmd/bilibili-downloader-gui/ci.yml?style=flat&label=CI&color=brightgreen&logo=githubactions&logoColor=white)](https://github.com/j4rviscmd/bilibili-downloader-gui/actions/workflows/ci.yml)
[![CodeQL](https://img.shields.io/github/actions/workflow/status/j4rviscmd/bilibili-downloader-gui/codeql.yml?style=flat&label=CodeQL&color=brightgreen&logo=githubactions&logoColor=white)](https://github.com/j4rviscmd/bilibili-downloader-gui/actions/workflows/codeql.yml)
[![CodeRabbit](https://img.shields.io/badge/CodeRabbit-AI%20Code%20Review-FF5700?logo=coderabbit&logoColor=white)](https://coderabbit.ai)
[![OpenSSF Scorecard](https://img.shields.io/ossf-scorecard/github.com/j4rviscmd/bilibili-downloader-gui?style=flat&label=OpenSSF%20Scorecard)](https://scorecard.dev/viewer/?uri=github.com/j4rviscmd/bilibili-downloader-gui)
[![Codecov](https://img.shields.io/codecov/c/github/j4rviscmd/bilibili-downloader-gui?style=flat&label=Codecov&logo=codecov&logoColor=white)](https://codecov.io/gh/j4rviscmd/bilibili-downloader-gui)
[![License](https://img.shields.io/badge/License-MIT-018FF5?style=flat&logo=opensourceinitiative&logoColor=white)](LICENSE)

## Windows/macOS/Linux対応のBilibili動画ダウンローダー

広告なし、追跡なし。100%無料。

**公式サイト:** [bilibili動画ダウンローダー](https://j4rviscmd.github.io/bilibili-downloader-gui/ja/) · [ダウンロードガイド](https://j4rviscmd.github.io/bilibili-downloader-gui/ja/guides/how-to-download/)

</div>

## インストール

### 方法A: インストーラー（推奨）

| プラットフォーム          | ダウンロード                                                                                                                                                                 |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **macOS (Apple Silicon)** | [bilibili-downloader-gui_macOS_arm64.dmg](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_macOS_arm64.dmg)             |
| **macOS (Intel)**         | [bilibili-downloader-gui_macOS_x64.dmg](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_macOS_x64.dmg)                 |
| **Windows**               | [bilibili-downloader-gui_Windows_x64-setup.exe](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_Windows_x64-setup.exe) |
| **Linux (deb)**           | [bilibili-downloader-gui_Linux_x64.deb](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_Linux_x64.deb)                 |
| **Linux (AppImage)**      | [bilibili-downloader-gui_Linux_x64.AppImage](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_Linux_x64.AppImage)       |

> [!NOTE]
> macOSビルドは自己署名証明書によるコード署名を使用しています（Appleの公証は受けていません）。初回起動時に **システム設定 > プライバシーとセキュリティ** で **このまま開く** をクリックしてください。または、以下を実行してください：
>
> ```bash
> xattr -dr com.apple.quarantine "/Applications/bilibili-downloader-gui.app"
> ```

> [!NOTE]
> Linuxビルドはv1.62.0からUbuntu 24.04上でコンパイルされており、glibc 2.39以上（Debian 13+、Ubuntu 24.04+）が必要です。Ubuntu 22.04やDebian 12など古いディストリビューションでは、v1.62.0以降は `GLIBC_2.39 not found` エラーで起動しないため、これらのシステムではアップデートしないでください。

> [!NOTE]
> Linuxはコミュニティサポートです。メンテナにはLinux環境がなく、リリースはCIによる
> ビルドのみで実機検証は行われていません。Linux固有のバグに遭遇した場合は、ご自身の環境で
> 調査と修正の検証を行い、プルリクエストの作成にご協力ください。

Windowsインストーラーは言語選択に対応しています。初回起動時、FFmpegセットアップの開始前にアプリケーションのデフォルト言語を選択します。初期選択はシステム/ブラウザの言語に従い、後から設定で変更できます。

### 方法B: ポータブルZIP（Windowsのみ）

Releaseページでは、ポータブル版のWindows x64 ZIPエディションを2種類提供しています：

- `Windows_x64-light.zip`: ダウンロードサイズが小さく、初回起動時にFFmpegをインストール
- `Windows_x64-with-ffmpeg.zip`: FFmpegとそのライセンス、アップストリームのビルド・ソース情報を同梱し、ネットワークダウンロードなしでFFmpegセットアップが動作

実行前にZIP全体を解凍してください。両エディションともMicrosoft Edge WebView2 Runtimeが必要で、設定は通常のアプリケーションデータディレクトリに保存されます。同梱FFmpegは設定済みライブラリディレクトリにコピーされ、アプリケーション更新後も引き続き利用できます。

> [!WARNING]
> ZIPエディションは自動アップデートされません。[リリースページ](https://github.com/j4rviscmd/bilibili-downloader-gui/releases)を定期的に確認し、手動でアップデートしてください。

## 機能

### ダウンロード

- **高品質動画ダウンロード** - 8K/4K/1080p/720p/HDR10/Dolby Visionから任意の画質を選択可能
- **バングミ（アニメ・シリーズ）対応** - 通常動画に加えて、アニメやシリーズの各話をダウンロード可能
- **マルチパート動画一括保存** - 講座、シリーズなどすべてのパートを自動ダウンロード
- **高速・安定ダウンロード** - CDN自動切り替え、ネットワークエラー時の自動リトライ
- **ダウンロードキュー** - ダウンロード中も検索・キュー追加が可能。ダウンロードページで最大4パートの並列消化、ボトムバーに進捗を表示
- **速度制限** - ダウンロード転送レートを制限。実行中のダウンロードにも即時反映
- **字幕埋め込み** - ソフト/ハード字幕選択、多言語・AI字幕対応。デフォルト字幕モードとハード字幕の優先言語も設定可能
- **弾幕の焼き付け** - 動画の弾幕を保存する動画に焼き付けます。パートごと・バッチ設定・既定値から選べます
- **メタデータ埋め込み** - タイトル・投稿者・表紙をダウンロードしたMP4に書き込み、メディアプレイヤーに表示できるようにします。項目ごとにオン・オフを切り替え可能
- **ハイレゾ音声** - Dolby Atmosおよびハイレゾロスレス音質サポート

### ローカルMP4ツール

- **トリム** - 開始/終了時刻を指定してローカルMP4をカット（ロスレスコピーまたは再エンコード）
- **結合** - 複数のMP4ファイルを1つに結合（コーデック不一致時は自動で再エンコード）
- **音声抽出** - ローカルMP4からMP3/M4Aで音声を抽出、ビットレート選択可能
- **GIF / WebM 生成** - ローカルMP4のクリップからアニメーションGIF（256色）または無音WebMを生成（幅/FPSプリセット）
- **ロゴ透かし削除** - 切り出したフレームにボックスを描いて、ローカルMP4の固定位置のロゴ・透かしを消去（元に戻す/やり直し対応。動画は再エンコード）
- **回転** - ローカルMP4を90/180/270度で回転（高速なメタデータのみの方式、または正確な再エンコード）
- **解像度変換** - ローカルMP4をプリセットか指定した高さに縮小（幅は縦横比に合わせて自動計算。映像は再エンコード、音声はそのままコピー）

### Bilibili連携

- **お気に入り** - Bilibiliのお気に入りフォルダを参照してダウンロード。アプリからのお気に入り追加・削除にも対応。複数選んでダウンロードキューにまとめて追加できます
- **コレクション・シリーズ** - コレクション・シリーズのリンクを貼ると動画一覧が開きます。動画単位でもパート単位でも選べ、画質・字幕・保存先をまとめて指定してダウンロードキューに追加できます
- **投稿者の投稿動画** - 投稿者スペースのリンク（`https://space.bilibili.com/{mid}`）を貼ると投稿一覧が開きます。スクロールで続きを読み込み、選んだ動画をまとめてダウンロードキューに追加できます
- **視聴履歴** - Bilibiliの視聴履歴から直接ダウンロード。複数選んでダウンロードキューにまとめて追加できます
- **動画検索** - アプリ内でキーワードからBilibili動画を検索（ログイン不要）。並び順/長さ/カテゴリで絞り込み、そのままダウンロード設定へ
- **おすすめ動画** - 「人気動画」フィードと「あなたへのおすすめ」を閲覧
- **字幕書き出し** - 動画をダウンロードせずに字幕を言語ごとのSRTファイルで保存（AI字幕にはビリビリへのログインが必要）
- **アプリ内プレビュー** - 検索サムネイルから再生し、内容を確認してからダウンロード
- **短縮URL自動展開** - b23.tvの短縮URLを自動的にフルURLへ展開

### 使いやすさ

- **6言語UI** - 英語 / 日本語 / フランス語 / スペイン語 / 中国語 / 韓国語
- **ワンクリックセットアップ** - FFmpeg自動インストール（機能検証付き）、手動設定不要
- **自動アップデート** - 署名検証付きアップデーターとリリースノートを内蔵
- **履歴検索・エクスポート** - ダウンロード履歴をJSON/CSVにエクスポート
- **テーマ** - ライト/ダークテーマ、44種類のテーマプリセット（tweakcnテーマを含む）、フォントサイズ調整、UIフォントのGoogle Fonts選択
- **トーストの表示位置** - アプリ内トーストの表示位置（上下×左・中・右）を選択。設定 → 通知のテストボタンで試せます
- **OS通知** - ウィンドウがフォーカスされていない間にダウンロードが完了・失敗するとシステム通知を受け取ります。通知をクリックするとウィンドウを復元できます（設定 → 通知で切り替え）
- **スタートアップページ** - 起動時に開くページを選択
- **ページの表示** - 使わないページをサイドバーから非表示にできます。非表示のページはマウントされないためメモリを節約します（コアのダウンロードページは固定）
- **トレイに閉じる** - ウィンドウを閉じるとトレイに隠れ、ダウンロードは継続されます。トレイメニューから復元できます（設定 → 一般で切り替え）

### 認証方法

- **Firefox Cookie自動検出** - FirefoxのCookieを検出し、手動ログインなしで高品質ダウンロード
- **QRコードログイン** - アプリ内でQRコードをスキャンしてログイン
- **手動Cookie貼り付け** - ブラウザのDevToolsからコピーした`Cookie`ヘッダーを貼り付け。QRセッションと同様に検証して保存
  - Cookie・QR・手動ログインはいつでも切り替え可能

### プライバシーとセキュリティ

- **安全な認証情報管理** - QRコードログインの認証情報はAES-256-GCMで暗号化してローカルに保存。Argon2idによる鍵導出でマシン固有の保護を実現
- **ローカルのみ保存** - ダウンロードした動画はPC内にのみ保存
- **トラッキングなし** - Bilibili API、アップデート用のGitHub、セットアップ用のFFmpeg配布ホストとのみ通信、テレメトリなし

## コントリビューション

IssueやPRは歓迎します。

翻訳も大歓迎です — 開発環境セットアップとガイドラインについては[CONTRIBUTING.md](./CONTRIBUTING.md)を参照してください。

## 謝辞

- Tauriチームとコミュニティ
- shadcn/ui、Radix UI、sonnerなどのOSS

## ライセンス

> [!WARNING]
> このアプリは個人利用および教育目的を目的としています。利用規約と著作権法を遵守してください。<br/>
> 権利者の許可なくコンテンツをダウンロードまたは再配布しないでください。<br/>
> 本ソフトウェアの使用により生じたいかなる問題についても、作者は責任を負いません。

MIT License — 詳細は[LICENSE](./LICENSE)を参照してください。
