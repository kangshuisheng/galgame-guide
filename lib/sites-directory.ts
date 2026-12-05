export type SiteGroupId = "own" | "wiki" | "download" | "tools";

export interface DirectorySite {
  slug: string;
  name: string;
  url: string;
  domain: string;
  group: SiteGroupId;
  internal?: boolean;
  own?: boolean;
  desc: string;
  tags: string[];
}

export interface SiteGroupMeta {
  id: SiteGroupId;
  title: string;
  intro: string;
}

export const SITE_GROUPS: SiteGroupMeta[] = [
  {
    id: "own",
    title: "本站与生态",
    intro: "本站维护的资料库、合集榜、导航和地址发布页，先从这里开始。",
  },
  {
    id: "wiki",
    title: "资料与百科",
    intro: "先查作品资料、原名、制作组和评分，再决定要不要继续找资源。",
  },
  {
    id: "download",
    title: "资源与下载",
    intro: "按作品名找资源入口。下载前先核对版本、语言、平台和文件信息。",
  },
  {
    id: "tools",
    title: "平台与工具",
    intro: "正版平台与站点索引，适合从更大的范围里找作品。",
  },
];

export const DIRECTORY_SITES: DirectorySite[] = [
  {
    slug: "archive",
    name: "旮旯喵评 · 作品资料库",
    url: "/archive",
    domain: "galgame.krzvv.com/archive",
    group: "own",
    internal: true,
    own: true,
    desc: "收录 3800+ Galgame 与视觉小说资料，支持按作品名、类型、平台与热度筛选。",
    tags: ["作品资料", "站内检索", "本站"],
  },
  {
    slug: "collections",
    name: "Galgame 合集榜",
    url: "/collections",
    domain: "galgame.krzvv.com/collections",
    group: "own",
    internal: true,
    own: true,
    desc: "按题材、汉化与运行平台整理的 14 张精选榜单，不知道先玩哪部时从这里翻。",
    tags: ["合集", "榜单", "本站"],
  },
  {
    slug: "review",
    name: "旮旯喵评 · 评测栏目",
    url: "/review",
    domain: "galgame.krzvv.com/review",
    group: "own",
    internal: true,
    own: true,
    desc: "按剧情、角色、音乐、美术、系统五个维度打分，不编攻略，只给客观结论。",
    tags: ["评测", "评分", "本站"],
  },
  {
    slug: "nav",
    name: "KRZNAV 网站导航",
    url: "https://nav.krznav.com/",
    domain: "nav.krznav.com",
    group: "own",
    own: true,
    desc: "KRZ 生态的网站索引，按二次元、AI 与 Web3 分类整理站点，适合继续找工具站和资料站。",
    tags: ["导航", "网站索引", "生态"],
  },
  {
    slug: "krzacg-home",
    name: "KrzACG 地址发布页",
    url: "https://krzacg.net/",
    domain: "krzacg.net",
    group: "own",
    own: true,
    desc: "KrzACG 的官方地址发布页与实时状态中心，打不开时在这里查看最新地址与备用线路。",
    tags: ["地址发布页", "状态监控", "生态"],
  },
  {
    slug: "cngal",
    name: "CnGal 中文 GalGame 资料站",
    url: "https://www.cngal.org/",
    domain: "www.cngal.org",
    group: "wiki",
    desc: "非营利的中文 Galgame / AVG 资料站，收录国产作品、制作组、攻略与玩家评测，适合按作品名或制作组查资料。",
    tags: ["作品资料", "国产 Galgame", "攻略"],
  },
  {
    slug: "galgamewiki",
    name: "Galgame Wiki",
    url: "https://www.galgamewiki.com/",
    domain: "www.galgamewiki.com",
    group: "wiki",
    desc: "开源的中文 Galgame 资料站，覆盖作品、厂商、角色、标签与版本信息，适合先查一部作品的来龙去脉。",
    tags: ["资料库", "作品百科", "标签"],
  },
  {
    slug: "bangumi",
    name: "Bangumi 番组计划",
    url: "https://bgm.tv/",
    domain: "bgm.tv",
    group: "wiki",
    desc: "中文 ACG 收藏与评分社区，Galgame 作品也有条目、评分和玩家评论，适合对比不同作品的评价。",
    tags: ["评分", "评论", "收藏"],
  },
  {
    slug: "vndb",
    name: "VNDB",
    url: "https://vndb.org/",
    domain: "vndb.org",
    group: "wiki",
    desc: "视觉小说数据库，收录作品、角色、制作人员和发行版本，适合查日文原名、平台与版本关系。",
    tags: ["视觉小说", "数据库", "版本"],
  },
  {
    slug: "nekogal",
    name: "NekoGAL",
    url: "https://www.nekogal.com/",
    domain: "www.nekogal.com",
    group: "download",
    desc: "Galgame 资源分享站，页面按作品组织，提供下载入口和作品信息，适合按作品名检索。",
    tags: ["资源站", "作品下载", "中文"],
  },
  {
    slug: "steamgalgame",
    name: "SteamGalgame",
    url: "https://steamgalgame.com/",
    domain: "steamgalgame.com",
    group: "download",
    desc: "聚合 Steam 上的中文 Galgame 信息，方便查看官方中文、价格和发行情况，适合优先考虑正版渠道的玩家。",
    tags: ["Steam", "正版", "官方中文"],
  },
  {
    slug: "steam",
    name: "Steam 视觉小说专区",
    url: "https://store.steampowered.com/",
    domain: "store.steampowered.com",
    group: "tools",
    desc: "PC 游戏平台，可按视觉小说标签浏览作品、查看官方中文与用户评价；适合先确认一款作品是否有正版渠道。",
    tags: ["正版平台", "PC", "视觉小说"],
  },
  {
    slug: "itch",
    name: "itch.io 视觉小说专区",
    url: "https://itch.io/games/tag-visual-novel",
    domain: "itch.io",
    group: "tools",
    desc: "独立游戏平台，视觉小说标签下有不少免费和付费的短篇作品，适合找实验性、独立向的 Galgame。",
    tags: ["独立游戏", "免费", "视觉小说"],
  },
];

