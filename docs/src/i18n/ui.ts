/**
 * Supported languages with their display names.
 */
export const languages = {
  en: "English",
  ja: "日本語",
  zh: "中文",
  ko: "한국어",
  es: "Español",
  fr: "Français",
} as const;

/**
 * Default language code used when no language is specified or detected.
 */
export const defaultLang = "en";

/**
 * Union type of all supported language codes.
 */
export type Lang = keyof typeof languages;

/**
 * Extracts the language code from a URL pathname.
 *
 * Parses the URL to extract the first path segment after the base path
 * and validates it against supported languages. Returns the default
 * language if no valid language is found.
 *
 * @param url - The URL object to parse
 * @returns The detected language code, or defaultLang if not found
 *
 * @example
 * ```ts
 * const url = new URL('https://example.com/ja/page');
 * getLangFromUrl(url); // Returns 'ja'
 * ```
 */
export function getLangFromUrl(url: URL): Lang {
  // Why: the site deploys to GitHub Pages under a base path (see `base` in
  // astro.config.mjs), so the base must be stripped before the first real
  // path segment can be read as the locale
  const basePath = import.meta.env.BASE_URL;
  const pathWithoutBase = url.pathname.replace(
    new RegExp(`^${basePath}/?`),
    "/",
  );
  const [, lang] = pathWithoutBase.split("/");
  if (lang in languages) return lang as Lang;
  return defaultLang;
}

/**
 * Retrieves a nested value from an object using a key path.
 *
 * Traverses the object hierarchy using the provided keys array.
 * Returns undefined if any key in the path does not exist.
 *
 * @param obj - The object to traverse
 * @param keys - Array of keys representing the path to the value
 * @returns The nested value, or undefined if not found
 *
 * @internal
 */
function getNestedValue(obj: Record<string, unknown>, keys: string[]): unknown {
  let value: unknown = obj;
  for (const k of keys) {
    if (typeof value === "object" && value !== null && k in value) {
      value = (value as Record<string, unknown>)[k];
    } else {
      return undefined;
    }
  }
  return value;
}

/**
 * Creates a translation function for the specified language.
 *
 * Returns a function that accepts dot-notation keys to retrieve
 * translated strings. Automatically falls back to English if
 * the key is not found in the specified language.
 *
 * @param lang - The language code to use for translations
 * @returns A translation function that accepts a key and returns the translated string
 *
 * @example
 * ```ts
 * const t = useTranslations('ja');
 * t('hero.title'); // Returns 'Bilibili動画ダウンローダー'
 * ```
 */
export function useTranslations(lang: Lang) {
  return function t(key: string): string {
    const keys = key.split(".");
    const value = getNestedValue(translations[lang], keys);
    if (typeof value === "string") return value;

    // Fallback to English if translation not found
    // Caution: a key missing in both the target language and English renders
    // the raw dot-notation key to users with no build-time error; per the
    // AGENTS.md i18n rule, new keys must be added to all 6 languages
    const fallbackValue = getNestedValue(translations[defaultLang], keys);
    return typeof fallbackValue === "string" ? fallbackValue : key;
  };
}

/**
 * Generates a localized path by prefixing the language code.
 *
 * For the default language (English), returns the path unchanged.
 * For other languages, prepends the language code to the path.
 *
 * @param path - The base path (e.g., '/faq')
 * @param lang - The target language code
 * @returns The localized path with language prefix
 *
 * @example
 * ```ts
 * getLocalizedPath('/faq', 'ja'); // Returns '/ja/faq'
 * getLocalizedPath('/faq', 'en'); // Returns '/faq'
 * ```
 */
export function getLocalizedPath(path: string, lang: Lang): string {
  // Constraint: astro.config.mjs sets prefixDefaultLocale: false, so English
  // pages live at the site root; prefixing "en" would produce a 404 link
  return lang === defaultLang ? path : `/${lang}${path}`;
}