export const SITES_FAQS: Array<[string, string]> = [
  [
    "Galgame 游戏网站有哪些类型？",
    "常见的有资料百科、资源下载、攻略评测和工具站。先确定你要找的是作品信息还是下载入口，再选对应分类会更快。",
  ],
  [
    "资料站和资源站有什么区别？",
    "资料站主要收录作品名、制作组、角色、评分和版本信息；资源站提供游戏文件或下载入口。查资料优先去资料站，找文件再去资源站。",
  ],
  [
    "收录的网站会更新吗？",
    "会按可用性和内容质量定期检查；入口失效或页面长期打不开的站点会被替换。",
  ],
];

export const DOWNLOAD_FAQS: Array<[string, string]> = [
  [
    "Galgame 下载前要先确认什么？",
    "先确认作品名、版本、语言和运行平台，再看文件大小与更新日期。版本对不上，汉化补丁和存档都可能不能用。",
  ],
  [
    "正版平台和资源站怎么选？",
    "想支持作者、需要稳定更新，优先看 Steam 等正版平台；已经确定作品名、只需要找入口，再看资源站。两边都存在时，先比较版本和语言。",
  ],
  [
    "下载后打不开怎么办？",
    "先检查压缩包是否完整、是否需要转区或兼容设置，再去作品资料站查对应作品的运行说明。不要在不清楚来源的页面输入账号或支付信息。",
  ],
];

export const GUIDE_FAQS: Array<[string, string]> = [
  [
    "Galgame 是什么？",
    "Galgame 是以美少女角色和恋爱故事为核心的日本游戏类型，常见形式是视觉小说：以阅读剧情、选择分支为主，操作要求较低。",
  ],
  [
    "第一次玩 Galgame 怎么选？",
    "先从篇幅短、评价稳定、题材感兴趣的作品开始。喜欢推理就找悬疑，喜欢日常就找校园或恋爱；把第一部门槛放低，比追排行榜更容易玩下去。",
  ],
  [
    "Galgame 一定要在电脑上玩吗？",
    "不一定。PC 是最常见的平台，部分作品也有手机版或主机版；购买或下载前先看页面标注的平台和系统要求。",
  ],
  [
    "去哪里查作品资料？",
    "可以先在本站资料库按名称和标签搜索，也可以参考网站导航里的「资料与百科」分类查询厂商、版本和评分。",
  ],
];