// 翻訳データ（UI用）
// Note: "|" inside copy strings is markup, not punctuation — src/lib/text.ts
// turns "|" into <wbr/> (br) and the first closed "|…|" pair into <mark> (em)
export const translations: Record<Lang, Record<string, unknown>> = {
  en: {
    meta: {
      indexTitle:
        "Bilibili Video Downloader — Free, 4K & Subtitles | Windows & macOS",
      indexDescription:
        "Free open-source Bilibili downloader for Windows & macOS. Search videos inside the app, download in up to 4K, embed subtitles in 15 languages, batch-download anime. No ads.",
      faqTitle: "FAQ | Bilibili Video Downloader",
      faqDescription:
        "Frequently asked questions about Bilibili Downloader GUI: what to do when a download fails, login methods (Firefox cookie / QR code), quality limits, subtitles in 15 languages, audio-only MP3 saving, and safety.",
    },
    nav: {
      guides: "Guides",
      faq: "FAQ",
      architecture: "Architecture",
      github: "GitHub repository",
      main: "Main navigation",
      menu: "Menu",
      language: "Language",
      darkMode: "Dark theme",
      skipToContent: "Skip to content",
    },
    guides: {
      title: "Bilibili Download Guides & How-tos",
      subtitle:
        "Step-by-step guides: how to download Bilibili videos, downloader comparisons, subtitles, batch anime downloads, and MP3 extraction.",
      toc: "Table of Contents",
      related: "Related Guides",
      breadcrumb: "Breadcrumb",
      tableScroll: "Table (scrolls horizontally)",
    },
    hero: {
      title: "Bilibili Video Downloader",
      heading: "Bilibili Video Downloader",
      lead: "Search Bilibili, |save the video|. No URL copying. Watch offline.",
      description: "Download videos from Bilibili with ease",
      dlWindows: "Download for Windows",
      dlMacos: "Choose the macOS version",
      dlLinux: "Download for Linux",
      badge: "Free · Open source · No ads",
      platformsNote: "A desktop app for Windows, macOS and Linux.",
      github: "View source on GitHub",
      githubStars: "GitHub stars",
      mockNote: "This image is an illustration. Real screens are shown below.",
    },
    theme: {
      legend: "Choose your theme",
    },
    trust: {
      title: "The source code is public. Anyone can check what is inside.",
      items: {
        opensource: "Open source (MIT license)",
        adfree: "No ads, no tracking",
        autoupdate: "Signed auto-updates",
        platforms: "Windows, macOS and Linux",
      },
    },
    stats: {
      about: "About ",
      downloads: "Installer downloads",
      releases: "Releases",
      latestPrefix: "Latest ",
      subtitleLanguages: "Subtitle languages (up to)",
      asOfPrefix: "As of ",
      asOfSuffix: "",
    },
    useCases: {
      title: "What you can do with it",
      search: "Searching and saving, all in the app",
      batch: "Save a whole series at once",
      av: "Save with subtitles, or audio only",
      readGuide: "Read the guide",
    },
    features: {
      title: "Features",
      moreTitle: "More features",
      newBadge: "New",
      list: {
        search: "In-App Video Search",
        recommend: "Personalized Recommendations",
        theme: "44 Theme Presets",
        download: "Video & Audio Download",
        quality: "Multiple Quality Options",
        subtitle: "Subtitle Download",
        cdn: "Fast & Stable Downloads",
        batch: "Batch Download",
        bangumi: "Anime & Drama Support",
        hires: "Hi-Res Audio",
        localTools: "Local MP4 Tools",
        bilibili: "Bilibili Integration",
        autoupdate: "Auto-update",
        adfree: "Ad-free",
      },
      descriptions: {
        search:
          "Search bilibili right inside the app — keyword search with suggestions, an infinite-scroll popular feed, and hover previews. No URL copying needed.",
        recommend:
          'Signed in? A "For you" shelf surfaces bilibili\'s real recommendation engine in 12 large cards, each tagged with why it was recommended.',
        theme:
          "Light and dark themes with 44 presets, including tweakcn themes. Switch presets from the palette button in the toolbar, adjust the font size to taste, and pick your UI font from 67 Google Fonts.",
        download:
          "Save your favorite videos and music from Bilibili to watch offline anytime, anywhere.",
        quality:
          "Choose from 360p to 4K quality. Pick the best quality for your device and internet speed.\nMaximum quality depends on your Bilibili membership level.",
        subtitle:
          "Download subtitles in up to 15 languages. Choose soft subtitles as separate files or hard-burn them into the video. AI-generated subtitles are also supported. Danmaku (bullet comments) can also be burned into the saved video.",
        cdn: "Automatically selects the fastest server for you, with automatic retry on network errors. No more waiting on slow downloads.",
        batch:
          "Download a whole series or collection at once — paste the link, pick the videos or parts you want, and add them in one go.",
        bangumi:
          "Download official Bilibili content including anime, dramas, and variety shows.",
        hires:
          "Dolby Atmos and Hi-Res Lossless audio quality support for the best listening experience.\nRequires Bilibili Premium membership.",
        localTools:
          "Trim — cut by start and end time\nConcat — merge multiple MP4 files into one\nAudio Extract — export to MP3/M4A\nGIF / WebM Generator — animated GIF or silent WebM clips\nRotate — 90/180/270° turns\nResolution Converter — downscale to a custom height\nLogo Watermark Removal — erase fixed-position logos",
        bilibili:
          "Browse your favorites and watch history, queue several videos at once, add or remove favorites in-app, open collection and series links in a batch screen, and auto-expand b23.tv short links. Export a video's subtitles as SRT files without downloading the video.",
        autoupdate:
          "Built-in updater with signed release verification and release notes.",
        adfree: "No ads, no tracking, completely free.",
      },
    },
    download: {
      title: "Download",
      button: "Download",
      windows: "Windows",
      linux: "Linux",
      comingSoon: "Coming Soon",
    },
    screenshots: {
      searchAlt:
        "Video search screen of Bilibili Downloader GUI showing keyword search results and the popular feed",
      downloadsAlt:
        "Downloads screen of Bilibili Downloader GUI with an active download and automatic audio/video merge",
      themesAlt:
        "Bilibili Downloader GUI search screen shown four times, each with a different theme preset",
    },
    screens: {
      title: "Inside the app",
      demoVideo: "App demo video",
    },
    faqSection: {
      viewAll: "View all FAQs",
    },
    arch: {
      frame: "Architecture diagram",
      back: "Back to the site",
      open: "Open in a new tab",
    },
    footer: {
      releases: "Releases",
      license: "MIT License",
    },
  },
  ja: {
    meta: {
      indexTitle:
        "bilibili動画ダウンローダー【無料・4K・字幕対応】Windows/Mac対応",
      indexDescription:
        "bilibili(ビリビリ)の動画・音声・字幕を無料で保存できるオープンソースのダウンローダー。アプリ内検索でそのまま動画を探して、4K高画質・最大15言語の字幕埋め込み・アニメ(番劇)の一括ダウンロードに対応。Windows・macOS対応で広告なし。",
      faqTitle: "よくある質問|bilibili動画ダウンローダー",
      faqDescription:
        "Bilibili Downloader GUIのよくある質問。ダウンロードできない時の対処、ログイン方法(Firefox Cookie/QRコード)、画質の上限、字幕(15言語)、MP3保存、安全性について回答します。",
    },
    nav: {
      guides: "ガイド",
      faq: "よくある質問",
      architecture: "アーキテクチャ",
      github: "GitHubリポジトリ",
      main: "メインナビゲーション",
      menu: "メニュー",
      language: "言語",
      darkMode: "ダークテーマ",
      skipToContent: "本文へ移動",
    },
    guides: {
      title: "bilibiliダウンロードの使い方とガイド",
      subtitle:
        "bilibili動画のダウンロード方法、ダウンローダーのおすすめ比較、字幕・一括ダウンロード・MP3保存の手順を解説します。",
      toc: "目次",
      related: "関連ガイド",
      breadcrumb: "パンくずリスト",
      tableScroll: "横スクロールできる表",
    },
    hero: {
      title: "Bilibili動画ダウンローダー",
      heading: "Bilibili動画|ダウンローダー",
      lead: "Bilibiliの動画を、|探してそのまま保存|。URLをコピーせず、オフラインで観られます。",
      description: "Bilibiliから動画を簡単にダウンロード",
      dlWindows: "Windows版をダウンロード",
      dlMacos: "macOS版を選ぶ",
      dlLinux: "Linux版をダウンロード",
      badge: "無料・オープンソース・広告なし",
      platformsNote: "Windows・macOS・Linux向けのデスクトップアプリです。",
      github: "GitHubでソースを見る",
      githubStars: "GitHubスター",
      mockNote: "この画像は見取り図です。実際の画面は下にあります。",
    },
    theme: {
      legend: "テーマを選択",
    },
    trust: {
      title: "ソースコードは全公開。誰でも中身を確かめられます。",
      items: {
        opensource: "オープンソース(MITライセンス)",
        adfree: "広告なし・トラッキングなし",
        autoupdate: "署名検証付きの自動更新",
        platforms: "Windows・macOS・Linux対応",
      },
    },
    stats: {
      about: "約",
      downloads: "インストーラーの累計ダウンロード",
      releases: "リリース回数",
      latestPrefix: "最新",
      subtitleLanguages: "字幕対応言語(最大)",
      asOfPrefix: "",
      asOfSuffix: "時点",
    },
    useCases: {
      title: "使い方の例",
      search: "探すのも保存も、アプリの中で",
      batch: "アニメもコレクションも、まとめて保存",
      av: "字幕ごと、音だけでも保存",
      readGuide: "ガイドを読む",
    },
    features: {
      title: "機能",
      moreTitle: "その他の機能",
      newBadge: "新機能",
      list: {
        search: "アプリ内動画検索",
        recommend: "あなたへのおすすめ",
        theme: "44種類のテーマプリセット",
        download: "動画・音声ダウンロード",
        quality: "複数の画質オプション",
        subtitle: "字幕ダウンロード",
        cdn: "高速・安定ダウンロード",
        batch: "一括ダウンロード",
        bangumi: "アニメ・ドラマ対応",
        hires: "ハイレゾ音声",
        localTools: "ローカルMP4ツール",
        bilibili: "Bilibili連携",
        autoupdate: "自動アップデート",
        adfree: "広告なし",
      },
      descriptions: {
        search:
          "URLをコピーせず、アプリの中でそのままbilibiliを検索。サジェスト付きキーワード検索、無限スクロールの人気フィード、ホバープレビューに対応しています。",
        recommend:
          "ログイン中は、bilibiliのレコメンドエンジンによる「あなたへのおすすめ」を大型カード12件で表示。おすすめの理由もバッジでわかります。",
        theme:
          "ライト/ダークに加えてtweakcnテーマを含む44種類のプリセットを搭載。ツールバーのパレットボタンから切り替えられ、文字サイズの調整やGoogle Fonts（67書体）からのUIフォント選択もできます。",
        download:
          "お気に入りの動画や音楽をBilibiliから保存して、いつでもどこでもオフラインで視聴できます。",
        quality:
          "360pから4Kまで選べる画質。端末やインターネット速度に合わせて最適な画質を選べます。\n利用可能な最高画質はBilibiliの会員ランクによって異なります。",
        subtitle:
          "最大15言語の字幕をダウンロード。字幕別ファイル(soft)または動画埋め込み(hard)を選択可能。AI生成字幕にも対応。保存する動画に弾幕を焼き付けることもできます。",
        cdn: "最も高速なサーバーを自動で選択。ネットワークエラー時は自動でリトライします。遅いダウンロードで待たされるストレスから解放されます。",
        batch:
          "シリーズやコレクションをまとめてダウンロード。リンクを貼るだけで、欲しい動画やパートを選んで一括追加できます。",
        bangumi:
          "Bilibiliの公式コンテンツ(アニメ、ドラマ、バラエティ番組など)をダウンロード。",
        hires:
          "Dolby Atmos、Hi-Res Lossless対応。最高品質の音声で楽しめます。\n利用にはBilibiliプレミアム会員が必要です。",
        localTools:
          "トリム — 好きな区間で切り抜き\n結合 — 複数のMP4を1つに統合\n音声抽出 — MP3/M4Aで書き出し\nGIF / WebM生成 — アニメーションGIFや無音WebMを作成\n回転 — 90/180/270度で回転\n解像度変換 — 指定した高さに縮小\nロゴ透かし削除 — 固定位置のロゴを消去",
        bilibili:
          "お気に入りや視聴履歴から複数選んでまとめてキューに追加。アプリからのお気に入り追加・削除にも対応。コレクション・シリーズのリンクは一括画面で開きます。b23.tv短縮URLも自動展開。動画をダウンロードせずに字幕をSRTファイルで書き出せます。",
        autoupdate: "署名検証付きのアップデーターとリリースノートを内蔵。",
        adfree: "広告なし、トラッキングなし、完全無料。",
      },
    },
    download: {
      title: "ダウンロード",
      button: "ダウンロード",
      windows: "Windows",
      linux: "Linux",
      comingSoon: "近日対応予定",
    },
    screenshots: {
      searchAlt:
        "Bilibili Downloader GUIの動画検索画面。キーワード検索結果と人気フィードの表示",
      downloadsAlt:
        "Bilibili Downloader GUIのダウンロード画面。ダウンロードの進行と音声・動画の自動結合の様子",
      themesAlt:
        "Bilibili Downloader GUIの検索画面を4種類のテーマプリセットで並べた画像",
    },
    screens: {
      title: "実際の画面",
      demoVideo: "アプリの操作デモ動画",
    },
    faqSection: {
      viewAll: "よくある質問をすべて見る",
    },
    arch: {
      frame: "アーキテクチャ図(英語)",
      back: "サイトに戻る",
      open: "新しいタブで開く",
    },
    footer: {
      releases: "リリース",
      license: "MITライセンス",
    },
  },
  zh: {
    meta: {
      indexTitle: "bilibili视频下载器【免费·4K·字幕】Windows/Mac版",
      indexDescription:
        "免费开源的bilibili视频下载器,支持Windows和macOS。在应用内直接搜索视频,最高4K画质、15种语言字幕嵌入、番剧批量下载,无广告、无需注册。",
      faqTitle: "常见问题|bilibili视频下载器",
      faqDescription:
        "Bilibili Downloader GUI常见问题:下载失败的处理、登录方式(Firefox Cookie/二维码)、画质上限、字幕(15语言)、MP3保存与安全性。",
    },
    nav: {
      guides: "指南",
      faq: "常见问题",
      architecture: "架构",
      github: "GitHub仓库",
      main: "主导航",
      menu: "菜单",
      language: "语言",
      darkMode: "深色主题",
      skipToContent: "跳到主要内容",
    },
    guides: {
      title: "bilibili下载使用指南",
      subtitle:
        "bilibili视频下载方法、下载器推荐比较、字幕、番剧批量下载与MP3提取的完整教程。",
      toc: "目录",
      related: "相关指南",
      breadcrumb: "面包屑导航",
      tableScroll: "表格（可横向滚动）",
    },
    hero: {
      title: "bilibili视频下载器",
      heading: "bilibili|视频下载器",
      lead: "bilibili视频，|搜到就能存|。无需复制链接，离线随时看。",
      description: "轻松下载Bilibili视频",
      dlWindows: "下载Windows版",
      dlMacos: "选择macOS版本",
      dlLinux: "下载Linux版",
      badge: "免费 · 开源 · 无广告",
      platformsNote: "支持Windows、macOS和Linux的桌面应用。",
      github: "在GitHub上查看源代码",
      githubStars: "GitHub星标数",
      mockNote: "此图为示意图，实际界面见下方。",
    },
    theme: {
      legend: "选择主题",
    },
    trust: {
      title: "源代码全部公开，任何人都可以查看其中的内容。",
      items: {
        opensource: "开源（MIT许可证）",
        adfree: "无广告、无追踪",
        autoupdate: "自动更新（带签名验证）",
        platforms: "支持Windows、macOS和Linux",
      },
    },
    stats: {
      about: "约",
      downloads: "安装包累计下载量",
      releases: "版本发布次数",
      latestPrefix: "最新版本",
      subtitleLanguages: "字幕语言（最多）",
      asOfPrefix: "数据截至",
      asOfSuffix: "",
    },
    useCases: {
      title: "使用场景",
      search: "搜索和保存，都在应用内完成",
      batch: "番剧和合集，一次全部保存",
      av: "带字幕保存，或只存音频",
      readGuide: "阅读指南",
    },
    features: {
      title: "功能",
      moreTitle: "更多功能",
      newBadge: "新功能",
      list: {
        search: "应用内视频搜索",
        recommend: "专属推荐",
        theme: "44种主题预设",
        download: "视频和音频下载",
        quality: "多种画质选项",
        subtitle: "字幕下载",
        cdn: "高速稳定下载",
        batch: "批量下载",
        bangumi: "番剧支持",
        hires: "高解析度音频",
        localTools: "本地 MP4 工具",
        bilibili: "Bilibili 集成",
        autoupdate: "自动更新",
        adfree: "无广告",
      },
      descriptions: {
        search:
          "无需复制链接,直接在应用内搜索bilibili。支持带联想的关键词搜索、无限滚动的热门内容流和悬停预览。",
        recommend:
          "登录后,「为你推荐」版块以12张大卡片呈现bilibili真实推荐引擎的结果,每张卡片都标注推荐理由。",
        theme:
          "明暗双主题，并内置含tweakcn主题在内的44种预设。点击工具栏的调色板按钮即可切换，字体大小可以调整，还能从Google Fonts（67种字体）中选择界面字体。",
        download: "从Bilibili保存您喜爱的视频和音乐，随时随地离线观看。",
        quality:
          "从360p到4K画质任您选择。根据您的设备和网络速度选择最佳画质。\n最高可用画质取决于您的Bilibili会员等级。",
        subtitle:
          "支持最多15种语言的字幕下载。可选择软字幕（独立文件）或硬字幕（嵌入视频）。也支持AI生成字幕。还可以将弹幕烧录进保存的视频。",
        cdn: "自动选择最快的下载服务器，网络错误时自动重试。告别漫长的等待。",
        batch:
          "系列或合集一次全部下载。粘贴链接，勾选想要的视频或分P，一次性加入下载队列。",
        bangumi: "下载Bilibili番剧，包括动漫、电视剧和综艺等官方内容。",
        hires:
          "支持 Dolby Atmos 和 Hi-Res Lossless，享受最高品质音频。\n需要Bilibili大会员。",
        localTools:
          "剪辑 — 按起止时间裁切\n合并 — 多个 MP4 合并为一个\n提取音频 — 导出为 MP3/M4A\nGIF / WebM 生成 — 生成动画 GIF 或无声 WebM\n旋转 — 90/180/270 度旋转\n分辨率转换 — 缩小到自定义高度\n去除logo水印 — 擦除固定位置的 logo",
        bilibili:
          "浏览收藏夹和观看历史，可多选后一次性加入下载队列；支持在应用内添加或移除收藏；粘贴合集或系列链接可打开批量界面；自动展开 b23.tv 短链接。无需下载视频即可将字幕导出为 SRT 文件。",
        autoupdate: "内置带签名验证的更新器和发布说明。",
        adfree: "无广告、无追踪、完全免费。",
      },
    },
    download: {
      title: "下载",
      button: "下载",
      windows: "Windows",
      linux: "Linux",
      comingSoon: "即将支持",
    },
    screenshots: {
      searchAlt:
        "Bilibili Downloader GUI的视频搜索界面,显示关键词搜索结果与热门内容流",
      downloadsAlt:
        "Bilibili Downloader GUI的下载界面,显示下载进度与音视频自动合并",
      themesAlt: "Bilibili Downloader GUI的搜索界面以4种主题预设并列展示",
    },
    screens: {
      title: "实际界面",
      demoVideo: "应用操作演示视频",
    },
    faqSection: {
      viewAll: "查看全部常见问题",
    },
    arch: {
      frame: "架构图（英文）",
      back: "返回首页",
      open: "在新标签页中打开",
    },
    footer: {
      releases: "版本发布",
      license: "MIT许可证",
    },
  },
  ko: {
    meta: {
      indexTitle: "bilibili 동영상 다운로더【무료·4K·자막】Windows/Mac",
      indexDescription:
        "무료 오픈소스 bilibili 동영상 다운로더. 앱 내 검색으로 바로 영상을 찾고 최대 4K 화질, 15개 언어 자막 삽입, 애니메이션 일괄 다운로드를 지원합니다. Windows·macOS, 광고 없음.",
      faqTitle: "자주 묻는 질문 | bilibili 동영상 다운로더",
      faqDescription:
        "Bilibili Downloader GUI 자주 묻는 질문. 다운로드 실패 대처, 로그인 방식(Firefox 쿠키/QR 코드), 화질 상한, 자막(15개 언어), MP3 저장, 안전성을 안내합니다.",
    },
    nav: {
      guides: "가이드",
      faq: "자주 묻는 질문",
      architecture: "아키텍처",
      github: "GitHub 저장소",
      main: "주 메뉴",
      menu: "메뉴",
      language: "언어",
      darkMode: "다크 테마",
      skipToContent: "본문으로 건너뛰기",
    },
    guides: {
      title: "bilibili 다운로드 가이드",
      subtitle:
        "bilibili 동영상 다운로드 방법, 다운로더 추천 비교, 자막·일괄 다운로드·MP3 저장 사용법을 안내합니다.",
      toc: "목차",
      related: "관련 가이드",
      breadcrumb: "브레드크럼",
      tableScroll: "표(가로 스크롤 가능)",
    },
    hero: {
      title: "Bilibili 동영상 다운로더",
      heading: "Bilibili 동영상 다운로더",
      lead: "Bilibili 동영상을 |찾아서 바로 저장|. URL을 복사하지 않고도 오프라인으로 시청하세요.",
      description: "Bilibili에서 비디오를 쉽게 다운로드",
      dlWindows: "Windows용 다운로드",
      dlMacos: "macOS 버전 선택",
      dlLinux: "Linux용 다운로드",
      badge: "무료 · 오픈소스 · 광고 없음",
      platformsNote: "Windows, macOS, Linux용 데스크톱 앱입니다.",
      github: "GitHub에서 소스 보기",
      githubStars: "GitHub 스타",
      mockNote: "이 이미지는 예시입니다. 실제 화면은 아래에 있습니다.",
    },
    theme: {
      legend: "테마 선택",
    },
    trust: {
      title:
        "소스 코드는 모두 공개되어 있습니다. 누구나 내용을 확인할 수 있습니다.",
      items: {
        opensource: "오픈소스(MIT 라이선스)",
        adfree: "광고 없음, 추적 없음",
        autoupdate: "자동 업데이트(서명 검증 포함)",
        platforms: "Windows, macOS, Linux에서 사용 가능",
      },
    },
    stats: {
      about: "약 ",
      downloads: "설치 파일 누적 다운로드",
      releases: "릴리스 횟수",
      latestPrefix: "최신 ",
      subtitleLanguages: "자막 지원 언어(최대)",
      asOfPrefix: "",
      asOfSuffix: " 기준",
    },
    useCases: {
      title: "활용 예시",
      search: "검색도 저장도 앱 안에서",
      batch: "시리즈와 모음을 한 번에 저장",
      av: "자막과 함께 또는 오디오만 저장",
      readGuide: "가이드 보기",
    },
    features: {
      title: "기능",
      moreTitle: "기타 기능",
      newBadge: "신규",
      list: {
        search: "앱 내 동영상 검색",
        recommend: "맞춤 추천",
        theme: "44가지 테마 프리셋",
        download: "비디오 및 오디오 다운로드",
        quality: "다양한 화질 옵션",
        subtitle: "자막 다운로드",
        cdn: "빠르고 안정적인 다운로드",
        batch: "일괄 다운로드",
        bangumi: "애니메이션・드라마 지원",
        hires: "하이레즈 오디오",
        localTools: "로컬 MP4 도구",
        bilibili: "Bilibili 연동",
        autoupdate: "자동 업데이트",
        adfree: "광고 없음",
      },
      descriptions: {
        search:
          "URL을 복사하지 않고 앱 안에서 바로 bilibili를 검색하세요. 자동완성 키워드 검색, 무한 스크롤 인기 피드, 마우스 오버 미리보기를 지원합니다.",
        recommend:
          "로그인하면 '당신을 위한 추천' 코너가 bilibili 추천 엔진의 결과를 12개의 큰 카드로 보여줍니다. 추천 이유 배지도 함께 표시됩니다.",
        theme:
          "라이트/다크 테마와 tweakcn 테마를 포함한 44가지 프리셋을 제공합니다. 툴바의 팔레트 버튼에서 전환할 수 있고, 글자 크기 조절과 Google Fonts(67서체)에서의 UI 글꼴 선택도 가능합니다.",
        download:
          "Bilibili에서 좋아하는 비디오와 음악을 저장하여 언제 어디서나 오프라인으로 시청하세요.",
        quality:
          "360p부터 4K까지 선택 가능. 기기와 인터넷 속도에 맞는 최적의 화질을 선택하세요.\n이용 가능한 최고 화질은 Bilibili 회원 등급에 따라 다릅니다.",
        subtitle:
          "최대 15개 언어 자막을 다운로드하세요. 소프트 자막(별도 파일) 또는 하드 자막(비디오 내장) 선택 가능. AI 생성 자막도 지원합니다. 저장되는 영상에 탄막을 새기는 것도 지원합니다.",
        cdn: "가장 빠른 서버를 자동으로 선택하며, 네트워크 오류 시 자동으로 재시도합니다. 느린 다운로드로 기다릴 필요가 없습니다.",
        batch:
          "시리즈나 모음을 한 번에 다운로드. 링크를 붙여넣고 원하는 영상이나 파트만 골라 일괄 추가하세요.",
        bangumi:
          "Bilibili 공식 콘텐츠(애니메이션, 드라마, 예능 프로그램 등)를 다운로드하세요.",
        hires:
          "Dolby Atmos, Hi-Res Lossless 지원으로 최고 품질의 음향을 경험하세요.\nBilibili 프리미엄 회원이 필요합니다.",
        localTools:
          "자르기 — 시작·종료 시간으로 자르기\n병합 — 여러 MP4를 하나로 통합\n오디오 추출 — MP3/M4A로 내보내기\nGIF / WebM 생성 — 애니메이션 GIF나 무음 WebM 생성\n회전 — 90/180/270도 회전\n해상도 변환 — 사용자 지정 높이로 축소\n로고 워터마크 제거 — 고정 위치 로고 지우기",
        bilibili:
          "즐겨찾기와 시청 기록에서 여러 개를 골라 한 번에 대기열에 추가할 수 있고, 앱 내에서 즐겨찾기를 추가하거나 해제할 수도 있습니다. 모음·시리즈 링크는 일괄 화면으로 열립니다. b23.tv 단축 URL도 자동으로 확장합니다. 동영상을 다운로드하지 않고 자막을 SRT 파일로 내보낼 수도 있습니다.",
        autoupdate: "서명 검증 업데이터와 릴리스 노트를 내장했습니다.",
        adfree: "광고 없음, 추적 없음, 완전 무료.",
      },
    },
    download: {
      title: "다운로드",
      button: "다운로드",
      windows: "Windows",
      linux: "Linux",
      comingSoon: "곧 지원 예정",
    },
    screenshots: {
      searchAlt:
        "Bilibili Downloader GUI 동영상 검색 화면. 키워드 검색 결과와 인기 피드 표시",
      downloadsAlt:
        "Bilibili Downloader GUI 다운로드 화면. 진행 중인 다운로드와 오디오·비디오 자동 병합",
      themesAlt:
        "Bilibili Downloader GUI 검색 화면을 서로 다른 4가지 테마 프리셋으로 나타낸 이미지",
    },
    screens: {
      title: "실제 화면",
      demoVideo: "앱 데모 동영상",
    },
    faqSection: {
      viewAll: "전체 FAQ 보기",
    },
    arch: {
      frame: "아키텍처 다이어그램(영어)",
      back: "사이트로 돌아가기",
      open: "새 탭에서 열기",
    },
    footer: {
      releases: "릴리스",
      license: "MIT 라이선스",
    },
  },
  es: {
    meta: {
      indexTitle:
        "Descargador de vídeos de Bilibili: gratis, 4K y subtítulos | Windows y macOS",
      indexDescription:
        "Descargador de Bilibili gratuito y de código abierto para Windows y macOS. Busca vídeos dentro de la app, descarga hasta 4K, incrusta subtítulos en 15 idiomas y descarga anime por lotes. Sin anuncios.",
      faqTitle: "Preguntas frecuentes | Descargador de vídeos de Bilibili",
      faqDescription:
        "Preguntas frecuentes sobre Bilibili Downloader GUI: qué hacer si falla una descarga, métodos de inicio de sesión (cookie de Firefox / código QR), límites de calidad, subtítulos en 15 idiomas, guardado en MP3 y seguridad.",
    },
    nav: {
      guides: "Guías",
      faq: "Preguntas frecuentes",
      architecture: "Arquitectura",
      github: "Repositorio de GitHub",
      main: "Navegación principal",
      menu: "Menú",
      language: "Idioma",
      darkMode: "Tema oscuro",
      skipToContent: "Saltar al contenido",
    },
    guides: {
      title: "Guías para descargar de Bilibili",
      subtitle:
        "Guías paso a paso: cómo descargar vídeos de Bilibili, comparativa de descargadores, subtítulos, anime por lotes y extracción a MP3.",
      toc: "Índice",
      related: "Guías relacionadas",
      breadcrumb: "Ruta de navegación",
      tableScroll: "Tabla (desplazamiento horizontal)",
    },
    hero: {
      title: "Descargador de vídeos de Bilibili",
      heading: "Descargador de vídeos de Bilibili",
      lead: "Busca en Bilibili y |guarda el vídeo|. Sin copiar URLs. Velo sin conexión.",
      description: "Descarga videos de Bilibili fácilmente",
      dlWindows: "Descargar para Windows",
      dlMacos: "Elegir la versión de macOS",
      dlLinux: "Descargar para Linux",
      badge: "Gratis · Código abierto · Sin anuncios",
      platformsNote: "App de escritorio para Windows, macOS y Linux.",
      github: "Ver el código en GitHub",
      githubStars: "Estrellas de GitHub",
      mockNote:
        "La imagen es una ilustración. Las pantallas reales están más abajo.",
    },
    theme: {
      legend: "Elige tu tema",
    },
    trust: {
      title:
        "El código fuente es público. Cualquiera puede comprobar qué contiene.",
      items: {
        opensource: "Código abierto (licencia MIT)",
        adfree: "Sin anuncios ni rastreo",
        autoupdate: "Actualizaciones automáticas firmadas",
        platforms: "Windows, macOS y Linux",
      },
    },
    stats: {
      about: "Aprox. ",
      downloads: "Descargas del instalador",
      releases: "Lanzamientos",
      latestPrefix: "Última versión: ",
      subtitleLanguages: "Idiomas de subtítulos (máximo)",
      asOfPrefix: "Datos a fecha de ",
      asOfSuffix: "",
    },
    useCases: {
      title: "Qué puedes hacer",
      search: "Buscar y guardar sin salir de la app",
      batch: "Guarda series y colecciones de una vez",
      av: "Guarda con subtítulos o solo el audio",
      readGuide: "Leer la guía",
    },
    features: {
      title: "Características",
      moreTitle: "Más funciones",
      newBadge: "Nuevo",
      list: {
        search: "Búsqueda de vídeos en la app",
        recommend: "Recomendaciones personalizadas",
        theme: "44 presets de tema",
        download: "Descarga de video y audio",
        quality: "Múltiples opciones de calidad",
        subtitle: "Descarga de subtítulos",
        cdn: "Descargas rápidas y estables",
        batch: "Descarga por lotes",
        bangumi: "Soporte de anime y dramas",
        hires: "Audio de alta resolución",
        localTools: "Herramientas locales de MP4",
        bilibili: "Integración con Bilibili",
        autoupdate: "Actualización automática",
        adfree: "Sin publicidad",
      },
      descriptions: {
        search:
          "Busca en Bilibili directamente en la app: búsqueda por palabra clave con sugerencias, feed popular con desplazamiento infinito y vistas previas al pasar el cursor. Sin copiar URLs.",
        recommend:
          "Con sesión iniciada, un estante «Para ti» muestra el motor de recomendaciones real de Bilibili en 12 tarjetas grandes, cada una con la razón de la recomendación.",
        theme:
          "Temas claro y oscuro con 44 presets, incluidos temas de tweakcn. Cambia de preset desde el botón de paleta de la barra de herramientas, ajusta el tamaño de la fuente y elige la fuente de la interfaz entre 67 Google Fonts.",
        download:
          "Guarda tus videos y música favoritos de Bilibili para verlos sin conexión en cualquier momento y lugar.",
        quality:
          "Elige entre calidad de 360p a 4K. Selecciona la mejor calidad para tu dispositivo y velocidad de internet.\nLa calidad máxima disponible depende de tu nivel de membresía en Bilibili.",
        subtitle:
          "Descarga subtítulos en hasta 15 idiomas. Elige entre subtítulos suaves (archivos separados) o duros (incrustados en el video). También se admiten subtítulos generados por IA. El danmaku (comentarios flotantes) también puede incrustarse en el video guardado.",
        cdn: "Selecciona automáticamente el servidor más rápido para ti, con reintento automático ante errores de red. Olvídate de las descargas lentas.",
        batch:
          "Descarga una serie o colección entera de una vez: pega el enlace, elige los vídeos o las partes que quieras y añádelos todos juntos.",
        bangumi:
          "Descarga contenido oficial de Bilibili, incluyendo anime, dramas y programas de variedades.",
        hires:
          "Compatibilidad con Dolby Atmos y Hi-Res Lossless para la mejor experiencia de audio.\nRequiere membresía Premium de Bilibili.",
        localTools:
          "Recortar — corta por tiempo de inicio y fin\nCombinar — une varios MP4 en uno\nExtracción de audio — exporta a MP3/M4A\nGenerador de GIF / WebM — GIF animado o WebM silencioso\nRotar — giros de 90/180/270°\nConversor de resolución — reduce a una altura personalizada\nEliminación de logotipos — borra logotipos de posición fija",
        bilibili:
          "Explora tus favoritos y tu historial de visualización, añade varios vídeos a la cola de una vez y añade o quita favoritos desde la propia app; abre enlaces de colecciones y series en una pantalla por lotes, y expande automáticamente los enlaces cortos de b23.tv. Exporta los subtítulos de un vídeo como archivos SRT sin descargarlo.",
        autoupdate:
          "Actualizador integrado con verificación de versiones firmadas y notas de versión.",
        adfree: "Sin anuncios, sin rastreo, completamente gratis.",
      },
    },
    download: {
      title: "Descargar",
      button: "Descargar",
      windows: "Windows",
      linux: "Linux",
      comingSoon: "Próximamente",
    },
    screenshots: {
      searchAlt:
        "Pantalla de búsqueda de vídeos de Bilibili Downloader GUI con resultados de palabras clave y el feed popular",
      downloadsAlt:
        "Pantalla de descargas de Bilibili Downloader GUI con una descarga activa y fusión automática de audio/vídeo",
      themesAlt:
        "Pantalla de búsqueda de Bilibili Downloader GUI repetida cuatro veces, cada una con un preset de tema distinto",
    },
    screens: {
      title: "Así es la app",
      demoVideo: "Vídeo de demostración de la app",
    },
    faqSection: {
      viewAll: "Ver todas las preguntas frecuentes",
    },
    arch: {
      frame: "Diagrama de arquitectura (en inglés)",
      back: "Volver al sitio",
      open: "Abrir en una pestaña nueva",
    },
    footer: {
      releases: "Lanzamientos",
      license: "Licencia MIT",
    },
  },
  fr: {
    meta: {
      indexTitle:
        "Téléchargeur de vidéos Bilibili : gratuit, 4K et sous-titres | Windows et macOS",
      indexDescription:
        "Téléchargeur Bilibili gratuit et open source pour Windows et macOS. Cherchez vos vidéos dans l'app, téléchargez jusqu'en 4K, incorporez des sous-titres en 15 langues et téléchargez les animes par lot. Sans pub.",
      faqTitle: "FAQ | Téléchargeur de vidéos Bilibili",
      faqDescription:
        "Questions fréquentes sur Bilibili Downloader GUI : que faire en cas d'échec, méthodes de connexion (cookie Firefox / code QR), limites de qualité, sous-titres en 15 langues, enregistrement MP3 et sécurité.",
    },
    nav: {
      guides: "Guides",
      faq: "FAQ",
      architecture: "Architecture",
      github: "Dépôt GitHub",
      main: "Navigation principale",
      menu: "Menu",
      language: "Langue",
      darkMode: "Thème sombre",
      skipToContent: "Aller au contenu",
    },
    guides: {
      title: "Guides de téléchargement Bilibili",
      subtitle:
        "Guides pas à pas : télécharger des vidéos Bilibili, comparatif des téléchargeurs, sous-titres, anime par lot et extraction MP3.",
      toc: "Sommaire",
      related: "Guides associés",
      breadcrumb: "Fil d'Ariane",
      tableScroll: "Tableau (défilement horizontal)",
    },
    hero: {
      title: "Téléchargeur de vidéos Bilibili",
      heading: "Téléchargeur de vidéos Bilibili",
      lead: "Cherchez sur Bilibili, |enregistrez la vidéo|. Sans copier d'URL. Regardez-la hors ligne.",
      description: "Téléchargez des vidéos de Bilibili facilement",
      dlWindows: "Télécharger pour Windows",
      dlMacos: "Choisir la version macOS",
      dlLinux: "Télécharger pour Linux",
      badge: "Gratuit · Open source · Sans publicité",
      platformsNote: "Application de bureau pour Windows, macOS et Linux",
      github: "Voir le code sur GitHub",
      githubStars: "Étoiles GitHub",
      mockNote: "Image d'illustration. Les vrais écrans sont plus bas.",
    },
    theme: {
      legend: "Choisissez votre thème",
    },
    trust: {
      title:
        "Le code source est public. N'importe qui peut vérifier son contenu",
      items: {
        opensource: "Open source (licence MIT)",
        adfree: "Sans publicité ni suivi",
        autoupdate: "Mises à jour automatiques signées",
        platforms: "Windows, macOS et Linux",
      },
    },
    stats: {
      about: "Environ ",
      downloads: "Téléchargements de l'installateur",
      releases: "Versions publiées",
      latestPrefix: "Dernière\u00A0: ",
      subtitleLanguages: "Langues de sous-titres (maximum)",
      asOfPrefix: "Données au\u00A0",
      asOfSuffix: "",
    },
    useCases: {
      title: "Ce que vous pouvez faire",
      search: "Chercher et enregistrer dans l'application",
      batch: "Enregistrer une série entière en une fois",
      av: "Avec sous-titres ou audio seul",
      readGuide: "Lire le guide",
    },
    features: {
      title: "Fonctionnalités",
      moreTitle: "Autres fonctionnalités",
      newBadge: "Nouveau",
      list: {
        search: "Recherche vidéo dans l'app",
        recommend: "Recommandations personnalisées",
        theme: "44 préréglages de thème",
        download: "Téléchargement vidéo et audio",
        quality: "Plusieurs options de qualité",
        subtitle: "Téléchargement de sous-titres",
        cdn: "Téléchargements rapides et stables",
        batch: "Téléchargement par lots",
        bangumi: "Support anime et dramas",
        hires: "Audio haute résolution",
        localTools: "Outils MP4 locaux",
        bilibili: "Intégration Bilibili",
        autoupdate: "Mise à jour automatique",
        adfree: "Sans publicité",
      },
      descriptions: {
        search:
          "Cherchez sur Bilibili directement dans l'app : recherche par mot-clé avec suggestions, fil populaire en défilement infini et aperçus au survol. Sans copier d'URL.",
        recommend:
          "Connecté, une étagère « Pour vous » affiche le vrai moteur de recommandations de Bilibili en 12 grandes cartes, chacune avec la raison de la recommandation.",
        theme:
          "Thèmes clair et sombre avec 44 préréglages, dont les thèmes tweakcn. Changez de préréglage depuis le bouton palette de la barre d'outils, ajustez la taille du texte et choisissez la police de l'interface parmi 67 Google Fonts.",
        download:
          "Enregistrez vos vidéos et musiques préférées de Bilibili pour les regarder hors ligne quand vous voulez.",
        quality:
          "Choisissez parmi des qualités de 360p à 4K. Sélectionnez la meilleure qualité pour votre appareil et votre connexion.\nLa qualité maximale disponible dépend de votre niveau d'abonnement Bilibili.",
        subtitle:
          "Téléchargez des sous-titres dans jusqu'à 15 langues. Choisissez entre sous-titres soft (fichiers séparés) ou hard (incrustés dans la vidéo). Les sous-titres générés par IA sont également pris en charge. Le danmaku (commentaires flottants) peut également être incrusté dans la vidéo enregistrée.",
        cdn: "Sélectionne automatiquement le serveur le plus rapide pour vous, avec réessai automatique en cas d'erreurs réseau. Finis les téléchargements lents.",
        batch:
          "Téléchargez une série ou une collection entière en une fois : collez le lien, choisissez les vidéos ou les parties voulues et ajoutez-les toutes ensemble.",
        bangumi:
          "Téléchargez du contenu officiel Bilibili, y compris anime, dramas et émissions de variétés.",
        hires:
          "Prise en charge Dolby Atmos et Hi-Res Lossless pour une expérience audio optimale.\nNécessite un abonnement Premium Bilibili.",
        localTools:
          "Découpage — coupez par heure de début et de fin\nFusion — regroupe plusieurs MP4 en un seul\nExtraction audio — exportation en MP3/M4A\nGénérateur GIF / WebM — GIF animé ou WebM silencieux\nRotation — pivots de 90/180/270°\nConvertisseur de résolution — réduit à une hauteur personnalisée\nSuppression de logo — efface les logos à position fixe",
        bilibili:
          "Parcourez vos favoris et votre historique de visionnage, ajoutez plusieurs vidéos à la file en une fois et ajoutez ou retirez des favoris depuis l'application ; ouvrez les liens de collections et de séries dans un écran par lot, et développez automatiquement les liens courts b23.tv. Exportez les sous-titres d'une vidéo en fichiers SRT sans télécharger la vidéo.",
        autoupdate:
          "Metteur à jour intégré avec vérification des versions signées et notes de version.",
        adfree: "Sans publicité, sans suivi, totalement gratuit.",
      },
    },
    download: {
      title: "Télécharger",
      button: "Télécharger",
      windows: "Windows",
      linux: "Linux",
      comingSoon: "Bientôt disponible",
    },
    screenshots: {
      searchAlt:
        "Écran de recherche vidéo de Bilibili Downloader GUI avec les résultats de mots-clés et le fil populaire",
      downloadsAlt:
        "Écran de téléchargements de Bilibili Downloader GUI avec un téléchargement actif et la fusion automatique audio/vidéo",
      themesAlt:
        "Écran de recherche de Bilibili Downloader GUI répété quatre fois, chacun avec un préréglage de thème différent",
    },
    screens: {
      title: "L'application en images",
      demoVideo: "Vidéo de démonstration de l'application",
    },
    faqSection: {
      viewAll: "Voir toute la FAQ",
    },
    arch: {
      frame: "Diagramme d'architecture (en anglais)",
      back: "Retour au site",
      open: "Ouvrir dans un nouvel onglet",
    },
    footer: {
      releases: "Versions",
      license: "Licence MIT",
    },
  },
};
