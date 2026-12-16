const params = new URLSearchParams(window.location.search);
const code = (params.get("code") || "").trim();
const nameHint = (params.get("name") || "").trim();
const industry = (params.get("industry") || "").trim();
const fromPage = (params.get("from") || "").trim();
const fromCat = (params.get("cat") || "").trim();

const DEFAULT_DAYS = 3;
const CNINFO_DEFAULT_DAYS = 365;
const EXCHANGE_DEFAULT_DAYS = 365;
const PRESS_DEFAULT_DAYS = 30;
const PLATFORM_DEFAULT_DAYS = 30;
const NEWS_GROUP_OFFICIAL = "official";
const NEWS_GROUP_REPORTS = "reports";
const NEWS_GROUP_FINANCIALS = "financials";
const NEWS_GROUP_OTHER = "other";
const NEWS_GROUP_LABELS = {
  official: "官方",
  other: "其他",
  reports: "报告",
  financials: "财报",
};
const NEWS_REPORTS_ALIASES = new Set([
  "reports",
  "report",
  "periodic",
  "periodic-report",
  "dingqi",
  "定期",
  "定期报告",
]);
const NEWS_FINANCIALS_ALIASES = new Set([
  "financials",
  "financial",
  "financial-report",
  "caibao",
  "财报",
]);
const EMOTION_DEFAULT_DAYS = 3;
const EMOTION_SOURCE = "eastmoney";
const THS_EMOTION_SOURCE = "tonghuashun";
const XQ_EMOTION_SOURCE = "xueqiu";
const EMOTION_SOURCE_LABELS = {
  eastmoney: "东方财富",
  tonghuashun: "同花顺",
  xueqiu: "雪球",
};
const CNINFO_TAB_LABELS = {
  fulltext: "公告",
  relation: "调研",
  supervise: "督导",
};
const EXCHANGE_TAB_LABELS = {
  bulletin: "公告",
  inquiries: "问询",
};
const EXCHANGE_MARKET_TITLES = {
  sse: "上交所公告",
  szse: "深交所公告",
  bse: "北交所公告",
};

let metricsStock = {};
const BIG_DEAL_MIN_KEY = "orbit-big-deal-min-amount";
const BIG_DEAL_MAX_KEY = "orbit-big-deal-max-amount";
const FUNDAMENTALS_FOLD_KEY = "orbit-fundamentals-folded";
const BIG_DEAL_DEFAULT_YUAN = 1_000_000;
let bigDealRangeReloadTimer = 0;
const bigDealState = {
  loading: false,
  rawItems: [],
  items: [],
  note: "",
  error: "",
  cached: false,
  sessionDay: "",
  minAmount: BIG_DEAL_DEFAULT_YUAN,
  maxAmount: null,
  rangeHydrated: false,
  total: 0,
};

const BIG_DEAL_BAR_TYPES = {
  active_buy: { label: "主动买", color: "#ff5d6c" },
  active_sell: { label: "主动卖", color: "#3dd68c" },
  passive_buy: { label: "被动买", color: "rgba(255, 93, 108, 0.52)" },
  passive_sell: { label: "被动卖", color: "rgba(61, 214, 140, 0.52)" },
};

const BIG_DEAL_COLUMNS = ["active_buy", "passive_buy", "active_sell", "passive_sell"];

const bigDealChartState = {
  loading: false,
  rawItems: [],
  items: [],
  barSlots: [],
  yMax: 1,
  note: "",
  error: "",
  cached: false,
  sessionDay: "",
};

const PRESS_OUTLETS = [
  {
    id: "cs",
    name: "中证网",
    paper: "中国证券报",
    filters: [
      { key: "field", label: "范围", options: [["all", "全部"], ["title", "标题"], ["content", "正文"]] },
      { key: "sort", label: "排序", options: [["time", "时间"], ["relevance", "相关度"]] },
    ],
  },
  {
    id: "cnstock",
    name: "中国证券网",
    paper: "上海证券报",
    filters: [
      {
        key: "type",
        label: "类型",
        options: [
          ["news", "新闻"],
          ["all", "全部"],
          ["video", "视频"],
          ["topic", "专题"],
          ["activity", "活动"],
          ["roadshow", "路演"],
          ["stock", "股票"],
        ],
      },
    ],
  },
  {
    id: "stcn",
    name: "证券时报网",
    paper: "证券时报",
    filters: [
      {
        key: "type",
        label: "类型",
        options: [
          ["news", "资讯"],
          ["all", "全部"],
          ["report", "公告"],
          ["activity", "直播"],
          ["video", "视频"],
          ["topic", "专题"],
          ["stock", "股票"],
        ],
      },
      { key: "sort", label: "排序", options: [["time", "时间"], ["relevance", "相关度"]] },
    ],
  },
  {
    id: "zqrb",
    name: "证券日报网",
    paper: "证券日报",
    filters: [
      { key: "src", label: "来源", options: [["news", "新闻"], ["all", "全部"], ["epaper", "电子报"]] },
      { key: "field", label: "范围", options: [["title", "标题"], ["all", "全文"], ["author", "作者"]] },
      { key: "sort", label: "排序", options: [["time", "时间"], ["relevance", "相关度"]] },
    ],
  },
  {
    id: "financialnews",
    name: "金融时报网",
    paper: "金融时报",
    filters: [
      { key: "field", label: "范围", options: [["all", "全文"], ["title", "标题"], ["content", "正文"], ["author", "作者"]] },
      { key: "sort", label: "排序", options: [["time", "时间"], ["relevance", "相关度"]] },
    ],
  },
  { id: "jjckb", name: "经济参考网", paper: "经济参考报", filters: [] },
  {
    id: "chinadaily",
    name: "中国日报网",
    paper: "中国日报",
    filters: [
      { key: "type", label: "类型", options: [["story", "文章"], ["comment", "评论"], ["blog", "博客"], ["photo", "图片"]] },
      { key: "sort", label: "排序", options: [["time", "最新"], ["oldest", "最早"], ["relevance", "相关度"]] },
    ],
  },
];

const PLATFORM_HUBS = [
  {
    id: "eastmoney",
    name: "东方财富",
    tabs: [
      { id: "news", label: "新闻" },
      { id: "f10", label: "F10" },
      { id: "notices", label: "公告" },
    ],
    extras: {
      news: [
        {
          key: "type",
          label: "类型",
          options: [
            ["old", "新闻索引"],
            ["web", "网页"],
            ["all", "全部"],
          ],
        },
        {
          key: "scope",
          label: "范围",
          options: [
            ["default", "A股"],
            ["global", "全球"],
          ],
        },
        {
          key: "sort",
          label: "排序",
          options: [
            ["time", "时间"],
            ["relevance", "相关度"],
          ],
        },
      ],
    },
  },
  {
    id: "ths",
    name: "同花顺",
    tabs: [
      { id: "news", label: "新闻" },
      { id: "notices", label: "公告" },
      { id: "reports", label: "研报" },
    ],
    extras: {
      notices: [
        {
          key: "classify",
          label: "分类",
          options: [
            ["all", "全部"],
            ["earnings", "业绩"],
            ["major", "重大事项"],
            ["share", "股份变动"],
            ["resolution", "决议"],
          ],
        },
      ],
    },
  },
  {
    id: "xueqiu",
    name: "雪球",
    tabs: [
      { id: "news", label: "资讯" },
      { id: "notices", label: "公告" },
      { id: "reports", label: "研报" },
    ],
    extras: {
      reports: [
        {
          key: "sort",
          label: "排序",
          options: [
            ["time", "时间"],
            ["alpha", "热度"],
            ["reply", "评论"],
          ],
        },
      ],
    },
  },
];

const els = {
  pageTitle: document.getElementById("pageTitle"),
  pageSub: document.getElementById("pageSub"),
  backLink: document.getElementById("backLink"),
  companyBreadcrumb: document.getElementById("companyBreadcrumb"),
  companyName: document.getElementById("companyName"),
  companyCodeChip: document.getElementById("companyCodeChip"),
  metricsGrid: document.getElementById("metricsGrid"),
  metricsPanels: document.getElementById("metricsPanels"),
  fundamentalsPanel: document.getElementById("fundamentalsPanel"),
  fundamentalsBody: document.getElementById("fundamentalsBody"),
  chartModeSelect: document.getElementById("chartModeSelect"),
  chartAdjustSelect: document.getElementById("chartAdjustSelect"),
  chartAdjustWrap: document.getElementById("chartAdjustWrap"),
  chartMeta: document.getElementById("chartMeta"),
  chartHoverCard: document.getElementById("chartHoverCard"),
  chartWrap: document.getElementById("chartWrap"),
  priceChart: document.getElementById("priceChart"),
  chartEmpty: document.getElementById("chartEmpty"),
  chartAxisScroll: document.getElementById("chartAxisScroll"),
  chartScrollBar: document.getElementById("chartScrollBar"),
  ticksChartMeta: document.getElementById("ticksChartMeta"),
  ticksChartHoverCard: document.getElementById("ticksChartHoverCard"),
  ticksChartWrap: document.getElementById("ticksChartWrap"),
  ticksChart: document.getElementById("ticksChart"),
  ticksChartEmpty: document.getElementById("ticksChartEmpty"),
  ticksChartAxisScroll: document.getElementById("ticksChartAxisScroll"),
  ticksChartScrollBar: document.getElementById("ticksChartScrollBar"),
  comboMetricSelect: document.getElementById("comboMetricSelect"),
  comboMetricWrap: document.getElementById("comboMetricWrap"),
  peLegendWrap: document.getElementById("peLegendWrap"),
  fundflowLegendWrap: document.getElementById("fundflowLegendWrap"),
  marginLegendWrap: document.getElementById("marginLegendWrap"),
  peChartMeta: document.getElementById("peChartMeta"),
  peChartHoverCard: document.getElementById("peChartHoverCard"),
  peChartWrap: document.getElementById("peChartWrap"),
  peChart: document.getElementById("peChart"),
  peChartEmpty: document.getElementById("peChartEmpty"),
  peChartAxisScroll: document.getElementById("peChartAxisScroll"),
  peChartScrollBar: document.getElementById("peChartScrollBar"),
  refreshNewsBtn: document.getElementById("refreshNewsBtn"),
  refreshQuotesBtn: document.getElementById("refreshQuotesBtn"),
  addGroupBtn: document.getElementById("addGroupBtn"),
  panelNews: document.getElementById("panel-news"),
  newsSourceBar: document.getElementById("newsSourceBar"),
  refreshEmotionBtn: document.getElementById("refreshEmotionBtn"),
  companyMainTabs: document.getElementById("companyMainTabs"),
  companyTabStack: document.getElementById("companyTabStack"),
  panelJudgment: document.getElementById("panel-judgment"),
  judgmentSourceBar: document.getElementById("judgmentSourceBar"),
  bizViewBar: document.getElementById("bizViewBar"),
  exchangeForm: document.getElementById("exchangeForm"),
  exchangeTabs: document.getElementById("exchangeTabs"),
  exchangeTitle: document.getElementById("exchangeTitle"),
  exchangeCategory: document.getElementById("exchangeCategory"),
  exchangeDays: document.getElementById("exchangeDays"),
  exchangeStart: document.getElementById("exchangeStart"),
  exchangeEnd: document.getElementById("exchangeEnd"),
  exchangeStartWrap: document.getElementById("exchangeStartWrap"),
  exchangeEndWrap: document.getElementById("exchangeEndWrap"),
  exchangeKeyword: document.getElementById("exchangeKeyword"),
  exchangeQueryBtn: document.getElementById("exchangeQueryBtn"),
  exchangeMeta: document.getElementById("exchangeMeta"),
  exchangeHint: document.getElementById("exchangeHint"),
  exchangeBody: document.getElementById("exchangeBody"),
  exchangeList: document.getElementById("exchangeList"),
  pressForm: document.getElementById("pressForm"),
  pressTabs: document.getElementById("pressTabs"),
  pressTitle: document.getElementById("pressTitle"),
  pressExtraRow: document.getElementById("pressExtraRow"),
  pressDays: document.getElementById("pressDays"),
  pressStart: document.getElementById("pressStart"),
  pressEnd: document.getElementById("pressEnd"),
  pressStartWrap: document.getElementById("pressStartWrap"),
  pressEndWrap: document.getElementById("pressEndWrap"),
  pressKeyword: document.getElementById("pressKeyword"),
  pressQueryBtn: document.getElementById("pressQueryBtn"),
  pressMeta: document.getElementById("pressMeta"),
  pressHint: document.getElementById("pressHint"),
  pressBody: document.getElementById("pressBody"),
  pressList: document.getElementById("pressList"),
  cninfoForm: document.getElementById("cninfoForm"),
  cninfoTabs: document.getElementById("cninfoTabs"),
  cninfoCategory: document.getElementById("cninfoCategory"),
  cninfoDays: document.getElementById("cninfoDays"),
  cninfoStart: document.getElementById("cninfoStart"),
  cninfoEnd: document.getElementById("cninfoEnd"),
  cninfoStartWrap: document.getElementById("cninfoStartWrap"),
  cninfoEndWrap: document.getElementById("cninfoEndWrap"),
  cninfoKeyword: document.getElementById("cninfoKeyword"),
  cninfoQueryBtn: document.getElementById("cninfoQueryBtn"),
  cninfoMeta: document.getElementById("cninfoMeta"),
  cninfoHint: document.getElementById("cninfoHint"),
  cninfoBody: document.getElementById("cninfoBody"),
  cninfoList: document.getElementById("cninfoList"),
  periodicMeta: document.getElementById("periodicMeta"),
  periodicBody: document.getElementById("periodicBody"),
  periodicList: document.getElementById("periodicList"),
  periodicTocList: document.getElementById("periodicTocList"),
  periodicTocMeta: document.getElementById("periodicTocMeta"),
  periodicDetail: document.getElementById("periodicDetail"),
  periodicZoomIn: document.getElementById("periodicZoomIn"),
  periodicZoomOut: document.getElementById("periodicZoomOut"),
  periodicZoomVal: document.getElementById("periodicZoomVal"),
  emotionScoresMeta: document.getElementById("emotionScoresMeta"),
  emotionScoresTitle: document.getElementById("emotionScoresTitle"),
  emotionScoresHint: document.getElementById("emotionScoresHint"),
  emotionScoresBody: document.getElementById("emotionScoresBody"),
  emotionScoresContent: document.getElementById("emotionScoresContent"),
  emotionThsVote: document.getElementById("emotionThsVote"),
  emotionRankMeta: document.getElementById("emotionRankMeta"),
  emotionRankTitle: document.getElementById("emotionRankTitle"),
  emotionRankHint: document.getElementById("emotionRankHint"),
  emotionRankBody: document.getElementById("emotionRankBody"),
  emotionRankList: document.getElementById("emotionRankList"),
  emotionPostsForm: document.getElementById("emotionPostsForm"),
  emotionPostsKind: document.getElementById("emotionPostsKind"),
  emotionPostsSort: document.getElementById("emotionPostsSort"),
  emotionPostsSortThs: document.getElementById("emotionPostsSortThs"),
  emotionPostsDays: document.getElementById("emotionPostsDays"),
  emotionPostsDaysThs: document.getElementById("emotionPostsDaysThs"),
  emotionPostsPages: document.getElementById("emotionPostsPages"),
  emotionPostsReplies: document.getElementById("emotionPostsReplies"),
  emotionPostsQueryBtn: document.getElementById("emotionPostsQueryBtn"),
  emotionPostsMeta: document.getElementById("emotionPostsMeta"),
  emotionPostsTitle: document.getElementById("emotionPostsTitle"),
  emotionPostsHint: document.getElementById("emotionPostsHint"),
  emotionPostsBody: document.getElementById("emotionPostsBody"),
  emotionPostsList: document.getElementById("emotionPostsList"),
  emotionSearchForm: document.getElementById("emotionSearchForm"),
  emotionSearchKeyword: document.getElementById("emotionSearchKeyword"),
  emotionSearchSort: document.getElementById("emotionSearchSort"),
  emotionSearchDays: document.getElementById("emotionSearchDays"),
  emotionSearchQueryBtn: document.getElementById("emotionSearchQueryBtn"),
  emotionSearchMeta: document.getElementById("emotionSearchMeta"),
  emotionSearchTitle: document.getElementById("emotionSearchTitle"),
  emotionSearchHint: document.getElementById("emotionSearchHint"),
  emotionSearchBody: document.getElementById("emotionSearchBody"),
  emotionSearchList: document.getElementById("emotionSearchList"),
  emotionDetail: document.getElementById("emotionDetail"),
  emotionDetailTitle: document.getElementById("emotionDetailTitle"),
  emotionDetailMeta: document.getElementById("emotionDetailMeta"),
  emotionDetailContent: document.getElementById("emotionDetailContent"),
  emotionDetailLink: document.getElementById("emotionDetailLink"),
  emotionDetailClose: document.getElementById("emotionDetailClose"),
  emotionDetailReplies: document.getElementById("emotionDetailReplies"),
  emotionDetailRepliesTitle: document.getElementById("emotionDetailRepliesTitle"),
  emotionDetailRepliesList: document.getElementById("emotionDetailRepliesList"),
  emotionSourceBar: document.getElementById("emotionSourceBar"),
  panelEmotion: document.getElementById("panel-emotion"),
  refreshListBtn: document.getElementById("refreshListBtn"),
  companyListTitle: document.getElementById("companyListTitle"),
  companyListMeta: document.getElementById("companyListMeta"),
  companyListSortSeg: document.getElementById("companyListSortSeg"),
  companyListBody: document.getElementById("companyListBody"),
  companyListDetailHead: document.getElementById("companyListDetailHead"),
  companyListDetailBody: document.getElementById("companyListDetailBody"),
  panelOthers: document.getElementById("panel-others"),
  othersSourceBar: document.getElementById("othersSourceBar"),
  refreshHoldersBtn: document.getElementById("refreshHoldersBtn"),
  holdersTitle: document.getElementById("holdersTitle"),
  holdersMeta: document.getElementById("holdersMeta"),
  holdersHint: document.getElementById("holdersHint"),
  holdersDate: document.getElementById("holdersDate"),
  holdersBody: document.getElementById("holdersBody"),
  holdersBodyRows: document.getElementById("holdersBodyRows"),
  holderNumMeta: document.getElementById("holderNumMeta"),
  holderNumHoverCard: document.getElementById("holderNumHoverCard"),
  holderNumChartWrap: document.getElementById("holderNumChartWrap"),
  holderNumChart: document.getElementById("holderNumChart"),
  holderNumChartEmpty: document.getElementById("holderNumChartEmpty"),
  holdingsStatsMeta: document.getElementById("holdingsStatsMeta"),
  holdingsStatsDate: document.getElementById("holdingsStatsDate"),
  holdingsStatsBar: document.getElementById("holdingsStatsBar"),
  holdingsStatsChartEmpty: document.getElementById("holdingsStatsChartEmpty"),
  holdingsStatsLegend: document.getElementById("holdingsStatsLegend"),
  fundHoldersTitle: document.getElementById("fundHoldersTitle"),
  fundHoldersMeta: document.getElementById("fundHoldersMeta"),
  fundHoldersHint: document.getElementById("fundHoldersHint"),
  fundHoldersDate: document.getElementById("fundHoldersDate"),
  fundHoldersBody: document.getElementById("fundHoldersBody"),
  fundHoldersBodyRows: document.getElementById("fundHoldersBodyRows"),
  refreshFinancialsBtn: document.getElementById("refreshFinancialsBtn"),
  financialsTitle: document.getElementById("financialsTitle"),
  financialsMeta: document.getElementById("financialsMeta"),
  financialsHint: document.getElementById("financialsHint"),
  financialsSheetSeg: document.getElementById("financialsSheetSeg"),
  financialsToggles: document.getElementById("financialsToggles"),
  financialsFilterSeg: document.getElementById("financialsFilterSeg"),
  financialsRangeSeg: document.getElementById("financialsRangeSeg"),
  financialsRangeShortBtn: document.getElementById("financialsRangeShortBtn"),
  financialsReadSeg: document.getElementById("financialsReadSeg"),
  financialsUnitSeg: document.getElementById("financialsUnitSeg"),
  financialsDensitySeg: document.getElementById("financialsDensitySeg"),
  financialsTrendWrap: document.getElementById("financialsTrendWrap"),
  financialsTrendChart: document.getElementById("financialsTrendChart"),
  financialsTrendCanvasWrap: document.getElementById("financialsTrendCanvasWrap"),
  financialsTrendChart2: document.getElementById("financialsTrendChart2"),
  financialsTrendCanvasWrap2: document.getElementById("financialsTrendCanvasWrap2"),
  financialsTrendLegend: document.getElementById("financialsTrendLegend"),
  financialsTrendLegend2: document.getElementById("financialsTrendLegend2"),
  financialsTrendMeta: document.getElementById("financialsTrendMeta"),
  financialsBody: document.getElementById("financialsBody"),
  financialsHead: document.getElementById("financialsHead"),
  financialsBodyRows: document.getElementById("financialsBodyRows"),
  errorBox: document.getElementById("errorBox"),
};

let activeMainPanel = "quotes";
let companyListBootstrapped = false;
const companyListState = {
  loading: false,
  items: [],
  count: 0,
  name: "",
  selected: "",
  sort: "date",
  updatedAt: "",
  error: "",
};
let holdersBootstrapped = false;
const holdersState = {
  loading: false,
  items: [],
  count: 0,
  reportDate: "",
  reportDates: [],
  totalShares: null,
  totalSharesFmt: "",
  updatedAt: "",
  error: "",
};
const holderNumState = {
  loading: false,
  items: [],
  latest: null,
  source: "",
  updatedAt: "",
  error: "",
  hoverIndex: null,
};
let fundHoldersBootstrapped = false;
const fundHoldersState = {
  loading: false,
  items: [],
  count: 0,
  reportDate: "",
  updatedAt: "",
  error: "",
  sortKey: "shares",
  sortDir: "desc",
};
let financialsBootstrapped = false;
const financialsState = {
  loading: false,
  sheet: "chart",
  items: [],
  income: [],
  balance: [],
  cashflow: [],
  lines: { income: [], balance: [], cashflow: [] },
  count: 0,
  cadence: "quarterly",
  range: "short",
  read: "yoy",
  unit: "yi",
  density: "focus",
  collapsed: {},
  updatedAt: "",
  error: "",
};
let cninfoTab = "fulltext";
let exchangeTab = "bulletin";
let pressOutlet = "cs";
const cninfoState = {
  loading: false,
  items: [],
  count: 0,
  total: 0,
  seDate: "",
  category: "",
  keyword: "",
  tab: "fulltext",
  error: "",
  updatedAt: "",
};
const exchangeState = {
  loading: false,
  items: [],
  count: 0,
  total: 0,
  seDate: "",
  category: "",
  keyword: "",
  tab: "bulletin",
  market: "",
  marketLabel: "",
  error: "",
  updatedAt: "",
};
const pressState = {
  loading: false,
  items: [],
  count: 0,
  total: 0,
  seDate: "",
  outlet: "cs",
  keyword: "",
  error: "",
  updatedAt: "",
};
const PERIODIC_ZOOM_MIN = 50;
const PERIODIC_ZOOM_MAX = 200;
const PERIODIC_ZOOM_STEP = 5;
const PERIODIC_ZOOM_DEFAULT = 75;
const PERIODIC_ZOOM_KEY = "company.periodic.zoom";

function readPeriodicZoom() {
  try {
    const n = Number(localStorage.getItem(PERIODIC_ZOOM_KEY));
    if (Number.isFinite(n)) {
      return Math.min(PERIODIC_ZOOM_MAX, Math.max(PERIODIC_ZOOM_MIN, Math.round(n / PERIODIC_ZOOM_STEP) * PERIODIC_ZOOM_STEP));
    }
  } catch {
    /* ignore */
  }
  return PERIODIC_ZOOM_DEFAULT;
}

const periodicState = {
  loading: false,
  items: [],
  periods: [],
  count: 0,
  source: "",
  periodKey: "",
  selected: null,
  latest: null,
  error: "",
  updatedAt: "",
  zoom: readPeriodicZoom(),
  doc: {
    url: "",
    pages: 0,
    loaded: 0,
    loading: false,
    pumping: false,
    error: "",
    gen: 0,
    outline: [],
    currentPage: 0,
    priorityPage: 0,
    pendingJump: 0,
    _processed: 0,
  },
};
let periodicTocScrollRaf = 0;
const platformTabs = { ths: "news", xueqiu: "news", eastmoney: "news" };
const platformState = {
  ths: { loading: false, items: [], count: 0, total: 0, seDate: "", tab: "news", keyword: "", error: "", updatedAt: "" },
  xueqiu: { loading: false, items: [], count: 0, total: 0, seDate: "", tab: "news", keyword: "", error: "", updatedAt: "" },
  eastmoney: { loading: false, items: [], count: 0, total: 0, seDate: "", tab: "news", keyword: "", error: "", updatedAt: "" },
};
const emotionState = {
  scores: { loading: false, data: null, error: "", updatedAt: "" },
  rank: { loading: false, data: null, items: [], count: 0, total: 0, error: "", updatedAt: "" },
  posts: {
    loading: false,
    items: [],
    count: 0,
    total: 0,
    kind: "all",
    sort: "time",
    days: EMOTION_DEFAULT_DAYS,
    withReplies: false,
    error: "",
    updatedAt: "",
  },
  search: {
    loading: false,
    items: [],
    count: 0,
    total: 0,
    keyword: "",
    sort: "time",
    days: 7,
    error: "",
    updatedAt: "",
  },
  detail: { loading: false, postId: "", pack: null, error: "" },
};
const thsEmotionState = {
  scores: { loading: false, data: null, error: "", updatedAt: "" },
  rank: { loading: false, data: null, items: [], count: 0, total: 0, error: "", updatedAt: "" },
  posts: {
    loading: false,
    items: [],
    count: 0,
    total: 0,
    sort: "hot",
    days: 0,
    maxPages: 1,
    hasMore: true,
    loadingMore: false,
    withReplies: true,
    error: "",
    updatedAt: "",
  },
  search: {
    loading: false,
    items: [],
    count: 0,
    total: 0,
    keyword: "",
    sort: "hot",
    maxPages: 3,
    error: "",
    updatedAt: "",
  },
  detail: { loading: false, postId: "", pack: null, error: "" },
};
const xqEmotionState = {
  scores: { loading: false, data: null, error: "", updatedAt: "" },
  rank: { loading: false, data: null, items: [], count: 0, total: 0, market: "cn", error: "", updatedAt: "" },
  posts: {
    loading: false,
    loadingMore: false,
    items: [],
    count: 0,
    total: 0,
    kind: "user",
    sort: "time",
    days: EMOTION_DEFAULT_DAYS,
    maxPages: 1,
    hasMore: true,
    market: "cn",
    withReplies: false,
    error: "",
    updatedAt: "",
  },
  search: {
    loading: false,
    items: [],
    count: 0,
    total: 0,
    keyword: "",
    sort: "time",
    days: 7,
    maxPages: 3,
    error: "",
    updatedAt: "",
  },
  detail: { loading: false, postId: "", pack: null, error: "" },
};
let newsGroup = normalizeNewsGroup(params.get("news") || "");
let newsBootstrapped = { official: false, other: false, reports: false, financials: false };
let emotionBootstrapped = { eastmoney: false, tonghuashun: false, xueqiu: false };
const ANALYSIS_PANELS = new Set(["business", "bizprofile", "zhang-views", "peers", "risk", "valuation"]);
const KLINE_JUDGMENT_VIEWS = new Set(["kline", "line-compare", "linecompare", "k线分析", "k线"]);
const DEAL_JUDGMENT_VIEWS = new Set(["deal", "成交分析", "成交"]);
const SPECULATION_JUDGMENT_VIEWS = new Set([
  "sentiment",
  "speculation",
  "炒作分析",
  "炒作",
  "retail",
  "retail-sentiment",
  "情绪分析",
  "散户情绪",
]);
const BUSINESS_FAMILY_VIEWS = new Set(["business", "bizprofile"]);
const EARNINGS_VIEWS = new Set(["zhang-views"]);
const EARNINGS_FAMILY = new Set(["earnings", "财报简述", ...EARNINGS_VIEWS]);
let lastEarningsView = "zhang-views";
/** 成交分析借用行情 DOM 时的原位锚点（离开时还原） */
const dealQuotesHome = {
  metricsParent: null,
  metricsNext: null,
  ticksParent: null,
  ticksNext: null,
  mounted: false,
};
/** 与分时成交盘中轮询同频（onTicksMarketClock = 1s） */
const DEAL_ENTRUST_POLL_MS = 1000;
/** 统计视图轮询（资金统计 / 分价走势） */
const DEAL_STATS_POLL_MS = 5000;
const DEAL_MODE_KEY = "orbit-deal-mode";
const DEAL_CHIP_DECAY_KEY = "orbit-deal-chip-decay";
/** 成交分析主区模式：live 实时明细 | stats 统计视图 | chip 筹码分布 */
const dealModeState = { mode: "live" };
const DEAL_MODES = new Set(["live", "stats", "chip"]);
/** 成交分析 · 盘口委托 */
const dealEntrustState = {
  loading: false,
  error: "",
  book: null,
  source: "",
  notes: [],
  loadGen: 0,
  timer: 0,
  fetching: false,
  pending: false,
};
/** 成交分析 · 统计视图三块数据 */
const dealStatsState = {
  timer: 0,
  loadGen: 0,
  fetching: false,
  pending: false,
  /** 排队中的手动刷新（避免轮询把 refresh 意图吃掉） */
  pendingRefresh: false,
  capital: { loading: false, error: "", data: null },
  priceLevels: { loading: false, error: "", data: null },
};
/** 成交分析 · 筹码分布（line-chip-v2）；价轴/区间跟随五日可见窗 */
const dealChipState = {
  loading: false,
  error: "",
  data: null,
  loadGen: 0,
  fetching: false,
  decay: "uniform",
  abort: null,
  bound: false,
  ro: null,
  /** 与五日联动的取数窗 beg|end */
  windowKey: "",
  /** 最近一次从五日同步的价轴 {min,max,ticks,padT,H} */
  linkAxis: null,
  hover: -1,
  chartBound: false,
  /** 可见窗变化后延迟重拉筹码 */
  linkTimer: 0,
};
const DEAL_CAPITAL_TIERS = [
  ["super", "超大"],
  ["big", "大"],
  ["mid", "中"],
  ["small", "小"],
];
const DEAL_CAPITAL_SIDES = [
  ["active_buy", "主动买"],
  ["active_sell", "主动卖"],
  ["passive_buy", "被动买"],
  ["passive_sell", "被动卖"],
];

/** 成交分析 · 五日：横向日列 + 共用价轴（外看日间、内看分时） */
const dealFiveDayState = {
  loading: false,
  error: "",
  items: [],
  days: [],
  source: "",
  loadGen: 0,
  hoverIndex: null,
  bound: false,
  ro: null,
  /** 视口首日在 days 中的下标 */
  viewStart: 0,
  /** 可见交易日数（单行横向） */
  viewSize: 5,
  /** 当前请求的交易日窗口（0 = 尚未加载） */
  loadDays: 0,
  /** 已加载窗口对应的股票代码 */
  code: "",
  /** 是否正在补拉更早的交易日 */
  extending: false,
  /** 拖拽平移 */
  drag: null,
  _plot: null,
  /** 日线点选驱动的分钟线闭区间；空 = 近 N 日模式 */
  rangeStart: "",
  rangeEnd: "",
  /** 区间超过后端上限被截断 */
  truncated: false,
};
/** 成交分析 · 实时卡表面：分时 live | 日线 day（仅成交分析可见切换） */
const DEAL_TICKS_SURFACE_KEY = "orbit-deal-ticks-surface";
const DEAL_TICKS_SURFACES = new Set(["live", "day"]);
const dealTicksSurfaceState = {
  mode: "live",
  loading: false,
  loadGen: 0,
  code: "",
  allItems: [],
  items: [],
  viewStart: 0,
  viewSize: 90,
  source: "",
  rangePick: { a: null, b: null },
  hoverIndex: null,
  historyLoading: false,
  historyExhausted: false,
  bound: false,
};
const DEAL_FIVEDAY_SLOTS = 241;
/** 首屏预拉交易日数；缩小视图顶到已加载窗口时再增量补拉 */
const DEAL_FIVEDAY_LOAD_DAYS = 20;
/** 每次补拉的交易日数 */
const DEAL_FIVEDAY_LOAD_STEP = 40;
/** 预拉交易日上限（与后端 /api/stocks/intraday le=120 对齐） */
const DEAL_FIVEDAY_LOAD_MAX = 120;
/** 默认可见交易日数 */
const DEAL_FIVEDAY_DEFAULT_VIEW = 5;
/** 单日最小像素宽度：窗口不够时压缩单元格，不把交易日裁出画布 */
const DEAL_FIVEDAY_MIN_CELL_W = 6;
/** 日期标签最小间距（像素），比它更密时隔几日标一次 */
const DEAL_FIVEDAY_LABEL_GAP = 36;
/** 除权除息识别阈值：前收相对上一日收盘偏离超过该比例就标注（日涨跌停 ±10%，不会误伤） */
const DEAL_FIVEDAY_EXRIGHT_GAP = 0.03;
/** 折叠右侧实时 + 三列明细，把空间让给五日 */
const DEAL_MAIN_FOLD_KEY = "orbit-deal-main-folded";
const dealMainFoldState = { folded: false };
const tabParamRaw = (params.get("tab") || "").trim().toLowerCase();
let emotionSource = normalizeEmotionSource(params.get("emotion") || "");
if (["ths-emotion", "ths", "circle"].includes(tabParamRaw)) {
  emotionSource = "tonghuashun";
} else if (["xueqiu", "xq", "snowball"].includes(tabParamRaw)) {
  emotionSource = "xueqiu";
}
let othersSubTab = normalizeOthersSubTab(params.get("others") || "");
if (["list", "lhb", "longhu"].includes(tabParamRaw)) {
  othersSubTab = "lhb";
} else if (["holders", "owner", "shareholders", "top10", "sdgd", "fund-holders", "funds", "fund", "holdings"].includes(tabParamRaw)) {
  othersSubTab = "holders";
}
{
  const othersParam = String(params.get("others") || "").trim().toLowerCase();
  if (NEWS_REPORTS_ALIASES.has(tabParamRaw) || NEWS_REPORTS_ALIASES.has(othersParam)) {
    newsGroup = NEWS_GROUP_REPORTS;
  } else if (NEWS_FINANCIALS_ALIASES.has(tabParamRaw) || NEWS_FINANCIALS_ALIASES.has(othersParam)) {
    newsGroup = NEWS_GROUP_FINANCIALS;
  }
}
let judgmentSubTab = normalizeJudgmentSubTab(params.get("judgment") || "kline");
if (
  isAnalysisPanel(tabParamRaw)
  || tabParamRaw === "analysis"
  || isKlineJudgment(tabParamRaw)
  || isDealJudgment(tabParamRaw)
  || isSpeculationJudgment(tabParamRaw)
  || isTechnicalJudgment(tabParamRaw)
) {
  judgmentSubTab = normalizeJudgmentSubTab(
    tabParamRaw === "analysis" ? "kline" : tabParamRaw
  );
}
let lastBusinessView = BUSINESS_FAMILY_VIEWS.has(judgmentSubTab) ? judgmentSubTab : "bizprofile";
let stockDisplayName = nameHint || code;

function normalizeEmotionSource(source) {
  const raw = String(source || "").trim().toLowerCase();
  if (raw === "tonghuashun" || raw === "ths" || raw === "10jqka" || raw === "circle") return "tonghuashun";
  if (raw === "xueqiu" || raw === "xq" || raw === "snowball") return "xueqiu";
  return "eastmoney";
}

function isThsEmotion(source = emotionSource) {
  return source === "tonghuashun";
}

function isXqEmotion(source = emotionSource) {
  return source === "xueqiu";
}

function isEmEmotion(source = emotionSource) {
  return normalizeEmotionSource(source) === "eastmoney";
}

function activeEmotionState(source = emotionSource) {
  if (isXqEmotion(source)) return xqEmotionState;
  if (isThsEmotion(source)) return thsEmotionState;
  return emotionState;
}

function isKlineJudgment(panelId = "") {
  const raw = String(panelId || "").trim().toLowerCase();
  return KLINE_JUDGMENT_VIEWS.has(raw);
}

function isDealJudgment(panelId = "") {
  const raw = String(panelId || "").trim().toLowerCase();
  return DEAL_JUDGMENT_VIEWS.has(raw);
}

function isSpeculationJudgment(panelId = "") {
  const raw = String(panelId || "").trim().toLowerCase();
  return SPECULATION_JUDGMENT_VIEWS.has(raw);
}

function isTechnicalJudgment(panelId = "") {
  const raw = String(panelId || "").trim().toLowerCase();
  return raw === "technical" || raw === "技术分析";
}

function isAnalysisPanel(panelId = "") {
  const raw = String(panelId || "").trim().toLowerCase();
  if (isKlineJudgment(raw) || isDealJudgment(raw) || isSpeculationJudgment(raw) || isTechnicalJudgment(raw)) return false;
  if (EARNINGS_FAMILY.has(raw)) return true;
  const aliases = window.AI_MODE_ALIASES || {};
  const mapped = aliases[raw] || raw;
  return ANALYSIS_PANELS.has(mapped);
}

function notifyAnalysisIdentity(stock = {}, { ready = false } = {}) {
  const identity = {
    code: stock.code || code,
    name: stock.name || nameHint || "",
    ready,
  };
  window.CompanyAnalysis?.syncIdentity?.(identity);
  window.LineCompare?.syncIdentity?.(identity);
}

function normalizeMainPanel(panelId) {
  if (panelId === "quotes" || panelId === "charts" || panelId === "overview") return "quotes";
  if (
    panelId === "news"
    || panelId === "reports"
    || panelId === "report"
    || panelId === "periodic"
    || panelId === "periodic-report"
    || panelId === "dingqi"
    || panelId === "financials"
    || panelId === "financial"
    || panelId === "financial-report"
    || panelId === "caibao"
  ) {
    return "news";
  }
  if (panelId === "emotion" || panelId === "ths-emotion" || panelId === "ths" || panelId === "circle" || panelId === "xueqiu" || panelId === "xq") return "emotion";
  if (
    panelId === "others" ||
    panelId === "list" ||
    panelId === "lhb" ||
    panelId === "longhu" ||
    panelId === "holders" ||
    panelId === "owner" ||
    panelId === "shareholders" ||
    panelId === "top10" ||
    panelId === "sdgd" ||
    panelId === "fund-holders" ||
    panelId === "funds" ||
    panelId === "fund"
  ) {
    return "others";
  }
  if (
    panelId === "judgment"
    || panelId === "analysis"
    || isAnalysisPanel(panelId)
    || isKlineJudgment(panelId)
    || isDealJudgment(panelId)
    || isSpeculationJudgment(panelId)
    || isTechnicalJudgment(panelId)
  ) {
    return "judgment";
  }
  return "";
}

function normalizeJudgmentSubTab(view) {
  const raw = String(view || "").trim().toLowerCase();
  if (isKlineJudgment(raw)) return "kline";
  if (isDealJudgment(raw)) return "deal";
  if (isSpeculationJudgment(raw)) return "sentiment";
  if (isTechnicalJudgment(raw)) return "technical";
  if (raw === "earnings" || raw === "财报简述") {
    return EARNINGS_VIEWS.has(lastEarningsView) ? lastEarningsView : "zhang-views";
  }
  const aliases = window.AI_MODE_ALIASES || {};
  const mapped = aliases[raw] || raw;
  if (ANALYSIS_PANELS.has(mapped)) {
    if (EARNINGS_VIEWS.has(mapped)) lastEarningsView = mapped;
    return mapped;
  }
  return "bizprofile";
}

function normalizeOthersSubTab(view) {
  const raw = String(view || "").trim().toLowerCase();
  if (
    raw === "holders" ||
    raw === "owner" ||
    raw === "shareholders" ||
    raw === "top10" ||
    raw === "sdgd" ||
    raw === "fund-holders" ||
    raw === "funds" ||
    raw === "fund" ||
    raw === "holdings" ||
    raw === "cgxx"
  ) {
    return "holders";
  }
  return "lhb";
}

function normalizeNewsGroup(group) {
  const raw = String(group || "").trim().toLowerCase();
  if (raw === "other" || raw === "platform" || raw === "platforms" || raw === "media") return NEWS_GROUP_OTHER;
  if (NEWS_REPORTS_ALIASES.has(raw)) return NEWS_GROUP_REPORTS;
  if (NEWS_FINANCIALS_ALIASES.has(raw)) return NEWS_GROUP_FINANCIALS;
  return NEWS_GROUP_OFFICIAL;
}

function isOfficialNews(group = newsGroup) {
  return group === NEWS_GROUP_OFFICIAL;
}

function newsHubGroup(hub) {
  return hub?.dataset?.newsGroup || NEWS_GROUP_OFFICIAL;
}

function isNewsHubInGroup(hub, group = newsGroup) {
  return newsHubGroup(hub) === group;
}

function isQuotesPanel(panelId = activeMainPanel) {
  return panelId === "quotes";
}

/** 行情分时表面可见：行情页，或研判·成交分析（共用同一套 ticks DOM） */
function isTicksSurfaceActive() {
  return isQuotesPanel() || (activeMainPanel === "judgment" && judgmentSubTab === "deal");
}

function ticksChartCardEl() {
  return els.ticksChart?.closest(".chart-card--ticks") || els.ticksChart?.closest(".chart-card") || null;
}

function rememberDealQuotesHome() {
  if (dealQuotesHome.metricsParent && dealQuotesHome.ticksParent) return;
  const metrics = els.metricsPanels;
  const ticksCard = ticksChartCardEl();
  if (metrics && !dealQuotesHome.metricsParent) {
    dealQuotesHome.metricsParent = metrics.parentElement;
    dealQuotesHome.metricsNext = metrics.nextSibling;
  }
  if (ticksCard && !dealQuotesHome.ticksParent) {
    dealQuotesHome.ticksParent = ticksCard.parentElement;
    dealQuotesHome.ticksNext = ticksCard.nextSibling;
  }
}

function restoreNodeHome(node, parent, next) {
  if (!node || !parent) return;
  if (node.parentElement === parent && node.nextSibling === next) return;
  if (next && next.parentElement === parent) parent.insertBefore(node, next);
  else parent.appendChild(node);
}

/** 成交分析挂载后的延后启动（等 tab 先画出再拉数/重绘，避免切换卡顿） */
let dealAnalysisBootRaf = 0;
/** 五日画布补画合并（切换 / ResizeObserver 共用） */
let dealFiveDayPaintRaf = 0;
/** 最近一次成交分析画布尺寸；隐藏后再显示且尺寸未变时可跳过重绘（bitmap 仍在） */
const dealSurfacePaint = { ticksW: 0, ticksH: 0, fiveW: 0, fiveH: 0 };
/** K线分析主图画布尺寸；来回切换尺寸未变则跳过 renderLcChart */
const lcSurfacePaint = { w: 0, h: 0 };

function cancelDealAnalysisBoot() {
  if (!dealAnalysisBootRaf) return;
  window.cancelAnimationFrame(dealAnalysisBootRaf);
  dealAnalysisBootRaf = 0;
}

function dealPaintSizeClose(a, b) {
  return Math.abs(Number(a) - Number(b)) <= 2;
}

function scheduleDealFiveDayPaint({ force = false, _retry = 0 } = {}) {
  if (dealFiveDayPaintRaf) return;
  dealFiveDayPaintRaf = window.requestAnimationFrame(() => {
    dealFiveDayPaintRaf = 0;
    if (!dealAnalysisVisible() || !dealFiveDayState.items.length) return;
    const body = document.getElementById("dealFiveDayBody");
    const cssW = Math.round(body?.clientWidth || 0);
    const cssH = Math.round(body?.clientHeight || 0);
    // 刚从停泊态出来时尺寸可能仍是 0，最多再等两帧
    if (!force && (!cssW || !cssH)) {
      if (_retry < 2) scheduleDealFiveDayPaint({ force: false, _retry: _retry + 1 });
      return;
    }
    if (
      !force &&
      dealPaintSizeClose(dealSurfacePaint.fiveW, cssW) &&
      dealPaintSizeClose(dealSurfacePaint.fiveH, cssH)
    ) {
      return;
    }
    clampDealFiveDayViewport();
    paintDealFiveDayChart();
    dealSurfacePaint.fiveW = Math.round(body?.clientWidth || cssW);
    dealSurfacePaint.fiveH = Math.round(body?.clientHeight || cssH);
  });
}

function scheduleDealAnalysisPaint({ force = false, _retry = 0 } = {}) {
  // boot 在途时由其负责首帧重绘，避免切换瞬间叠两次 canvas
  if (dealAnalysisBootRaf) return;
  window.requestAnimationFrame(() => {
    if (!dealAnalysisVisible() || dealAnalysisBootRaf) return;
    const wrap = els.ticksChartWrap;
    const cssW = Math.round(wrap?.clientWidth || 0);
    const cssH = Math.round(wrap?.clientHeight || 0);
    if (!force && (!cssW || !cssH)) {
      if (_retry < 2) scheduleDealAnalysisPaint({ force: false, _retry: _retry + 1 });
      return;
    }
    // 来回切换且布局未变：canvas 像素还在，跳过重绘
    if (
      !force &&
      dealPaintSizeClose(dealSurfacePaint.ticksW, cssW) &&
      dealPaintSizeClose(dealSurfacePaint.ticksH, cssH)
    ) {
      return;
    }
    syncTicksChartScrollBar();
    renderTicksChart();
    dealSurfacePaint.ticksW = Math.round(wrap?.clientWidth || cssW);
    dealSurfacePaint.ticksH = Math.round(wrap?.clientHeight || cssH);
  });
}

function scheduleDealAnalysisBoot() {
  cancelDealAnalysisBoot();
  // 双 rAF：先让 tab/布局提交一帧，再拆开绑定与重绘，避免切换卡顿
  dealAnalysisBootRaf = window.requestAnimationFrame(() => {
    dealAnalysisBootRaf = window.requestAnimationFrame(() => {
      if (!dealAnalysisVisible() || !dealQuotesHome.mounted) {
        dealAnalysisBootRaf = 0;
        return;
      }
      // 轻量：事件绑定 + 轮询；大表格/画布放到下一帧
      if (!document.getElementById("ticksTapeBody") || !document.getElementById("bigDealBody")) {
        renderMetrics(metricsStock);
      } else {
        bindBigDealRange();
        bindTapeChartLink();
        bindTicksDayPicker();
        syncTicksDayInput();
      }
      if (dealModeIsStats()) startDealStatsPolling();
      else if (dealModeIsLive()) startDealEntrustPolling();
      else if (dealModeIsChip()) void loadDealChip();

      dealAnalysisBootRaf = window.requestAnimationFrame(() => {
        dealAnalysisBootRaf = 0;
        if (!dealAnalysisVisible() || !dealQuotesHome.mounted) return;
        if (document.getElementById("ticksTapeBody") && document.getElementById("bigDealBody")) {
          refreshTicksTapeList();
          pinTicksTapeToLatest();
          refreshBigDealList();
          pinBigDealTapeToLatest();
        }
        // 有缓存则直接画，无缓存才拉数（loadDealFiveDay 内部已短路）
        void loadDealFiveDay();
        if (dealModeIsLive()) {
          scheduleDealAnalysisPaint({ force: true });
        } else if (dealModeIsChip() && dealFiveDayState.items.length) {
          scheduleDealFiveDayPaint({ force: true });
        }
      });
    });
  });
}

function mountDealAnalysisQuotes({ activate = true } = {}) {
  const metricsSlot = document.getElementById("dealHeroSlot");
  const chartsSlot = document.getElementById("dealChartsSlot");
  const metrics = els.metricsPanels;
  const ticksCard = ticksChartCardEl();
  if (!metricsSlot || !chartsSlot || !metrics || !ticksCard) return;

  const alreadyMounted =
    dealQuotesHome.mounted &&
    metrics.parentElement === metricsSlot &&
    ticksCard.parentElement === chartsSlot;
  if (alreadyMounted) {
    if (!activate) {
      // 研判内切到其他子页：只停轮询/在途请求，保留已挂载的行情 DOM 与数据，
      // 避免下次进入成交分析时来回搬运大表格、重复拉数造成切换卡顿
      cancelDealAnalysisBoot();
      stopDealEntrustPolling();
      stopDealStatsPolling();
      stopDealChipLoad();
      return;
    }
    // 重入（K线↔成交来回）：只软启轮询。画布 bitmap 在停泊态仍在，
    // 不主动重绘；尺寸真变了由 ResizeObserver → scheduleDealFiveDayPaint 补。
    if (dealModeIsStats()) {
      startDealStatsPolling({ soft: true });
    } else if (dealModeIsLive()) {
      startDealEntrustPolling({ soft: true });
    } else if (dealModeIsChip()) {
      // 有筹码缓存则只补画，避免来回切换重复请求
      if (!dealChipState.data) void loadDealChip();
      else scheduleDealFiveDayPaint({ force: false });
    }
    if (!(dealFiveDayState.items || []).length && !dealFiveDayState.loading) {
      void loadDealFiveDay();
    }
    bindDealTicksSurface();
    syncDealTicksSurfaceUi();
    if (activate && isDealTicksDaySurface()) {
      void loadDealDayChart({ silent: true });
    }
    return;
  }

  rememberDealQuotesHome();
  if (metrics.parentElement !== metricsSlot) metricsSlot.appendChild(metrics);
  if (ticksCard.parentElement !== chartsSlot) chartsSlot.appendChild(ticksCard);
  dealQuotesHome.mounted = true;
  bindDealFiveDayPanel();
  bindDealTicksSurface();
  // 仅同步模式 DOM；轮询/重绘交给 boot，避免与 bind 内逻辑叠两次
  applyDealMode(dealModeState.mode || readDealMode(), { force: true, activate: false });
  applyDealTicksSurface(dealTicksSurfaceState.mode || readDealTicksSurface(), { force: true });
  if (activate) scheduleDealAnalysisBoot();
}

function stopDealEntrustPolling() {
  if (dealEntrustState.timer) {
    window.clearInterval(dealEntrustState.timer);
    dealEntrustState.timer = 0;
  }
  dealEntrustState.pending = false;
  dealEntrustState.loadGen += 1;
}

function startDealEntrustPolling({ soft = false } = {}) {
  if (!dealModeIsLive()) return;
  if (soft && dealEntrustState.timer) return;
  if (!soft) {
    stopDealEntrustPolling();
    void loadDealEntrust();
  } else {
    // 软启：保留已有盘口 DOM，只恢复定时器；无缓存时再静默补一次
    if (dealEntrustState.timer) {
      window.clearInterval(dealEntrustState.timer);
      dealEntrustState.timer = 0;
    }
    if (!dealEntrustState.book && !dealEntrustState.fetching) {
      void loadDealEntrust({ silent: true });
    }
  }
  dealEntrustState.timer = window.setInterval(() => {
    if (!dealAnalysisVisible() || !dealModeIsLive()) {
      stopDealEntrustPolling();
      return;
    }
    void loadDealEntrust({ silent: true });
  }, DEAL_ENTRUST_POLL_MS);
}

function stopDealStatsPolling() {
  if (dealStatsState.timer) {
    window.clearInterval(dealStatsState.timer);
    dealStatsState.timer = 0;
  }
  dealStatsState.pending = false;
  dealStatsState.pendingRefresh = false;
  // 抬 loadGen 会使进行中的请求在 finally 里跳过清理；这里必须同时放下 fetching，
  // 否则之后所有 loadDealStatsPack（含刷新按钮）都会卡在 early-return。
  dealStatsState.fetching = false;
  dealStatsState.loadGen += 1;
  setDealRefreshBtnBusy(document.getElementById("dealStatsRefreshBtn"), false);
}

function startDealStatsPolling({ soft = false } = {}) {
  if (!dealModeIsStats()) return;
  if (soft && dealStatsState.timer) return;
  if (!soft) {
    stopDealStatsPolling();
    void loadDealStatsPack();
  } else {
    if (dealStatsState.timer) {
      window.clearInterval(dealStatsState.timer);
      dealStatsState.timer = 0;
    }
    const hasCache =
      dealStatsState.capital?.data || dealStatsState.priceLevels?.data;
    if (!hasCache && !dealStatsState.fetching) {
      void loadDealStatsPack({ silent: true });
    }
  }
  dealStatsState.timer = window.setInterval(() => {
    if (!dealAnalysisVisible() || !dealModeIsStats()) {
      stopDealStatsPolling();
      return;
    }
    void loadDealStatsPack({ silent: true });
  }, DEAL_STATS_POLL_MS);
}

function notifyThsNeedAuth(message) {
  const text = String(message || "");
  if (!text.includes("THS_NEED_QRCODE")) return false;
  if (window.ThsAuth && typeof window.ThsAuth.openModal === "function") {
    window.ThsAuth.openModal();
  } else if (typeof window.openThsAuth === "function") {
    window.openThsAuth();
  } else {
    window.dispatchEvent(new CustomEvent("ths:need-auth"));
  }
  return true;
}

/** 把同花顺 query_failed 等原始通道错误收成可读文案 */
function dealStatsFriendlyError(message, fallback) {
  const text = String(message || "").trim();
  if (!text) return fallback || "加载失败";
  if (notifyThsNeedAuth(text)) return "同花顺未登录，请扫码后刷新";
  const low = text.toLowerCase();
  if (low.includes("query_failed") || low.includes("request could not be completed")) {
    return "同花顺该数据通道不可用（可能无权限或行情通道异常）";
  }
  return text;
}

function dealEntrustLevelValid(row) {
  const price = Number(row?.price);
  const lots = Number(row?.volume_lots != null ? row.volume_lots : row?.volume);
  // 无买/卖档时源站会塞 2^31 占位价；量<=0 也视为空档
  if (!Number.isFinite(price) || price <= 0 || price >= 1e6) return false;
  if (!Number.isFinite(lots) || lots <= 0) return false;
  return true;
}

function dealEntrustLevelRows(levels, kind) {
  const list = Array.isArray(levels) ? levels.slice() : [];
  list.sort((a, b) => Number(a?.level || 0) - Number(b?.level || 0));
  const labelPrefix = kind === "ask" ? "卖" : "买";
  const tone = kind === "ask" ? "deal-entrust-ask" : "deal-entrust-bid";
  return list
    .filter(dealEntrustLevelValid)
    .map((row) => {
      const level = Number(row?.level) || 0;
      const lots = row?.volume_lots != null ? row.volume_lots : row?.volume;
      return `<tr class="${tone}">
      <td>${labelPrefix}${level || "-"}</td>
      <td>${escapeHtml(fmtNum(row?.price))}</td>
      <td>${escapeHtml(fmtVolLots(lots))}</td>
    </tr>`;
    });
}

function renderDealEntrustPanel() {
  const body = document.getElementById("dealEntrustBody");
  if (!body) return;
  const book = dealEntrustState.book;
  const asks = Array.isArray(book?.asks) ? book.asks : [];
  const bids = Array.isArray(book?.bids) ? book.bids : [];
  if (dealEntrustState.loading && !book) {
    body.innerHTML = `<p class="muted">正在加载盘口…</p>`;
    return;
  }
  if (dealEntrustState.error && !book) {
    body.innerHTML = `<p class="muted">${escapeHtml(dealEntrustState.error)}</p>`;
    return;
  }
  if (!asks.length && !bids.length) {
    body.innerHTML = `<p class="muted">暂无盘口数据</p>`;
    return;
  }
  const askRows = dealEntrustLevelRows(asks, "ask").reverse();
  const bidRows = dealEntrustLevelRows(bids, "bid");
  const last = book?.last;
  const lastHtml =
    last != null && Number.isFinite(Number(last))
      ? `<tr class="deal-entrust-last"><td>现价</td><td colspan="2">${escapeHtml(fmtNum(last))}</td></tr>`
      : "";
  body.innerHTML = `<table class="deal-entrust-table">
    <thead><tr><th>档位</th><th>价格</th><th>数量</th></tr></thead>
    <tbody>${askRows.join("")}${lastHtml}${bidRows.join("")}</tbody>
  </table>`;
}

async function loadDealEntrust(options = {}) {
  const silent = Boolean(options.silent);
  if (!code || !dealAnalysisVisible()) return;
  // 与分时成交 live 轮询一致：在途则合并为一次 pending，避免 1s 叠请求把 loading 卡死
  if (dealEntrustState.fetching) {
    dealEntrustState.pending = true;
    return;
  }
  dealEntrustState.fetching = true;
  const gen = ++dealEntrustState.loadGen;
  if (!silent || !dealEntrustState.book) {
    dealEntrustState.loading = true;
    dealEntrustState.error = "";
    if (!silent) renderDealEntrustPanel();
  }
  try {
    const qs = new URLSearchParams({
      code,
      scope: "book",
      depth: "5",
      source: "auto",
    });
    // 静默轮询与分时成交一致：带 refresh=1，绕过前端缓存
    if (silent) qs.set("refresh", "1");
    const json = await api(`/api/stocks/entrust?${qs.toString()}`);
    if (gen !== dealEntrustState.loadGen) return;
    const data = json.data || {};
    dealEntrustState.book = data.book || null;
    dealEntrustState.source = String(data.source || "");
    dealEntrustState.notes = Array.isArray(data.notes) ? data.notes : [];
    dealEntrustState.loading = false;
    dealEntrustState.error = "";
    renderDealEntrustPanel();
  } catch (err) {
    if (gen !== dealEntrustState.loadGen) return;
    dealEntrustState.loading = false;
    dealEntrustState.error = String(err?.message || err || "盘口加载失败");
    renderDealEntrustPanel();
  } finally {
    dealEntrustState.fetching = false;
    if (
      dealEntrustState.pending &&
      dealAnalysisVisible() &&
      dealModeIsLive()
    ) {
      dealEntrustState.pending = false;
      void loadDealEntrust({ silent: true });
    } else {
      dealEntrustState.pending = false;
    }
  }
}

function dealStatsSignedCls(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n === 0) return "";
  return n > 0 ? "change-up" : "change-down";
}

function dealCapitalSourceLabel(data) {
  const source = String(data?.source || "").toLowerCase();
  const view = String(data?.view || "").toLowerCase();
  if (source === "eastmoney" || view === "net_only") {
    return "东财 · 档位净流入（同花顺通道暂不可用）";
  }
  if (source === "tonghuashun" || !source) return "同花顺 · 当日快照";
  return `${source} · 当日快照`;
}

function renderDealCapitalPanel() {
  const body = document.getElementById("dealCapitalBody");
  const chips = document.getElementById("dealCapitalChips");
  const meta = document.getElementById("dealCapitalMeta");
  if (!body) return;
  const state = dealStatsState.capital;
  const data = state.data;
  if (meta) {
    if (data) {
      const base = dealCapitalSourceLabel(data);
      meta.textContent = state.loading ? `${base} · 刷新中` : base;
    } else {
      meta.textContent = state.loading ? "加载中…" : "";
    }
  }
  if (chips) {
    if (!data) {
      chips.innerHTML = "";
    } else {
      const chip = (label, value) => {
        const cls = dealStatsSignedCls(value);
        return `<span class="deal-chip">${escapeHtml(label)} <b class="${cls}">${escapeHtml(fmtWan(value))}</b></span>`;
      };
      const chipRows = [];
      if (data.turnover != null) chipRows.push(chip("成交额", data.turnover));
      else if (data.main_net != null) chipRows.push(chip("主力净流入", data.main_net));
      chips.innerHTML = chipRows.join("");
    }
  }
  if (state.loading && !data) {
    body.innerHTML = `<p class="muted">正在加载资金统计…</p>`;
    return;
  }
  if (state.error && !data) {
    body.innerHTML = `<p class="muted">${escapeHtml(state.error)}</p>`;
    return;
  }
  if (!data) {
    body.innerHTML = `<p class="muted">暂无资金统计</p>`;
    return;
  }
  const tiers = data.tiers || {};
  const netOnly =
    String(data.view || "").toLowerCase() === "net_only" ||
    String(data.source || "").toLowerCase() === "eastmoney";
  if (netOnly) {
    const rows = DEAL_CAPITAL_TIERS.map(([key, label]) => {
      const net = (tiers[key] || {}).net;
      return `<tr>
        <td>${escapeHtml(label)}</td>
        <td class="${dealStatsSignedCls(net)}">${escapeHtml(fmtWan(net))}</td>
      </tr>`;
    }).join("");
    body.innerHTML = `<table class="deal-capital-table">
      <thead><tr><th>档位</th><th>净流入</th></tr></thead>
      <tbody>
        ${rows}
        <tr>
          <td>合计</td>
          <td class="${dealStatsSignedCls(data.net)}">${escapeHtml(fmtWan(data.net))}</td>
        </tr>
      </tbody>
    </table>`;
    return;
  }
  const head = DEAL_CAPITAL_SIDES.map(([, label]) => `<th>${escapeHtml(label)}</th>`).join("");
  const rows = DEAL_CAPITAL_TIERS.map(([key, label]) => {
    const tier = tiers[key] || {};
    const cells = DEAL_CAPITAL_SIDES.map(([side]) => {
      const value = tier[side];
      return `<td class="${dealStatsSignedCls(value)}">${escapeHtml(fmtWan(value))}</td>`;
    }).join("");
    const net = tier.net;
    return `<tr>
      <td>${escapeHtml(label)}</td>
      ${cells}
      <td class="${dealStatsSignedCls(net)}">${escapeHtml(fmtWan(net))}</td>
    </tr>`;
  }).join("");
  const totalCells = DEAL_CAPITAL_SIDES.map(([side]) => {
    const value = data[side];
    return `<td class="${dealStatsSignedCls(value)}">${escapeHtml(fmtWan(value))}</td>`;
  }).join("");
  body.innerHTML = `<table class="deal-capital-table">
    <thead><tr><th>档位</th>${head}<th>净流入</th></tr></thead>
    <tbody>
      ${rows}
      <tr>
        <td>合计</td>
        ${totalCells}
        <td class="${dealStatsSignedCls(data.net)}">${escapeHtml(fmtWan(data.net))}</td>
      </tr>
    </tbody>
  </table>`;
}

let dealPriceLevelsResizeBound = false;

/** 分价走势视图状态：可见窗口 [start, end) + 交互（拖拽/悬浮） */
const dealPriceLevelsView = {
  items: [],
  start: 0,
  end: 0,
  dragging: false,
  dragX: 0,
  hover: -1,
};

function sortedPriceLevelItems(data) {
  const items = Array.isArray(data?.items) ? data.items.slice() : [];
  items.sort((a, b) => Number(a.price) - Number(b.price));
  return items;
}

function resetDealPriceLevelsView(count) {
  dealPriceLevelsView.start = 0;
  dealPriceLevelsView.end = Math.max(0, count);
  dealPriceLevelsView.hover = -1;
}

function clampDealPriceLevelsView() {
  const view = dealPriceLevelsView;
  const total = view.items.length;
  const span = Math.max(1, view.end - view.start);
  view.start = Math.max(0, Math.min(Math.max(0, total - span), Math.round(view.start)));
  view.end = Math.min(total, view.start + span);
}

function renderDealPriceLevelsPanel() {
  const body = document.getElementById("dealPriceLevelsBody");
  const meta = document.getElementById("dealPriceLevelsMeta");
  if (!body) return;
  const state = dealStatsState.priceLevels;
  const data = state.data;
  const summary = data?.summary || null;
  if (meta) {
    const source = String(data?.source || "").toLowerCase();
    const sourceLabel =
      source === "ticks"
        ? "逐笔聚合"
        : source === "tonghuashun"
          ? "同花顺"
          : source === "eastmoney"
            ? "东财"
            : source || "";
    if (data) {
      const base = `${data.total_count || data.count || 0} 档 · 量 ${fmtVolLots(summary?.volume_lots)} · 笔 ${summary?.transaction_count ?? "-"}${sourceLabel ? ` · ${sourceLabel}` : ""}`;
      meta.textContent = state.loading ? `${base} · 刷新中` : base;
    } else {
      meta.textContent = state.loading ? "加载中…" : "";
    }
  }
  if (state.loading && !data) {
    body.innerHTML = `<p class="muted">正在加载分价走势…</p>`;
    return;
  }
  if (state.error && !data) {
    body.innerHTML = `<p class="muted">${escapeHtml(state.error)}</p>`;
    return;
  }
  const items = sortedPriceLevelItems(data);
  if (!items.length) {
    body.innerHTML = `<p class="muted">暂无分价走势</p>`;
    return;
  }
  // 档数变化（切换股票 / 交易日）时重置缩放窗口
  if (dealPriceLevelsView.items.length !== items.length) {
    resetDealPriceLevelsView(items.length);
  }
  dealPriceLevelsView.items = items;
  clampDealPriceLevelsView();
  body.innerHTML = `<div class="deal-price-chart-wrap">
    <div class="deal-price-chart-legend">
      <span><i class="lp-out"></i>外盘(手)</span>
      <span><i class="lp-in"></i>内盘(手)</span>
      <span><i class="lp-count"></i>笔数</span>
      <span class="deal-price-chart-hint muted">滚轮缩放 · 拖拽平移 · 双击复位</span>
    </div>
    <canvas id="dealPriceLevelsCanvas" role="img" aria-label="分价走势：横轴价格，柱为内外盘手数堆叠（外盘下、内盘上），线为笔数"></canvas>
    <div class="deal-price-chart-tip" hidden></div>
  </div>`;
  const canvas = document.getElementById("dealPriceLevelsCanvas");
  bindDealPriceLevelsChart(canvas);
  drawDealPriceLevelsChart(canvas);
  if (!dealPriceLevelsResizeBound) {
    dealPriceLevelsResizeBound = true;
    window.addEventListener("resize", () => {
      const cv = document.getElementById("dealPriceLevelsCanvas");
      if (!cv) {
        dealPriceLevelsResizeBound = false;
        return;
      }
      drawDealPriceLevelsChart(cv);
    });
  }
}

function bindDealPriceLevelsChart(canvas) {
  if (!canvas || canvas.dataset.plBound === "1") return;
  canvas.dataset.plBound = "1";
  canvas.style.cursor = "grab";

  const idxFromX = (x) => {
    const geom = canvas._plGeom;
    if (!geom) return -1;
    if (x < geom.padL || x > geom.padL + geom.W) return -1;
    const view = dealPriceLevelsView;
    const idx = geom.start + Math.floor((x - geom.padL) / geom.band);
    return Math.max(geom.start, Math.min(geom.end - 1, idx));
  };

  canvas.addEventListener(
    "wheel",
    (ev) => {
      const view = dealPriceLevelsView;
      const total = view.items.length;
      if (!total) return;
      ev.preventDefault();
      const geom = canvas._plGeom;
      if (!geom) return;
      const rect = canvas.getBoundingClientRect();
      const span = Math.max(1, view.end - view.start);
      const factor = ev.deltaY < 0 ? 0.8 : 1.25;
      const newSpan = Math.min(total, Math.max(5, Math.round(span * factor)));
      const band = (rect.width - geom.padL - geom.padR) / span;
      const anchor = view.start + (ev.clientX - rect.left - geom.padL) / band;
      let start = Math.round(anchor - (anchor - view.start) * (newSpan / span));
      view.start = Math.max(0, Math.min(total - newSpan, start));
      view.end = view.start + newSpan;
      view.hover = -1;
      hideDealPriceLevelsTip(canvas);
      drawDealPriceLevelsChart(canvas);
    },
    { passive: false },
  );

  canvas.addEventListener("mousedown", (ev) => {
    if (ev.button !== 0) return;
    const view = dealPriceLevelsView;
    view.dragging = true;
    view.dragX = ev.clientX;
    canvas.style.cursor = "grabbing";
    ev.preventDefault();
  });

  window.addEventListener("mousemove", (ev) => {
    const view = dealPriceLevelsView;
    if (!view.dragging) return;
    const geom = canvas._plGeom;
    if (!geom) return;
    const dx = ev.clientX - view.dragX;
    const rect = canvas.getBoundingClientRect();
    const span = view.end - view.start;
    const band = (rect.width - geom.padL - geom.padR) / span;
    const shift = Math.round(dx / band);
    if (!shift) return;
    const total = view.items.length;
    view.start = Math.max(0, Math.min(total - span, view.start - shift));
    view.end = view.start + span;
    view.dragX += shift * band;
    view.hover = -1;
    hideDealPriceLevelsTip(canvas);
    drawDealPriceLevelsChart(canvas);
  });

  window.addEventListener("mouseup", () => {
    const view = dealPriceLevelsView;
    if (!view.dragging) return;
    view.dragging = false;
    canvas.style.cursor = "grab";
  });

  canvas.addEventListener("mousemove", (ev) => {
    const view = dealPriceLevelsView;
    if (view.dragging) return;
    const rect = canvas.getBoundingClientRect();
    const idx = idxFromX(ev.clientX - rect.left);
    if (idx !== view.hover) {
      view.hover = idx;
      drawDealPriceLevelsChart(canvas);
    }
    showDealPriceLevelsTip(canvas, idx, ev.clientX - rect.left, ev.clientY - rect.top);
  });

  canvas.addEventListener("mouseleave", () => {
    const view = dealPriceLevelsView;
    if (view.dragging) return;
    view.hover = -1;
    hideDealPriceLevelsTip(canvas);
    drawDealPriceLevelsChart(canvas);
  });

  canvas.addEventListener("dblclick", () => {
    resetDealPriceLevelsView(dealPriceLevelsView.items.length);
    hideDealPriceLevelsTip(canvas);
    drawDealPriceLevelsChart(canvas);
  });
}

function hideDealPriceLevelsTip(canvas) {
  const tip = canvas?.parentElement?.querySelector(".deal-price-chart-tip");
  if (tip) tip.hidden = true;
}

function showDealPriceLevelsTip(canvas, idx, x, y) {
  const tip = canvas?.parentElement?.querySelector(".deal-price-chart-tip");
  const row = idx >= 0 ? dealPriceLevelsView.items[idx] : null;
  if (!tip || !row) {
    if (tip) tip.hidden = true;
    return;
  }
  tip.innerHTML = `
    <div class="tip-price">${escapeHtml(fmtNum(row.price))} 元</div>
    <div><span>总手</span><b>${escapeHtml(fmtVolLots(Number(row.volume_lots)))}</b></div>
    <div><span>外盘</span><b class="change-up">${escapeHtml(fmtVolLots(Number(row.out_volume_lots)))}</b></div>
    <div><span>内盘</span><b class="change-down">${escapeHtml(fmtVolLots(Number(row.in_volume_lots)))}</b></div>
    <div><span>笔数</span><b>${escapeHtml(String(row.transaction_count ?? 0))}</b></div>`;
  tip.hidden = false;
  const wrap = canvas.parentElement;
  const wrapW = wrap.clientWidth || 0;
  const tipW = tip.offsetWidth || 130;
  const tipH = tip.offsetHeight || 90;
  tip.style.left = `${Math.min(Math.max(4, x + 14), Math.max(4, wrapW - tipW - 4))}px`;
  tip.style.top = `${Math.max(4, y - tipH - 12)}px`;
}

function drawDealPriceLevelsChart(canvas) {
  const wrap = canvas?.parentElement;
  const view = dealPriceLevelsView;
  const allItems = view.items;
  if (!canvas || !wrap || !allItems.length) return;
  const legend = wrap.querySelector(".deal-price-chart-legend");
  const dpr = window.devicePixelRatio || 1;
  const cssW = Math.max(280, wrap.clientWidth || 600);
  const cssH = Math.max(
    180,
    (wrap.clientHeight || 280) - (legend ? legend.offsetHeight + 6 : 0),
  );
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  canvas.width = Math.floor(cssW * dpr);
  canvas.height = Math.floor(cssH * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const colors = chartColors();
  ctx.clearRect(0, 0, cssW, cssH);

  const pad = { l: 52, r: 56, t: 12, b: 26 };
  const W = Math.max(40, cssW - pad.l - pad.r);
  const H = Math.max(40, cssH - pad.t - pad.b);
  const items = allItems.slice(view.start, view.end);
  if (!items.length) return;

  const outLots = items.map((row) => Math.max(0, Number(row.out_volume_lots) || 0));
  const inLots = items.map((row) => Math.max(0, Number(row.in_volume_lots) || 0));
  const volLots = items.map((row) => Math.max(0, Number(row.volume_lots) || 0));
  // 逐笔降级时集合竞价无内外盘，用总量补齐柱高，避免柱明显偏矮
  const otherLots = items.map((_, i) =>
    Math.max(0, volLots[i] - outLots[i] - inLots[i]),
  );
  const totals = items.map((_, i) => outLots[i] + inLots[i] + otherLots[i]);
  const counts = items.map((row) => Number(row.transaction_count) || 0);

  const maxLots = Math.max(...totals, 1) * 1.08;
  const maxCount = Math.max(...counts, 1) * 1.08;

  const band = W / items.length;
  const barW = Math.min(Math.max(band * 0.62, 2), 24);
  const xAt = (i) => pad.l + band * (i + 0.5);
  const yLots = (v) => pad.t + (1 - v / maxLots) * H;
  const yCount = (v) => pad.t + (1 - v / maxCount) * H;
  const zeroY = yLots(0);
  // 记录几何信息，供缩放 / 悬浮命中测试使用
  canvas._plGeom = {
    padL: pad.l,
    padR: pad.r,
    W,
    band,
    start: view.start,
    end: view.end,
  };

  // 网格 + 左轴（手数）
  ctx.strokeStyle = colors.grid;
  ctx.lineWidth = 1;
  ctx.fillStyle = colors.muted;
  ctx.font = "11px sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let g = 0; g <= 4; g += 1) {
    const y = pad.t + (H * g) / 4;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(pad.l + W, y);
    ctx.stroke();
    ctx.fillText(fmtVol((maxLots * (4 - g)) / 4), pad.l - 6, y);
  }
  // 右轴（笔数）
  ctx.textAlign = "left";
  for (let g = 0; g <= 4; g += 1) {
    const y = pad.t + (H * g) / 4;
    ctx.fillText(fmtVol((maxCount * (4 - g)) / 4), pad.l + W + 6, y);
  }

  // 堆叠柱：外盘在下（红），中性/竞价居中（灰），内盘在上（绿）
  items.forEach((_, i) => {
    const x = xAt(i) - barW / 2;
    const outH = (outLots[i] / maxLots) * H;
    const otherH = (otherLots[i] / maxLots) * H;
    const inH = (inLots[i] / maxLots) * H;
    let top = zeroY;
    if (outH > 0) {
      ctx.fillStyle = colors.up;
      ctx.fillRect(x, top - outH, barW, outH);
      top -= outH;
    }
    if (otherH > 0) {
      ctx.fillStyle = colors.muted;
      ctx.globalAlpha = 0.35;
      ctx.fillRect(x, top - otherH, barW, otherH);
      ctx.globalAlpha = 1;
      top -= otherH;
    }
    if (inH > 0) {
      ctx.fillStyle = colors.down;
      ctx.fillRect(x, top - inH, barW, inH);
    }
  });

  // 笔数折线（右轴）
  ctx.strokeStyle = colors.accent;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  counts.forEach((c, i) => {
    const y = yCount(c);
    if (i === 0) ctx.moveTo(xAt(i), y);
    else ctx.lineTo(xAt(i), y);
  });
  ctx.stroke();

  // 最新价参考线
  const lastPrice = Number(
    dealEntrustState.book?.last ?? metricsStock?.price ?? metricsStock?.last ?? NaN,
  );
  if (Number.isFinite(lastPrice) && lastPrice > 0) {
    let nearIdx = -1;
    let best = Infinity;
    items.forEach((row, i) => {
      const diff = Math.abs(Number(row.price) - lastPrice);
      if (diff < best) {
        best = diff;
        nearIdx = i;
      }
    });
    if (nearIdx >= 0) {
      const x = xAt(nearIdx);
      ctx.save();
      ctx.strokeStyle = colors.ref;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(x, pad.t);
      ctx.lineTo(x, pad.t + H);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 悬浮：十字线 + 高亮柱
  if (view.hover >= view.start && view.hover < view.end) {
    const hi = view.hover - view.start;
    const x = xAt(hi);
    ctx.save();
    ctx.strokeStyle = colors.cross;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(x, pad.t);
    ctx.lineTo(x, pad.t + H);
    ctx.stroke();
    ctx.restore();
    const bx = xAt(hi) - barW / 2;
    const totalH = (totals[hi] / maxLots) * H;
    ctx.strokeStyle = colors.accent;
    ctx.lineWidth = 1;
    ctx.strokeRect(bx - 1, zeroY - totalH - 1, barW + 2, totalH + 2);
  }

  // X 轴价格标签
  ctx.fillStyle = colors.muted;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const step = Math.max(1, Math.ceil(items.length / 10));
  items.forEach((row, i) => {
    if (i % step === 0 || i === items.length - 1) {
      ctx.fillText(fmtNum(row.price), xAt(i), pad.t + H + 6);
    }
  });
}

function renderDealStatsPanels() {
  renderDealCapitalPanel();
  renderDealPriceLevelsPanel();
}

async function loadDealDailyCapital({ silent = false, refresh = false, gen = 0 } = {}) {
  if (!code) return;
  const state = dealStatsState.capital;
  const mine = () => !gen || gen === dealStatsState.loadGen;
  if (!silent || !state.data || refresh) {
    state.loading = true;
    state.error = "";
    if (mine()) renderDealCapitalPanel();
  }
  try {
    const qs = new URLSearchParams({
      code,
      scope: "daily_capital",
      source: "tonghuashun",
      refresh: "1",
    });
    const json = await api(`/api/stocks/fund-flow?${qs.toString()}`, {
      bypassCache: true,
    });
    if (!mine()) return;
    if (json && json.ok === false) {
      throw new Error(json.error || "资金统计加载失败");
    }
    state.data = json.data || null;
    state.error = "";
  } catch (err) {
    if (!mine()) return;
    state.error = dealStatsFriendlyError(err?.message || err, "资金统计加载失败");
    if (!state.data) state.data = null;
  } finally {
    if (!mine()) return;
    state.loading = false;
    renderDealCapitalPanel();
  }
}

async function loadDealPriceLevels({ silent = false, refresh = false, gen = 0 } = {}) {
  if (!code) return;
  const state = dealStatsState.priceLevels;
  const mine = () => !gen || gen === dealStatsState.loadGen;
  if (!silent || !state.data || refresh) {
    state.loading = true;
    state.error = "";
    if (mine()) renderDealPriceLevelsPanel();
  }
  try {
    const qs = new URLSearchParams({
      code,
      refresh: "1",
    });
    const json = await api(`/api/stocks/price-levels?${qs.toString()}`, {
      bypassCache: true,
    });
    if (!mine()) return;
    if (json && json.ok === false) {
      throw new Error(json.error || "分价走势加载失败");
    }
    state.data = json.data || null;
    state.error = "";
  } catch (err) {
    if (!mine()) return;
    state.error = dealStatsFriendlyError(err?.message || err, "分价走势加载失败");
    if (!state.data) state.data = null;
  } finally {
    if (!mine()) return;
    state.loading = false;
    renderDealPriceLevelsPanel();
  }
}

async function loadDealStatsPack({ silent = false, refresh = false } = {}) {
  if (!code || !dealAnalysisVisible() || !dealModeIsStats()) return;
  if (dealStatsState.fetching) {
    if (refresh) {
      // 手动刷新：作废进行中的轮询，立刻重拉，避免只排队、按钮无反馈
      dealStatsState.loadGen += 1;
      dealStatsState.fetching = false;
      dealStatsState.pending = false;
      dealStatsState.pendingRefresh = false;
    } else {
      dealStatsState.pending = true;
      return;
    }
  }
  dealStatsState.fetching = true;
  const gen = ++dealStatsState.loadGen;
  try {
    await Promise.all([
      loadDealDailyCapital({ silent, refresh, gen }),
      loadDealPriceLevels({ silent, refresh, gen }),
    ]);
  } finally {
    if (gen === dealStatsState.loadGen) dealStatsState.fetching = false;
    if (
      gen === dealStatsState.loadGen &&
      dealStatsState.pending &&
      dealAnalysisVisible() &&
      dealModeIsStats()
    ) {
      dealStatsState.pending = false;
      const pendingRefresh = dealStatsState.pendingRefresh;
      dealStatsState.pendingRefresh = false;
      void loadDealStatsPack({
        silent: pendingRefresh ? false : true,
        refresh: pendingRefresh,
      });
    }
  }
}

function fiveDayDateLabel(dayOrTime) {
  const raw = String(dayOrTime || "").trim();
  if (!raw) return "-";
  if (/^\d{8}$/.test(raw)) return `${raw.slice(4, 6)}/${raw.slice(6, 8)}`;
  const m = raw.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[2]}/${m[3]}`;
  return raw.slice(0, 10);
}

function fiveDayRowDay(row) {
  const day = String(row?.day || "").slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(day)) return day;
  return String(row?.time || "").slice(0, 10);
}

function fiveDayBasePrice(items) {
  for (const row of items || []) {
    const base = Number(row?.base_price);
    if (Number.isFinite(base) && base > 0) return base;
  }
  const first = Number(items?.[0]?.price);
  return Number.isFinite(first) ? first : null;
}

function fiveDayPlotModel(items, days) {
  const list = Array.isArray(items) ? items : [];
  const byDay = new Map();
  for (const row of list) {
    const day = fiveDayRowDay(row);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push(row);
  }
  const dayList =
    Array.isArray(days) && days.length
      ? days.filter((d) => byDay.has(d))
      : [...byDay.keys()];
  const slotsPerDay = Math.max(
    DEAL_FIVEDAY_SLOTS,
    ...dayList.map((d) => (byDay.get(d) || []).length),
    1,
  );
  const points = [];
  for (let dayIdx = 0; dayIdx < dayList.length; dayIdx += 1) {
    const day = dayList[dayIdx];
    const rows = byDay.get(day) || [];
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      const prev = i > 0 ? rows[i - 1] : null;
      points.push({
        ...row,
        day,
        dayIdx,
        slot: dayIdx * slotsPerDay + i,
        prevPrice: prev ? Number(prev.price) : Number(row.base_price),
      });
    }
  }
  return {
    dayList,
    slotsPerDay,
    totalSlots: Math.max(1, dayList.length * slotsPerDay),
    points,
    basePrice: fiveDayBasePrice(list),
  };
}

function ensureDealFiveDayChartDom(body) {
  if (!body) return null;
  if (body.dataset.chartReady === "1") {
    return {
      wrap: body.querySelector(".deal-fiveday-chart-wrap"),
      canvas: body.querySelector("#dealFiveDayChart"),
      empty: body.querySelector("#dealFiveDayEmpty"),
    };
  }
  body.dataset.chartReady = "1";
  body.innerHTML = `<div class="deal-fiveday-chart-wrap">
    <canvas id="dealFiveDayChart" aria-label="五日分时图"></canvas>
    <p id="dealFiveDayEmpty" class="muted deal-fiveday-empty hidden"></p>
  </div>`;
  return {
    wrap: body.querySelector(".deal-fiveday-chart-wrap"),
    canvas: body.querySelector("#dealFiveDayChart"),
    empty: body.querySelector("#dealFiveDayEmpty"),
  };
}

/** 五日悬浮数据写到框头；离开时恢复来源 meta */
function setDealFiveDayHover(point, basePrice) {
  const statsEl = document.getElementById("dealFiveDayHoverStats");
  const metaEl = document.getElementById("dealFiveDayMeta");
  if (!statsEl) return;
  if (!point) {
    statsEl.hidden = true;
    statsEl.innerHTML = "";
    if (metaEl) metaEl.hidden = false;
    return;
  }
  const price = Number(point.price);
  const avg = Number(point.avg_price);
  const vol = Number(point.volume ?? point.volume_lots);
  // 涨幅相对该日的前收（base_price），不用五日全局基准
  const dayBase = Number(point.base_price);
  const ref =
    Number.isFinite(dayBase) && dayBase > 0
      ? dayBase
      : Number.isFinite(basePrice) && basePrice > 0
        ? basePrice
        : null;
  const pct =
    ref && Number.isFinite(price) ? ((price - ref) / ref) * 100 : null;
  const pctCls = changeClass(pct);
  const pctText =
    pct == null ? "-" : `${pct > 0 ? "+" : ""}${pct.toFixed(2)}%`;
  const barAmt =
    Number.isFinite(price) && Number.isFinite(vol) ? price * vol * 100 : null;
  const stamp = String(point.time || "").slice(0, 16).replace("T", " ");
  statsEl.innerHTML = `<span>${escapeHtml(stamp)}</span>
    <span>均 <b>${escapeHtml(fmtNum(avg))}</b></span>
    <span>现 <b class="${pctCls}">${escapeHtml(fmtNum(price))}</b></span>
    <span class="${pctCls}">${escapeHtml(pctText)}</span>
    <span>量 ${escapeHtml(fmtVol(vol))}</span>
    <span>额 ${escapeHtml(fmtVol(barAmt))}</span>`;
  statsEl.hidden = false;
  if (metaEl) metaEl.hidden = true;
}

/** 成交量区高度相对价格区 */
const DEAL_FIVEDAY_VOL_RATIO = 0.22;

function dealFiveDayTotalDays() {
  const days = Array.isArray(dealFiveDayState.days) ? dealFiveDayState.days : [];
  return days.length;
}

/** 可见交易日数上限：不超过已加载，且受画布宽度约束 */
function dealFiveDayMaxViewSize() {
  const total = dealFiveDayTotalDays();
  if (total <= 0) return DEAL_FIVEDAY_DEFAULT_VIEW;
  const body = document.getElementById("dealFiveDayBody");
  const width = Math.max(0, (body?.clientWidth || 0) - 16);
  const fit = width ? Math.floor(width / DEAL_FIVEDAY_MIN_CELL_W) : DEAL_FIVEDAY_LOAD_MAX;
  return Math.max(1, Math.min(total, Math.max(DEAL_FIVEDAY_DEFAULT_VIEW, fit)));
}

/** 当前可见交易日数 */
function dealFiveDayViewSize() {
  const total = dealFiveDayTotalDays();
  const maxSize = dealFiveDayMaxViewSize();
  let size = Math.round(Number(dealFiveDayState.viewSize) || DEAL_FIVEDAY_DEFAULT_VIEW);
  size = Math.max(1, Math.min(size, maxSize));
  if (total > 0) size = Math.min(size, total);
  return size;
}

function readDealMainFolded() {
  try {
    return localStorage.getItem(DEAL_MAIN_FOLD_KEY) === "1";
  } catch {
    return false;
  }
}

function persistDealMainFolded(folded) {
  try {
    localStorage.setItem(DEAL_MAIN_FOLD_KEY, folded ? "1" : "0");
  } catch {
    /* ignore */
  }
}

function normalizeDealMode(mode) {
  const key = String(mode || "").trim().toLowerCase();
  return DEAL_MODES.has(key) ? key : "live";
}

function dealModeIs(mode) {
  return dealModeState.mode === mode;
}

function dealModeIsStats() {
  return dealModeIs("stats");
}

function dealModeIsLive() {
  return dealModeIs("live");
}

function dealModeIsChip() {
  return dealModeIs("chip");
}

function readDealMode() {
  try {
    return normalizeDealMode(localStorage.getItem(DEAL_MODE_KEY));
  } catch {
    return "live";
  }
}

function persistDealMode(mode) {
  try {
    localStorage.setItem(DEAL_MODE_KEY, normalizeDealMode(mode));
  } catch {
    /* ignore */
  }
}

function readDealChipDecay() {
  try {
    const raw = String(localStorage.getItem(DEAL_CHIP_DECAY_KEY) || "").trim().toLowerCase();
    if (raw === "uniform" || raw === "profit" || raw === "cut") return raw;
  } catch {
    /* ignore */
  }
  return "uniform";
}

function persistDealChipDecay(decay) {
  try {
    localStorage.setItem(DEAL_CHIP_DECAY_KEY, decay);
  } catch {
    /* ignore */
  }
}

function syncDealModeToggleUi() {
  const mode = dealModeState.mode;
  document.querySelectorAll("#dealModeToggle [data-deal-mode]").forEach((btn) => {
    const active = btn.getAttribute("data-deal-mode") === mode;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

function syncDealFoldBtnLabel() {
  const btn = document.getElementById("dealMainFoldBtn");
  if (!btn) return;
  const folded = dealMainFoldState.folded;
  const noun = dealModeIsStats() ? "统计" : dealModeIsChip() ? "筹码" : "实时";
  btn.setAttribute("aria-expanded", folded ? "false" : "true");
  btn.setAttribute("aria-label", folded ? `展开${noun}` : `折叠${noun}`);
  btn.title = folded ? `展开${noun}` : `折叠${noun}，把空间让给五日`;
  btn.textContent = folded ? `展开${noun}` : `折叠${noun}`;
}

/** 折叠/展开右侧整块（实时明细 / 统计 / 筹码） */
function applyDealMainFold(folded, { persist = false } = {}) {
  dealMainFoldState.folded = Boolean(folded);
  const center = document.querySelector(".deal-analysis-center");
  if (center) center.classList.toggle("is-main-folded", dealMainFoldState.folded);
  syncDealFoldBtnLabel();
  if (persist) persistDealMainFolded(dealMainFoldState.folded);
  if (!dealAnalysisVisible()) return;
  window.requestAnimationFrame(() => {
    if (!dealAnalysisVisible()) return;
    if (dealFiveDayState.items.length) {
      clampDealFiveDayViewport();
      paintDealFiveDayChart();
    }
    if (dealMainFoldState.folded) return;
    if (dealModeIsLive()) scheduleDealAnalysisPaint();
    else if (dealModeIsChip()) {
      dealChipState.linkAxis = dealChipPriceAxisFromFiveDay() || dealChipState.linkAxis;
      paintDealChipChart();
    }
  });
}

function stopDealChipLoad() {
  if (dealChipState.abort) {
    try {
      dealChipState.abort.abort();
    } catch {
      /* ignore */
    }
    dealChipState.abort = null;
  }
  if (dealChipState.linkTimer) {
    window.clearTimeout(dealChipState.linkTimer);
    dealChipState.linkTimer = 0;
  }
  dealChipState.loadGen += 1;
  dealChipState.fetching = false;
  dealChipState.loading = false;
  // 切走模式时若刷新请求被 abort，finally 不会清按钮，这里兜底恢复
  setDealRefreshBtnBusy(document.getElementById("dealChipRefreshBtn"), false);
}

/** 整块切换：实时明细 ↔ 统计视图 ↔ 筹码分布（五日保留）
 * activate=false 时只同步模式 DOM，不启轮询/重绘（供首次挂载后交给 boot）
 */
function applyDealMode(mode, { persist = false, force = false, activate = true } = {}) {
  const next = normalizeDealMode(mode);
  const prev = dealModeState.mode;
  if (!force && prev === next) {
    syncDealModeToggleUi();
    syncDealFoldBtnLabel();
    return;
  }
  if (prev === "chip" && next !== "chip") stopDealChipLoad();

  dealModeState.mode = next;
  const main = document.getElementById("dealAnalysisMain");
  const live = document.getElementById("dealLiveMain");
  const stats = document.getElementById("dealStatsMain");
  const chip = document.getElementById("dealChipMain");
  const labels = {
    live: "实时走势与成交明细",
    stats: "资金统计 · 分价走势",
    chip: "分时筹码分布",
  };
  if (main) {
    main.dataset.dealMode = next;
    main.setAttribute("aria-label", labels[next] || labels.live);
  }
  if (live) {
    live.hidden = next !== "live";
    live.setAttribute("aria-hidden", next === "live" ? "false" : "true");
  }
  if (stats) {
    stats.hidden = next !== "stats";
    stats.setAttribute("aria-hidden", next === "stats" ? "false" : "true");
  }
  if (chip) {
    chip.hidden = next !== "chip";
    chip.setAttribute("aria-hidden", next === "chip" ? "false" : "true");
  }
  syncDealModeToggleUi();
  syncDealFoldBtnLabel();
  if (persist) persistDealMode(next);

  if ((next === "stats" || next === "chip") && dealMainFoldState.folded) {
    applyDealMainFold(false, { persist: true });
  }
  if (!activate || !dealAnalysisVisible()) return;

  if (next === "stats") {
    stopDealEntrustPolling();
    stopDealChipLoad();
    bindDealStatsRefreshBtn();
    startDealStatsPolling();
  } else if (next === "chip") {
    stopDealEntrustPolling();
    stopDealStatsPolling();
    bindDealChipPanel();
    // 等筹码主区从 hidden 完成布局后再对齐五日价轴并取数
    window.requestAnimationFrame(() => {
      if (!dealModeIsChip() || !dealAnalysisVisible()) return;
      if (dealFiveDayState.items.length) paintDealFiveDayChart();
      void loadDealChip();
    });
  } else {
    stopDealStatsPolling();
    stopDealChipLoad();
    if (!dealEntrustState.timer) startDealEntrustPolling();
    scheduleDealAnalysisPaint();
  }
}

function syncDealChipToolsUi() {
  document.querySelectorAll("#dealChipDecay [data-chip-decay]").forEach((btn) => {
    const active = btn.getAttribute("data-chip-decay") === dealChipState.decay;
    btn.classList.toggle("is-active", active);
  });
}

function dealChipTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** 筹码取数窗 = 五日当前可见交易日；五日未就绪时回退近 5 个已加载日 / 今天。 */
function dealChipWindowFromFiveDay() {
  const visible = dealFiveDayVisibleDayList()
    .map((d) => String(d || "").slice(0, 10))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
  if (visible.length) {
    return {
      beg: visible[0],
      end: visible[visible.length - 1],
      days: visible.length,
    };
  }
  const days = (Array.isArray(dealFiveDayState.days) ? dealFiveDayState.days : [])
    .map((d) => String(d || "").slice(0, 10))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
  if (days.length) {
    const slice = days.slice(-Math.min(5, days.length));
    return { beg: slice[0], end: slice[slice.length - 1], days: slice.length };
  }
  const end = dealChipTodayIso();
  return { beg: end, end, days: 1 };
}

/**
 * 把五日价格区映射到筹码 body 本地坐标，使同价位水平对齐。
 * 五日未绘完时返回 null，绘制侧回退到自算价轴。
 */
function dealChipPriceAxisFromFiveDay() {
  const plot = dealFiveDayState._plot;
  const scale = plot?.scale;
  const price = plot?.layout?.price;
  if (!scale || !price || !(price.h > 0)) return null;
  if (!Number.isFinite(scale.min) || !Number.isFinite(scale.max) || scale.max <= scale.min) {
    return null;
  }
  const fiveCanvas = document.getElementById("dealFiveDayChart");
  const chipBody = document.getElementById("dealChipBody");
  if (!fiveCanvas || !chipBody) return null;
  const fiveRect = fiveCanvas.getBoundingClientRect();
  const chipRect = chipBody.getBoundingClientRect();
  if (!(fiveRect.height > 0) || !(chipRect.height > 0)) return null;
  const padT = fiveRect.top + price.y - chipRect.top;
  const H = price.h;
  if (!(H > 8)) return null;
  return {
    min: scale.min,
    max: scale.max,
    ticks: Array.isArray(scale.ticks) ? scale.ticks.slice() : [],
    padT,
    H,
  };
}

function dealChipAxisChanged(prev, next) {
  if (!next) return false;
  if (!prev) return true;
  return (
    prev.min !== next.min ||
    prev.max !== next.max ||
    Math.abs((prev.padT || 0) - (next.padT || 0)) > 0.5 ||
    Math.abs((prev.H || 0) - (next.H || 0)) > 0.5
  );
}

/** 五日视口/价轴变化后：同步纵轴，必要时按可见日重拉筹码。 */
function syncDealChipLinkFromFiveDay() {
  if (!dealModeIsChip() || dealMainFoldState.folded || !dealAnalysisVisible()) return;
  const axis = dealChipPriceAxisFromFiveDay();
  const axisDirty = dealChipAxisChanged(dealChipState.linkAxis, axis);
  if (axis) dealChipState.linkAxis = axis;

  const win = dealChipWindowFromFiveDay();
  const key = `${code || ""}|${win.beg}|${win.end}|${dealChipState.decay || ""}`;
  if (key === dealChipState.windowKey && dealChipState.data) {
    if (axisDirty) paintDealChipChart();
    return;
  }
  if (dealChipState.linkTimer) window.clearTimeout(dealChipState.linkTimer);
  dealChipState.linkTimer = window.setTimeout(() => {
    dealChipState.linkTimer = 0;
    if (!dealModeIsChip() || !dealAnalysisVisible()) return;
    void loadDealChip();
  }, 180);
  // 窗还没换完数据前，先用新价轴重绘旧筹码，避免纵轴短暂错位
  if (axisDirty && dealChipState.data) paintDealChipChart();
}

function setDealChipEmpty(msg, { empty = true } = {}) {
  const el = document.getElementById("dealChipEmpty");
  const canvas = document.getElementById("dealChipChart");
  if (el) {
    el.textContent = msg || "";
    el.classList.toggle("hidden", !empty);
  }
  if (canvas) canvas.style.opacity = empty ? "0.15" : "1";
}

function renderDealChipCards(payload) {
  const cards = document.getElementById("dealChipCards");
  const meta = document.getElementById("dealChipMeta");
  if (!cards) return;
  const stats = payload?.stats || {};
  const unknown = Number(payload?.unknown_shares);
  const known = Number(payload?.known_shares);
  const profit = Number(stats.profit_ratio);
  const items = [
    ["未知池", Number.isFinite(unknown) ? fmtVol(unknown) : "-"],
    ["已知池", Number.isFinite(known) ? fmtVol(known) : "-"],
    ["获利", Number.isFinite(profit) ? fmtPct(profit * 100) : "-"],
    ["均成本", stats.avg_cost != null ? fmtNum(stats.avg_cost) : "-"],
    ["主峰", stats.peak != null ? fmtNum(stats.peak) : "-"],
    ["收盘", payload?.close != null ? fmtNum(payload.close) : "-"],
  ];
  cards.innerHTML = items
    .map(
      ([label, value]) =>
        `<span class="deal-chip"><span>${escapeHtml(label)}</span><b>${escapeHtml(value)}</b></span>`,
    )
    .join("");
  if (meta) {
    const beg = payload?.beg || "";
    const end = payload?.date || payload?.end || "";
    const modeLabel =
      dealChipState.decay === "profit"
        ? "获利优先"
        : dealChipState.decay === "cut"
          ? "割肉优先"
          : "均匀";
    const win = dealChipWindowFromFiveDay();
    meta.textContent = [
      beg && end ? `${beg} ~ ${end}` : "",
      win.days ? `跟随五日·${win.days}日` : "跟随五日",
      modeLabel,
      payload?.name || "",
    ]
      .filter(Boolean)
      .join(" · ");
  }
}

function dealChipSeries(payload = dealChipState.data) {
  const grid = Array.isArray(payload?.grid) ? payload.grid.map(Number) : [];
  const chips = Array.isArray(payload?.chips) ? payload.chips.map(Number) : [];
  const shares = Array.isArray(payload?.chips_shares) ? payload.chips_shares.map(Number) : [];
  if (!grid.length || grid.length !== chips.length) {
    return { grid: [], chips: [], shares: [], total: 0 };
  }
  return {
    grid,
    chips,
    shares: shares.length === grid.length ? shares : [],
    total: grid.length,
  };
}

function hideDealChipTip() {
  const tip = document.getElementById("dealChipTip");
  if (tip) tip.hidden = true;
}

function showDealChipTip(idx, x, y) {
  const tip = document.getElementById("dealChipTip");
  const body = document.getElementById("dealChipBody");
  const payload = dealChipState.data;
  const { grid, chips, shares } = dealChipSeries(payload);
  if (!tip || !body || idx < 0 || idx >= grid.length) {
    hideDealChipTip();
    return;
  }
  const price = grid[idx];
  const share = chips[idx];
  const shareN = shares[idx];
  const close = Number(payload?.close ?? payload?.stats?.close);
  const profit = Number.isFinite(close) ? price <= close : null;
  const sideLabel = profit == null ? "-" : profit ? "获利区" : "套牢区";
  const sideCls = profit == null ? "" : profit ? "change-up" : "change-down";
  tip.innerHTML = `
    <div class="tip-price">${escapeHtml(fmtNum(price))} 元</div>
    <div><span>占比</span><b>${escapeHtml(fmtPct(share * 100, 2))}</b></div>
    <div><span>股数</span><b>${escapeHtml(Number.isFinite(shareN) ? fmtVol(shareN) : "-")}</b></div>
    <div><span>相对收盘</span><b class="${sideCls}">${escapeHtml(sideLabel)}</b></div>`;
  tip.hidden = false;
  const wrapW = body.clientWidth || 0;
  const wrapH = body.clientHeight || 0;
  const tipW = tip.offsetWidth || 130;
  const tipH = tip.offsetHeight || 90;
  tip.style.left = `${Math.min(Math.max(4, x + 14), Math.max(4, wrapW - tipW - 4))}px`;
  tip.style.top = `${Math.min(Math.max(4, y - tipH - 10), Math.max(4, wrapH - tipH - 4))}px`;
}

/** 价轴 y → 最近筹码档；优先按五日联动价轴反算。 */
function dealChipIdxFromY(canvas, y) {
  const geom = canvas?._chipGeom;
  const { grid, total } = dealChipSeries();
  if (!geom || !total || !grid.length) return -1;
  if (y < geom.padT || y > geom.padT + geom.H) return -1;
  const pMax = geom.pMax;
  const pMin = geom.pMin;
  const pSpan = Math.max(pMax - pMin, 1e-6);
  const price = pMax - ((y - geom.padT) / geom.H) * pSpan;
  let best = -1;
  let bestDist = Infinity;
  for (let i = 0; i < grid.length; i += 1) {
    const dist = Math.abs(grid[i] - price);
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  return best;
}

function paintDealChipChart() {
  const canvas = document.getElementById("dealChipChart");
  const body = document.getElementById("dealChipBody");
  if (!canvas || !body || !dealModeIsChip() || dealMainFoldState.folded) return;
  const payload = dealChipState.data;
  const { grid, chips, total } = dealChipSeries(payload);
  if (!total) return;

  const cssW = Math.max(120, body.clientWidth || canvas.clientWidth || 640);
  const cssH = Math.max(160, body.clientHeight || canvas.clientHeight || 360);
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  const link = dealChipState.linkAxis || dealChipPriceAxisFromFiveDay();
  if (link) dealChipState.linkAxis = link;
  const padL = 52;
  const padR = 12;
  const W = Math.max(40, cssW - padL - padR);
  let padT;
  let H;
  let pMin;
  let pMax;
  let tickPrices;
  if (link && Number.isFinite(link.min) && Number.isFinite(link.max) && link.max > link.min) {
    padT = link.padT;
    H = link.H;
    pMin = link.min;
    pMax = link.max;
    tickPrices = Array.isArray(link.ticks) && link.ticks.length ? link.ticks : null;
  } else {
    padT = 10;
    H = Math.max(40, cssH - padT - 16);
    pMin = Math.min(...grid);
    pMax = Math.max(...grid);
    tickPrices = null;
  }
  if (!(H > 8) || !(pMax > pMin)) return;
  const pSpan = Math.max(pMax - pMin, 1e-6);

  const close = Number(payload.close ?? payload.stats?.close);
  const styles = getComputedStyle(document.documentElement);
  const up = styles.getPropertyValue("--up").trim() || "#ff5d6c";
  const down = styles.getPropertyValue("--down").trim() || "#3dd68c";
  const muted = styles.getPropertyValue("--muted").trim() || "#8b9bb4";
  const text = styles.getPropertyValue("--text").trim() || "#e8eef7";
  const accent = "#2ad4b8";
  const yAt = (price) => padT + ((pMax - price) / pSpan) * H;
  const globalPeakIdx = chips.indexOf(Math.max(...chips));
  const hover = dealChipState.hover;
  const binStep =
    grid.length > 1 ? Math.abs(grid[1] - grid[0]) : Math.max(pSpan / Math.max(total, 1), 0.01);
  const barH = Math.max(1, (binStep / pSpan) * H);

  // 仅统计落入五日价轴视窗内的筹码，避免窗外极值把横向比例压扁
  let maxChip = 1e-12;
  for (let i = 0; i < total; i += 1) {
    const price = grid[i];
    if (price < pMin || price > pMax) continue;
    if (chips[i] > maxChip) maxChip = chips[i];
  }

  canvas._chipGeom = {
    padT,
    padL,
    W,
    H,
    pMin,
    pMax,
    barH,
  };

  ctx.save();
  ctx.beginPath();
  ctx.rect(padL - 1, padT - 1, W + 2, H + 2);
  ctx.clip();

  for (let i = 0; i < total; i += 1) {
    const price = grid[i];
    if (price < pMin - binStep || price > pMax + binStep) continue;
    const w = (chips[i] / maxChip) * W;
    if (w <= 0.2 && i !== hover) continue;
    const y = yAt(price) - barH / 2;
    const profit = Number.isFinite(close) ? price <= close : true;
    ctx.fillStyle = profit ? up : down;
    ctx.globalAlpha = i === globalPeakIdx || i === hover ? 0.95 : 0.55;
    ctx.fillRect(padL, y, Math.max(w, i === hover ? 2 : 0), Math.max(1, barH * 0.92));
  }
  ctx.globalAlpha = 1;

  if (hover >= 0 && hover < total) {
    const price = grid[hover];
    if (price >= pMin && price <= pMax) {
      const y = yAt(price);
      const w = (chips[hover] / maxChip) * W;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + W, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeRect(padL - 1, y - barH / 2 - 1, Math.max(2, w) + 2, Math.max(1, barH * 0.92) + 2);
    }
  }

  if (Number.isFinite(close) && close >= pMin && close <= pMax) {
    const y = yAt(close);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + W, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = accent;
    ctx.font = "11px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillText(`收 ${fmtNum(close)}`, padL + 4, y - 2);
  }

  if (globalPeakIdx >= 0 && globalPeakIdx < total) {
    const peakPrice = grid[globalPeakIdx];
    if (peakPrice >= pMin && peakPrice <= pMax) {
      const y = yAt(peakPrice);
      const peakW = (chips[globalPeakIdx] / maxChip) * W;
      ctx.fillStyle = text;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(`峰 ${fmtNum(peakPrice)}`, padL + peakW + 6, y);
    }
  }
  ctx.restore();

  ctx.fillStyle = muted;
  ctx.font = "11px sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  const labels =
    tickPrices && tickPrices.length
      ? tickPrices.filter((p) => p >= pMin - 1e-9 && p <= pMax + 1e-9)
      : Array.from({ length: 6 }, (_, i) => pMax - (pSpan * i) / 5);
  for (const price of labels) {
    const y = yAt(price);
    if (y < padT - 2 || y > padT + H + 2) continue;
    ctx.fillText(fmtNum(price), padL - 6, y);
  }
}

function renderDealChipPanel() {
  const payload = dealChipState.data;
  if (dealChipState.loading && !payload) {
    setDealChipEmpty("筹码加载中…", { empty: true });
    hideDealChipTip();
    renderDealChipCards(null);
    return;
  }
  if (dealChipState.error && !payload) {
    setDealChipEmpty(dealChipState.error, { empty: true });
    hideDealChipTip();
    renderDealChipCards(null);
    return;
  }
  if (!payload) {
    setDealChipEmpty("切换到筹码分布后加载", { empty: true });
    hideDealChipTip();
    renderDealChipCards(null);
    return;
  }
  setDealChipEmpty("", { empty: false });
  renderDealChipCards(payload);
  paintDealChipChart();
  if (dealChipState.loading) {
    const meta = document.getElementById("dealChipMeta");
    if (meta && !/刷新中/.test(meta.textContent || "")) {
      meta.textContent = `${meta.textContent || ""} · 刷新中`.replace(/^ · /, "");
    }
  }
}

function setDealRefreshBtnBusy(btn, busy, label = "刷新") {
  if (!btn) return;
  if (busy) {
    if (!btn.dataset.label) btn.dataset.label = btn.textContent || label;
    btn.disabled = true;
    btn.textContent = "刷新中…";
  } else {
    btn.disabled = false;
    btn.textContent = btn.dataset.label || label;
    delete btn.dataset.label;
  }
}

function bindDealStatsRefreshBtn() {
  const statsRefresh = document.getElementById("dealStatsRefreshBtn");
  if (!statsRefresh || statsRefresh.dataset.bound === "1") return;
  statsRefresh.dataset.bound = "1";
  statsRefresh.addEventListener("click", () => {
    if (!dealModeIsStats()) return;
    setDealRefreshBtnBusy(statsRefresh, true);
    Promise.resolve(loadDealStatsPack({ refresh: true })).finally(() => {
      setDealRefreshBtnBusy(statsRefresh, false);
    });
  });
}

async function loadDealChip({ refresh = false } = {}) {
  if (!code || !dealAnalysisVisible() || !dealModeIsChip()) return;
  if (dealMainFoldState.folded) {
    // 手动刷新时先展开主区，避免折叠态静默 return
    if (!refresh) return;
    applyDealMainFold(false, { persist: true });
  }
  bindDealChipPanel();
  const refreshBtn = document.getElementById("dealChipRefreshBtn");
  if (refresh) setDealRefreshBtnBusy(refreshBtn, true);
  const gen = ++dealChipState.loadGen;
  if (dealChipState.abort) {
    try {
      dealChipState.abort.abort();
    } catch {
      /* ignore */
    }
  }
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  dealChipState.abort = controller;
  dealChipState.fetching = true;
  dealChipState.loading = true;
  dealChipState.error = "";
  // 已有数据也要立刻重绘，才能在 meta 上出现「刷新中」
  renderDealChipPanel();

  const win = dealChipWindowFromFiveDay();
  const beg = win.beg;
  const end = win.end;
  dealChipState.windowKey = `${code || ""}|${beg}|${end}|${dealChipState.decay || ""}`;
  dealChipState.linkAxis = dealChipPriceAxisFromFiveDay() || dealChipState.linkAxis;
  const qs = new URLSearchParams({
    code,
    beg,
    end,
    bins: "200",
    decay_mode: dealChipState.decay,
  });
  if (refresh) qs.set("refresh", "1");

  try {
    const opts = {};
    if (controller) opts.signal = controller.signal;
    if (refresh) opts.bypassCache = true;
    const json = await api(`/api/stocks/line-chip-v2?${qs.toString()}`, opts);
    if (gen !== dealChipState.loadGen) return;
    if (json && json.ok === false) {
      throw new Error(json.error || "筹码加载失败");
    }
    dealChipState.data = json.data || null;
    dealChipState.error = "";
  } catch (err) {
    if (gen !== dealChipState.loadGen) return;
    if (err?.name === "AbortError") return;
    dealChipState.error = String(err?.message || err || "筹码加载失败");
    if (!dealChipState.data) dealChipState.data = null;
  } finally {
    const stillCurrent = gen === dealChipState.loadGen;
    // 当前代结束才清按钮；切走 / 被取代时由 stopDealChipLoad 或下一代接手
    if (refresh && stillCurrent) setDealRefreshBtnBusy(refreshBtn, false);
    if (stillCurrent) {
      dealChipState.loading = false;
      dealChipState.fetching = false;
      if (dealChipState.abort === controller) dealChipState.abort = null;
      dealChipState.linkAxis = dealChipPriceAxisFromFiveDay() || dealChipState.linkAxis;
      renderDealChipPanel();
    }
  }
}

function bindDealChipPanel() {
  if (dealChipState.bound) {
    syncDealChipToolsUi();
    return;
  }
  dealChipState.bound = true;
  dealChipState.decay = readDealChipDecay();
  syncDealChipToolsUi();

  const decay = document.getElementById("dealChipDecay");
  if (decay) {
    decay.addEventListener("click", (ev) => {
      const btn = ev.target?.closest?.("[data-chip-decay]");
      if (!btn || !decay.contains(btn)) return;
      const next = String(btn.getAttribute("data-chip-decay") || "");
      if (!(next === "uniform" || next === "profit" || next === "cut")) return;
      if (dealChipState.decay === next) return;
      dealChipState.decay = next;
      persistDealChipDecay(next);
      dealChipState.windowKey = "";
      syncDealChipToolsUi();
      void loadDealChip({ refresh: true });
    });
  }
  const refreshBtn = document.getElementById("dealChipRefreshBtn");
  if (refreshBtn && refreshBtn.dataset.bound !== "1") {
    refreshBtn.dataset.bound = "1";
    refreshBtn.addEventListener("click", () => {
      if (!dealModeIsChip()) return;
      dealChipState.windowKey = "";
      void loadDealChip({ refresh: true });
    });
  }
  const body = document.getElementById("dealChipBody");
  if (body && typeof ResizeObserver !== "undefined") {
    dealChipState.ro = new ResizeObserver(() => {
      if (!dealModeIsChip() || dealMainFoldState.folded) return;
      // 布局变化后重算与五日价格区的像素对齐
      dealChipState.linkAxis = dealChipPriceAxisFromFiveDay() || dealChipState.linkAxis;
      if (dealChipState.data) paintDealChipChart();
    });
    dealChipState.ro.observe(body);
  }
  bindDealChipChart();
}

function bindDealChipChart() {
  const canvas = document.getElementById("dealChipChart");
  if (!canvas || dealChipState.chartBound) return;
  dealChipState.chartBound = true;

  canvas.addEventListener("mousemove", (ev) => {
    if (!dealModeIsChip() || !dealChipState.data) return;
    const rect = canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    const idx = dealChipIdxFromY(canvas, y);
    if (idx !== dealChipState.hover) {
      dealChipState.hover = idx;
      paintDealChipChart();
    }
    showDealChipTip(idx, x, y);
  });

  canvas.addEventListener("mouseleave", () => {
    if (dealChipState.hover < 0) {
      hideDealChipTip();
      return;
    }
    dealChipState.hover = -1;
    hideDealChipTip();
    paintDealChipChart();
  });
}

/**
 * 单行横向日列：整窗共用 price / volume 矩形；cells 只存每列 x/w 供 clip。
 */
function fiveDayChartLayout(availW, availH, dayCount) {
  const count = Math.max(1, dayCount);
  const pad = { top: 8, right: 8, bottom: 4, left: 8 };
  const labelH = 14;
  const innerAvailW = Math.max(40, availW - pad.left - pad.right);
  const innerAvailH = Math.max(40, availH - pad.top - pad.bottom - labelH);
  const cellW = Math.max(DEAL_FIVEDAY_MIN_CELL_W, innerAvailW / count);
  const plotY = pad.top;
  const volH = Math.max(12, Math.min(innerAvailH * 0.28, innerAvailH * DEAL_FIVEDAY_VOL_RATIO + 10));
  const priceH = Math.max(20, innerAvailH - volH - 4);
  const price = { x: pad.left, y: plotY, w: innerAvailW, h: priceH };
  const volume = { x: pad.left, y: plotY + priceH + 4, w: innerAvailW, h: volH };
  const cells = [];
  for (let i = 0; i < count; i += 1) {
    const x = pad.left + i * cellW;
    cells.push({
      dayIdx: i,
      col: i,
      row: 0,
      x,
      y: plotY,
      w: cellW,
      h: priceH + volH + 4 + labelH,
      price: { x, y: price.y, w: cellW, h: price.h },
      volume: { x, y: volume.y, w: cellW, h: volume.h },
      labelY: plotY + priceH + volH + 4 + labelH - 2,
    });
  }
  return { pad, cols: count, rows: 1, cellW, cellH: priceH + volH + 4 + labelH, price, volume, cells };
}

/** 五日画布贴合 body 视口 */
function reserveDealFiveDayBodySize() {
  const panel = document.getElementById("dealFiveDayPanel");
  const body = document.getElementById("dealFiveDayBody");
  if (!body) return null;
  const center = document.querySelector(".deal-analysis-center");
  if (body.style.height) body.style.height = "";
  if (body.style.maxHeight) body.style.maxHeight = "";
  const headH = panel?.querySelector(".deal-side-panel-head")?.offsetHeight || 36;
  const panelH = Math.max(
    160,
    panel?.clientHeight || center?.clientHeight || 640,
  );
  const cssH = Math.max(
    120,
    Math.floor(body.clientHeight || panelH - headH - 14),
  );
  const cssW = Math.max(
    200,
    Math.floor(body.clientWidth || panel?.clientWidth || center?.clientWidth || 320),
  );
  return { cssW, cssH };
}

/** clamp viewStart/viewSize；可选择是否贴右（首次加载） */
function clampDealFiveDayViewport({ stickRight = false } = {}) {
  const total = dealFiveDayTotalDays();
  const size = dealFiveDayViewSize();
  dealFiveDayState.viewSize = size;
  if (total <= 0) {
    dealFiveDayState.viewStart = 0;
    return;
  }
  let start = Math.round(Number(dealFiveDayState.viewStart) || 0);
  if (stickRight) start = Math.max(0, total - size);
  start = Math.max(0, Math.min(start, Math.max(0, total - size)));
  dealFiveDayState.viewStart = start;
}

function dealFiveDayVisibleDayList() {
  const days = Array.isArray(dealFiveDayState.days) ? dealFiveDayState.days : [];
  clampDealFiveDayViewport();
  const start = dealFiveDayState.viewStart;
  const size = dealFiveDayViewSize();
  return days.slice(start, start + size);
}

function setDealFiveDayViewStart(nextStart, { render = true } = {}) {
  const total = dealFiveDayTotalDays();
  const size = Math.max(1, Math.min(total || 1, dealFiveDayViewSize()));
  const maxStart = Math.max(0, total - size);
  const start = Math.max(0, Math.min(Math.round(nextStart), maxStart));
  if (start === dealFiveDayState.viewStart && dealFiveDayState._plot) {
    syncDealFiveDayZoomButtons();
    return start;
  }
  dealFiveDayState.viewStart = start;
  dealFiveDayState.hoverIndex = null;
  syncDealFiveDayZoomButtons();
  if (render) {
    renderDealFiveDayMeta();
    paintDealFiveDayChart();
  }
  return start;
}

/**
 * 缩放可见日数：deltaSize>0 显示更多日，<0 放大单日。
 * 以可见窗比例 anchorRatio 为锚点保持关注日大致居中。
 */
function zoomDealFiveDayViewport(anchorRatio, deltaSize, { render = true } = {}) {
  const total = dealFiveDayTotalDays();
  if (total <= 1) return false;
  clampDealFiveDayViewport();
  const size = dealFiveDayViewSize();
  const start = dealFiveDayState.viewStart;
  const maxSize = dealFiveDayMaxViewSize();
  const nextSize = Math.max(1, Math.min(maxSize, size + Math.round(deltaSize || 0)));
  if (nextSize === size) {
    syncDealFiveDayZoomButtons();
    if (deltaSize > 0 && size >= total) {
      // 已展示全部已加载交易日：继续拉更早的数据
      return extendDealFiveDay(size + Math.max(1, Math.round(deltaSize || 0)));
    }
    return false;
  }
  dealFiveDayState.viewSize = nextSize;
  const ratio = Math.min(1, Math.max(0, Number(anchorRatio) || 0.5));
  const anchorIndex = start + ratio * size;
  let nextStart = Math.round(anchorIndex - ratio * nextSize);
  nextStart = Math.max(0, Math.min(nextStart, total - nextSize));
  dealFiveDayState.viewStart = nextStart;
  dealFiveDayState.hoverIndex = null;
  syncDealFiveDayZoomButtons();
  if (render) {
    renderDealFiveDayMeta();
    paintDealFiveDayChart();
  }
  return true;
}

/** 已加载窗口顶到头时补拉更早的交易日；``revealSize`` 为补拉后希望展开的可见日数 */
function extendDealFiveDay(revealSize = 0) {
  // 日线选区模式：区间已定，不再向更早扩窗
  if (dealFiveDayState.rangeStart && dealFiveDayState.rangeEnd) return false;
  const total = dealFiveDayTotalDays();
  if (!total || total >= DEAL_FIVEDAY_LOAD_MAX || dealFiveDayState.loading) return false;
  const target = Math.min(DEAL_FIVEDAY_LOAD_MAX, total + DEAL_FIVEDAY_LOAD_STEP);
  if (target <= total) return false;
  void loadDealFiveDay({ extend: true, days: target, revealSize });
  return true;
}

function syncDealFiveDayZoomButtons() {
  const total = dealFiveDayTotalDays();
  const size = dealFiveDayViewSize();
  const maxSize = dealFiveDayMaxViewSize();
  const canShowMore = size < maxSize;
  const ranged = Boolean(dealFiveDayState.rangeStart && dealFiveDayState.rangeEnd);
  const canLoadMore =
    !ranged &&
    size >= total &&
    total > 0 &&
    total < DEAL_FIVEDAY_LOAD_MAX &&
    !dealFiveDayState.loading;
  const outBtn = document.getElementById("dealFiveDayZoomOutBtn");
  const inBtn = document.getElementById("dealFiveDayZoomInBtn");
  // out = 更多日；in = 更少日（放大单日）
  if (outBtn) outBtn.disabled = !total || (!canShowMore && !canLoadMore);
  if (inBtn) inBtn.disabled = !total || size <= 1;
}

function renderDealFiveDayMeta() {
  const meta = document.getElementById("dealFiveDayMeta");
  if (!meta) return;
  const items = Array.isArray(dealFiveDayState.items) ? dealFiveDayState.items : [];
  const days = Array.isArray(dealFiveDayState.days) ? dealFiveDayState.days : [];
  const visible = Math.min(dealFiveDayViewSize(), days.length || 0);
  const busy = dealFiveDayState.loading
    ? dealFiveDayState.extending && items.length
      ? "载入更多…"
      : "加载中"
    : "";
  const ranged =
    dealFiveDayState.rangeStart && dealFiveDayState.rangeEnd
      ? `选区 ${dealFiveDayState.rangeStart}~${dealFiveDayState.rangeEnd}`
      : "";
  const trunc = dealFiveDayState.truncated ? `截断≤${DEAL_FIVEDAY_LOAD_MAX}日` : "";
  meta.textContent = [
    busy,
    ranged,
    trunc,
    dealFiveDayState.source || "",
    days.length
      ? `${days.length}日·可见${Math.max(1, visible)}`
      : items.length
        ? "分时"
        : "",
    items.length ? `${items.length}点` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

function paintDealFiveDayChart() {
  const body = document.getElementById("dealFiveDayBody");
  const dom = ensureDealFiveDayChartDom(body);
  if (!dom?.canvas || !dom.wrap || !body) return;

  clampDealFiveDayViewport();
  const visibleDays = dealFiveDayVisibleDayList();
  const model = fiveDayPlotModel(dealFiveDayState.items, visibleDays);
  const { points, dayList, slotsPerDay, basePrice } = model;
  const dpr = window.devicePixelRatio || 1;

  const fitted = reserveDealFiveDayBodySize() || { cssW: 320, cssH: 200 };
  const cssW = fitted.cssW;
  const cssH = fitted.cssH;
  if (dom.wrap.style.width !== `${cssW}px`) dom.wrap.style.width = `${cssW}px`;
  if (dom.wrap.style.height !== `${cssH}px`) dom.wrap.style.height = `${cssH}px`;
  // 记录布局尺寸，供来回切换时跳过无意义重绘
  if (body.clientWidth > 0 && body.clientHeight > 0) {
    dealSurfacePaint.fiveW = Math.round(body.clientWidth);
    dealSurfacePaint.fiveH = Math.round(body.clientHeight);
  }
  dom.canvas.width = Math.floor(cssW * dpr);
  dom.canvas.height = Math.floor(cssH * dpr);
  const ctx = dom.canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const colors = chartColors();
  paintChartFrame(ctx, cssW, cssH, colors);

  if (!points.length || !dayList.length) {
    if (dom.empty) {
      dom.empty.textContent = "暂无五日成交";
      dom.empty.classList.remove("hidden");
    }
    setDealFiveDayHover(null);
    dealFiveDayState._plot = null;
    syncDealFiveDayZoomButtons();
    return;
  }
  if (dom.empty) dom.empty.classList.add("hidden");

  const layout = fiveDayChartLayout(cssW, cssH, dayList.length);
  const sharedPrice = layout.price;
  const sharedVolume = layout.volume;
  const activeDay = ticksViewDay();

  // 可见窗共用价轴 / 量轴：外层可读跨日高低
  const allPrices = [];
  const allAvgs = [];
  const dayBases = [];
  let sharedMaxVol = 1;
  for (const row of points) {
    const p = Number(row.price);
    if (Number.isFinite(p)) allPrices.push(p);
    const avg = Number(row.avg_price);
    if (Number.isFinite(avg) && avg > 0) allAvgs.push(avg);
    const b = Number(row.base_price);
    if (Number.isFinite(b) && b > 0) dayBases.push(b);
    const v = Number(row.volume ?? row.volume_lots) || 0;
    if (v > sharedMaxVol) sharedMaxVol = v;
  }
  if (Number.isFinite(basePrice) && basePrice > 0) dayBases.push(basePrice);
  const scaleInputs = allPrices.length
    ? allPrices.concat(allAvgs.length ? allAvgs : allPrices, dayBases)
    : dayBases.slice();
  let minP = scaleInputs.length ? Math.min(...scaleInputs) : null;
  let maxP = scaleInputs.length ? Math.max(...scaleInputs) : null;
  const scale = buildPriceScale(minP, maxP, {
    tickCount: priceScaleTickCount(sharedPrice.h),
    padRatio: 0.02,
    center: null,
  });
  const yAt = (p) =>
    sharedPrice.y + ((scale.max - p) / (scale.max - scale.min || 1)) * sharedPrice.h;

  const dayBoundaryXs = layout.cells.map((c) => c.x).concat(sharedPrice.x + sharedPrice.w);
  const yTicks = (scale.ticks || []).map(yAt);
  drawGrid(ctx, sharedPrice, yTicks, dayBoundaryXs, colors);
  drawGrid(ctx, sharedVolume, [sharedVolume.y, sharedVolume.y + sharedVolume.h], dayBoundaryXs, colors);

  // 日界竖线（首尾外框略淡）
  ctx.save();
  ctx.strokeStyle = "rgba(42, 212, 184, 0.22)";
  ctx.lineWidth = 1;
  for (let i = 1; i < dayBoundaryXs.length - 1; i += 1) {
    const x = dayBoundaryXs[i] + 0.5;
    ctx.beginPath();
    ctx.moveTo(x, sharedPrice.y);
    ctx.lineTo(x, sharedVolume.y + sharedVolume.h);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(42, 212, 184, 0.14)";
  ctx.strokeRect(
    sharedPrice.x + 0.5,
    sharedPrice.y + 0.5,
    sharedPrice.w - 1,
    sharedVolume.y + sharedVolume.h - sharedPrice.y - 1,
  );
  ctx.restore();

  const dayScales = [];
  const dayPoints = dayList.map(() => []);
  for (const point of points) {
    const bucket = dayPoints[point.dayIdx];
    if (bucket) bucket.push(point);
  }
  const labelStep = Math.max(
    1,
    Math.ceil(DEAL_FIVEDAY_LABEL_GAP / Math.max(1, layout.cellW)),
  );
  let prevDayClose = null;
  for (let dayIdx = 0; dayIdx < dayList.length; dayIdx += 1) {
    const cell = layout.cells[dayIdx];
    if (!cell) continue;
    const { price, volume } = cell;
    const dayPts = dayPoints[dayIdx] || [];
    let dayBase = null;
    for (const row of dayPts) {
      const b = Number(row?.base_price);
      if (Number.isFinite(b) && b > 0) {
        dayBase = b;
        break;
      }
    }
    if (dayBase == null && Number.isFinite(basePrice) && basePrice > 0) dayBase = basePrice;
    dayScales[dayIdx] = { dayBase, scale, yAt, cell };

    const dayClose =
      Array.isArray(dayPts) && dayPts.length ? Number(dayPts[dayPts.length - 1].price) : null;
    // 除权除息日：前收与上一日收盘相差过大，画出来就是“垂直断档”，标出来避免误读
    const exRight =
      prevDayClose != null &&
      Number.isFinite(dayClose) &&
      Number.isFinite(dayBase) &&
      prevDayClose > 0 &&
      Math.abs(dayBase - prevDayClose) / prevDayClose > DEAL_FIVEDAY_EXRIGHT_GAP;
    if (exRight && cell.w >= 24) {
      ctx.save();
      ctx.font = '9px "JetBrains Mono", Consolas, monospace';
      ctx.fillStyle = colors.muted;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("除权", cell.x + 2, sharedPrice.y + 2);
      ctx.restore();
    }
    prevDayClose = dayClose;

    if (dayList[dayIdx] === activeDay) {
      ctx.save();
      ctx.fillStyle = "rgba(42, 212, 184, 0.07)";
      ctx.fillRect(cell.x, sharedPrice.y, cell.w, sharedVolume.y + sharedVolume.h - sharedPrice.y);
      ctx.restore();
    }

    if (Number.isFinite(dayBase)) {
      const y = yAt(dayBase);
      ctx.save();
      ctx.strokeStyle = colors.ref;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(price.x, y);
      ctx.lineTo(price.x + price.w, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    const barW = Math.max(1, Math.min(3, (price.w / Math.max(1, slotsPerDay)) * 0.85));
    const xAtLocal = (localSlot) =>
      price.x + ((localSlot + 0.5) / Math.max(1, slotsPerDay)) * price.w;

    for (const row of dayPts) {
      const v = Number(row.volume ?? row.volume_lots) || 0;
      if (!(v > 0)) continue;
      const localSlot = Number(row.slot) - dayIdx * slotsPerDay;
      const h = (v / sharedMaxVol) * volume.h;
      const x = xAtLocal(localSlot) - barW / 2;
      const cur = Number(row.price);
      const prev = Number(row.prevPrice);
      const up = Number.isFinite(prev) ? cur >= prev : true;
      ctx.fillStyle = up ? colors.upSoft : colors.downSoft;
      ctx.fillRect(x, volume.y + volume.h - h, barW, h);
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(price.x, price.y, price.w, price.h);
    ctx.clip();

    ctx.beginPath();
    let startedAvg = false;
    for (const row of dayPts) {
      const avg = Number(row.avg_price);
      if (!Number.isFinite(avg) || avg <= 0) continue;
      const localSlot = Number(row.slot) - dayIdx * slotsPerDay;
      const x = xAtLocal(localSlot);
      const y = yAt(avg);
      if (!startedAvg) {
        ctx.moveTo(x, y);
        startedAvg = true;
      } else ctx.lineTo(x, y);
    }
    if (startedAvg) {
      ctx.strokeStyle = colors.avg;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    ctx.beginPath();
    let startedPrice = false;
    let firstX = null;
    let lastX = null;
    for (const row of dayPts) {
      const p = Number(row.price);
      if (!Number.isFinite(p)) continue;
      const localSlot = Number(row.slot) - dayIdx * slotsPerDay;
      const x = xAtLocal(localSlot);
      const y = yAt(p);
      if (!startedPrice) {
        ctx.moveTo(x, y);
        startedPrice = true;
        firstX = x;
      } else ctx.lineTo(x, y);
      lastX = x;
    }
    if (startedPrice) {
      ctx.strokeStyle = colors.accent;
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.beginPath();
      startedPrice = false;
      for (const row of dayPts) {
        const p = Number(row.price);
        if (!Number.isFinite(p)) continue;
        const localSlot = Number(row.slot) - dayIdx * slotsPerDay;
        const x = xAtLocal(localSlot);
        const y = yAt(p);
        if (!startedPrice) {
          ctx.moveTo(x, y);
          startedPrice = true;
        } else ctx.lineTo(x, y);
      }
      ctx.lineTo(lastX, price.y + price.h);
      ctx.lineTo(firstX, price.y + price.h);
      ctx.closePath();
      const gradient = ctx.createLinearGradient(0, price.y, 0, price.y + price.h);
      gradient.addColorStop(0, "rgba(42, 212, 184, 0.14)");
      gradient.addColorStop(1, "rgba(42, 212, 184, 0)");
      ctx.fillStyle = gradient;
      ctx.fill();
    }
    ctx.restore();

    // 日列很密时隔几日标一次日期，始终从最新一日往回标
    if ((dayList.length - 1 - dayIdx) % labelStep === 0) {
      ctx.save();
      ctx.font = '10px "JetBrains Mono", Consolas, monospace';
      ctx.fillStyle = colors.muted;
      ctx.textBaseline = "bottom";
      ctx.textAlign = "center";
      ctx.fillText(fiveDayDateLabel(dayList[dayIdx]), cell.x + cell.w / 2, cell.labelY);
      ctx.restore();
    }
  }

  const hoverIdx = dealFiveDayState.hoverIndex;
  if (hoverIdx != null && points[hoverIdx]) {
    const pt = points[hoverIdx];
    const ds = dayScales[pt.dayIdx];
    if (ds?.cell) {
      const { price, volume } = ds.cell;
      const localSlot = Number(pt.slot) - pt.dayIdx * slotsPerDay;
      const x = price.x + ((localSlot + 0.5) / Math.max(1, slotsPerDay)) * price.w;
      const y = ds.yAt(Number(pt.price));
      ctx.save();
      ctx.strokeStyle = colors.cross;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(x, sharedPrice.y);
      ctx.lineTo(x, sharedVolume.y + sharedVolume.h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(sharedPrice.x, y);
      ctx.lineTo(sharedPrice.x + sharedPrice.w, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = colors.accent;
      ctx.beginPath();
      ctx.arc(x, y, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      setDealFiveDayHover(pt, ds.dayBase ?? basePrice);
    } else {
      setDealFiveDayHover(null);
    }
  } else {
    setDealFiveDayHover(null);
  }

  dealFiveDayState._plot = {
    model,
    layout,
    cssW,
    cssH,
    slotsPerDay,
    dayScales,
    basePrice,
    scale,
    sharedMaxVol,
  };
  syncDealFiveDayZoomButtons();
  // 筹码分布：价轴像素对齐 + 取数窗跟随可见日
  syncDealChipLinkFromFiveDay();
}

function dealFiveDayAnchorRatioAtClient(clientX, clientY) {
  const body = document.getElementById("dealFiveDayBody");
  const canvas = body?.querySelector?.("#dealFiveDayChart");
  const plot = dealFiveDayState._plot;
  const cells = plot?.layout?.cells;
  if (!canvas || !cells?.length) return 0.5;
  const rect = canvas.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  for (let i = 0; i < cells.length; i += 1) {
    const cell = cells[i];
    if (x >= cell.x && x <= cell.x + cell.w && y >= cell.y && y <= cell.y + cell.h) {
      return (i + 0.5) / cells.length;
    }
  }
  return 0.5;
}

function dealFiveDayIndexAtClient(clientX, clientY) {
  const body = document.getElementById("dealFiveDayBody");
  const canvas = body?.querySelector?.("#dealFiveDayChart");
  const plot = dealFiveDayState._plot;
  if (!canvas || !plot?.layout?.cells?.length || !plot.model?.points?.length) return null;
  const rect = canvas.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  const cells = plot.layout.cells;
  const slotsPerDay = Math.max(1, plot.slotsPerDay || DEAL_FIVEDAY_SLOTS);
  let cellIdx = -1;
  for (let i = 0; i < cells.length; i += 1) {
    const cell = cells[i];
    if (x >= cell.x && x <= cell.x + cell.w && y >= cell.y && y <= cell.y + cell.h) {
      cellIdx = i;
      break;
    }
  }
  if (cellIdx < 0) return null;
  const cell = cells[cellIdx];
  const price = cell.price;
  if (!(price.w > 0)) return null;
  const localSlot = Math.floor(((x - price.x) / price.w) * slotsPerDay);
  const points = plot.model.points;
  let best = null;
  let bestDist = Infinity;
  for (let i = 0; i < points.length; i += 1) {
    if (points[i].dayIdx !== cellIdx) continue;
    const dist = Math.abs(Number(points[i].slot) - cellIdx * slotsPerDay - localSlot);
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  return best;
}

function renderDealFiveDayPanel() {
  const body = document.getElementById("dealFiveDayBody");
  if (!body) return;
  const items = Array.isArray(dealFiveDayState.items) ? dealFiveDayState.items : [];
  renderDealFiveDayMeta();
  syncDealFiveDayZoomButtons();
  if (dealFiveDayState.loading && !items.length) {
    body.dataset.chartReady = "";
    reserveDealFiveDayBodySize();
    body.innerHTML = `<p class="muted deal-fiveday-placeholder">正在加载五日成交…</p>`;
    return;
  }
  if (dealFiveDayState.error && !items.length) {
    body.dataset.chartReady = "";
    reserveDealFiveDayBodySize();
    body.innerHTML = `<p class="muted deal-fiveday-placeholder">${escapeHtml(dealFiveDayState.error)}</p>`;
    return;
  }
  if (!items.length) {
    body.dataset.chartReady = "";
    reserveDealFiveDayBodySize();
    body.innerHTML = `<p class="muted deal-fiveday-placeholder">暂无五日成交</p>`;
    return;
  }
  ensureDealFiveDayChartDom(body);
  paintDealFiveDayChart();
}

function bindDealFiveDayPanel() {
  const btn = document.getElementById("dealFiveDayRefreshBtn");
  if (btn && btn.dataset.bound !== "1") {
    btn.dataset.bound = "1";
    btn.addEventListener("click", () => {
      void loadDealFiveDay({ force: true });
    });
  }
  const zoomOutBtn = document.getElementById("dealFiveDayZoomOutBtn");
  if (zoomOutBtn && zoomOutBtn.dataset.bound !== "1") {
    zoomOutBtn.dataset.bound = "1";
    zoomOutBtn.addEventListener("click", () => {
      // 显示更多交易日
      zoomDealFiveDayViewport(0.5, 1);
    });
  }
  const zoomInBtn = document.getElementById("dealFiveDayZoomInBtn");
  if (zoomInBtn && zoomInBtn.dataset.bound !== "1") {
    zoomInBtn.dataset.bound = "1";
    zoomInBtn.addEventListener("click", () => {
      // 放大单日分时
      zoomDealFiveDayViewport(0.5, -1);
    });
  }
  const modeToggle = document.getElementById("dealModeToggle");
  if (modeToggle && modeToggle.dataset.bound !== "1") {
    modeToggle.dataset.bound = "1";
    modeToggle.addEventListener("click", (ev) => {
      const btn = ev.target?.closest?.("[data-deal-mode]");
      if (!btn || !modeToggle.contains(btn)) return;
      applyDealMode(btn.getAttribute("data-deal-mode"), { persist: true });
    });
    // 仅恢复按钮态；真正激活由 mount / boot 负责，避免首次进入叠两次轮询+重绘
    dealModeState.mode = normalizeDealMode(readDealMode());
    syncDealModeToggleUi();
  }
  const foldBtn = document.getElementById("dealMainFoldBtn");
  if (foldBtn && foldBtn.dataset.bound !== "1") {
    foldBtn.dataset.bound = "1";
    foldBtn.addEventListener("click", () => {
      applyDealMainFold(!dealMainFoldState.folded, { persist: true });
    });
    applyDealMainFold(readDealMainFolded());
  }
  bindDealStatsRefreshBtn();

  const body = document.getElementById("dealFiveDayBody");
  if (!body || dealFiveDayState.bound) return;
  dealFiveDayState.bound = true;

  body.addEventListener(
    "wheel",
    (ev) => {
      if (!dealFiveDayState.items.length) return;
      const absX = Math.abs(ev.deltaX || 0);
      const absY = Math.abs(ev.deltaY || 0);
      // 触控板横滑 / Shift+滚轮：平移
      if (absX > absY || ev.shiftKey) {
        ev.preventDefault();
        const delta = absX > absY ? ev.deltaX : ev.deltaY;
        const step = delta > 0 ? 1 : delta < 0 ? -1 : 0;
        if (!step) return;
        setDealFiveDayViewStart(dealFiveDayState.viewStart + step);
        return;
      }
      // Ctrl/Meta+滚轮：缩放可见日数
      if (ev.ctrlKey || ev.metaKey) {
        ev.preventDefault();
        const deltaSize = ev.deltaY > 0 ? 1 : ev.deltaY < 0 ? -1 : 0;
        if (!deltaSize) return;
        zoomDealFiveDayViewport(dealFiveDayAnchorRatioAtClient(ev.clientX, ev.clientY), deltaSize);
      }
    },
    { passive: false },
  );

  body.addEventListener("pointerdown", (ev) => {
    if (!dealFiveDayState.items.length) return;
    if (ev.button != null && ev.button !== 0) return;
    const plot = dealFiveDayState._plot;
    const cellW = Math.max(DEAL_FIVEDAY_MIN_CELL_W, Number(plot?.layout?.cellW) || 80);
    dealFiveDayState.drag = {
      pointerId: ev.pointerId,
      startX: ev.clientX,
      originStart: dealFiveDayState.viewStart,
      cellW,
      moved: false,
    };
    try {
      body.setPointerCapture(ev.pointerId);
    } catch {
      /* ignore */
    }
  });
  body.addEventListener("pointermove", (ev) => {
    const drag = dealFiveDayState.drag;
    if (drag && drag.pointerId === ev.pointerId) {
      const dx = ev.clientX - drag.startX;
      if (Math.abs(dx) > 4) {
        drag.moved = true;
        body.classList.add("is-panning");
      }
      if (drag.moved) {
        // 向右拖 = 看更早的日子
        const dayDelta = Math.round(-dx / drag.cellW);
        setDealFiveDayViewStart(drag.originStart + dayDelta);
        return;
      }
    }
    if (!dealFiveDayState.items.length) return;
    if (dealFiveDayState.drag?.moved) return;
    const idx = dealFiveDayIndexAtClient(ev.clientX, ev.clientY);
    if (idx === dealFiveDayState.hoverIndex) return;
    dealFiveDayState.hoverIndex = idx;
    paintDealFiveDayChart();
  });
  const endDrag = (ev) => {
    const drag = dealFiveDayState.drag;
    if (!drag || (ev.pointerId != null && drag.pointerId !== ev.pointerId)) return;
    const moved = drag.moved;
    dealFiveDayState.drag = null;
    body.classList.remove("is-panning");
    try {
      body.releasePointerCapture(drag.pointerId);
    } catch {
      /* ignore */
    }
    if (moved) {
      // 拖拽结束不触发 click 切日
      dealFiveDayState._suppressClick = true;
      window.setTimeout(() => {
        dealFiveDayState._suppressClick = false;
      }, 0);
    }
  };
  body.addEventListener("pointerup", endDrag);
  body.addEventListener("pointercancel", endDrag);

  body.addEventListener("mouseleave", () => {
    if (dealFiveDayState.drag) return;
    if (dealFiveDayState.hoverIndex == null) return;
    dealFiveDayState.hoverIndex = null;
    paintDealFiveDayChart();
  });
  body.addEventListener("click", (ev) => {
    if (dealFiveDayState._suppressClick) return;
    // 日线表面下五日只看区间分钟线，不联动切分时日
    if (isDealTicksDaySurface()) return;
    const idx = dealFiveDayIndexAtClient(ev.clientX, ev.clientY);
    const point = idx != null ? dealFiveDayState._plot?.model?.points?.[idx] : null;
    const day = String(point?.day || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
    if (ticksViewDay() === day) {
      void applyTicksViewDay(cnSessionDay());
    } else {
      void applyTicksViewDay(day);
    }
  });
  if (typeof ResizeObserver !== "undefined") {
    let roTimer = 0;
    dealFiveDayState.ro = new ResizeObserver(() => {
      if (!dealAnalysisVisible() || !dealFiveDayState.items.length) return;
      if (roTimer) window.clearTimeout(roTimer);
      // 尺寸抖动合并；真正绘制走 scheduleDealFiveDayPaint，与切 tab 补画共用一帧
      roTimer = window.setTimeout(() => {
        roTimer = 0;
        scheduleDealFiveDayPaint();
      }, 50);
    });
    const center = document.querySelector(".deal-analysis-center");
    const fivePanel = document.getElementById("dealFiveDayPanel");
    if (center) dealFiveDayState.ro.observe(center);
    if (fivePanel) dealFiveDayState.ro.observe(fivePanel);
  }
}

async function loadDealFiveDay({
  force = false,
  extend = false,
  days = 0,
  revealSize = 0,
  start = "",
  end = "",
  clearRange = false,
} = {}) {
  if (!code || !dealAnalysisVisible()) return;
  const prevTotal = dealFiveDayTotalDays();
  const prevSize = dealFiveDayViewSize();
  const wasRight = !prevTotal || dealFiveDayState.viewStart + prevSize >= prevTotal;
  const sameStock = dealFiveDayState.code === code;

  if (clearRange) {
    dealFiveDayState.rangeStart = "";
    dealFiveDayState.rangeEnd = "";
    dealFiveDayState.truncated = false;
  }

  let rangeStart = String(start || "").slice(0, 10);
  let rangeEnd = String(end || "").slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(rangeStart) && /^\d{4}-\d{2}-\d{2}$/.test(rangeEnd)) {
    if (rangeStart > rangeEnd) {
      const tmp = rangeStart;
      rangeStart = rangeEnd;
      rangeEnd = tmp;
    }
    dealFiveDayState.rangeStart = rangeStart;
    dealFiveDayState.rangeEnd = rangeEnd;
  }

  const ranged = Boolean(dealFiveDayState.rangeStart && dealFiveDayState.rangeEnd);
  if (ranged && extend) return;

  if (ranged) {
    const rs = dealFiveDayState.rangeStart;
    const re = dealFiveDayState.rangeEnd;
    const loadedDays = Array.isArray(dealFiveDayState.days) ? dealFiveDayState.days : [];
    const loadedLo = String(loadedDays[0] || "").slice(0, 10);
    const loadedHi = String(loadedDays[loadedDays.length - 1] || "").slice(0, 10);
    const rangeLoaded = loadedLo === rs && loadedHi === re;
    if (
      !force &&
      sameStock &&
      rangeLoaded &&
      (dealFiveDayState.items || []).length &&
      !dealFiveDayState.loading
    ) {
      renderDealFiveDayPanel();
      syncDealTicksSurfaceUi();
      return;
    }
    const gen = ++dealFiveDayState.loadGen;
    dealFiveDayState.code = code;
    dealFiveDayState.loading = true;
    dealFiveDayState.extending = false;
    dealFiveDayState.error = "";
    dealFiveDayState.hoverIndex = null;
    renderDealFiveDayPanel();
    syncDealTicksSurfaceUi();
    try {
      const qs = new URLSearchParams({ code, start: rs, end: re });
      if (force) qs.set("refresh", "1");
      const json = await api(`/api/stocks/intraday?${qs.toString()}`);
      if (gen !== dealFiveDayState.loadGen) return;
      const data = json.data || {};
      dealFiveDayState.items = Array.isArray(data.trends) ? data.trends : [];
      dealFiveDayState.days = Array.isArray(data.days) ? data.days : [];
      dealFiveDayState.source = String(data.source || "");
      dealFiveDayState.truncated = Boolean(data.truncated);
      const total = dealFiveDayTotalDays();
      dealFiveDayState.loadDays = total;
      dealFiveDayState.viewSize = Math.max(1, total || 1);
      dealFiveDayState.viewStart = 0;
      clampDealFiveDayViewport({ stickRight: false });
      dealFiveDayState.loading = false;
      dealFiveDayState.error = "";
      renderDealFiveDayPanel();
      syncDealTicksSurfaceUi();
    } catch (err) {
      if (gen !== dealFiveDayState.loadGen) return;
      dealFiveDayState.loading = false;
      dealFiveDayState.error = String(err?.message || err || "区间分钟线加载失败");
      renderDealFiveDayPanel();
      syncDealTicksSurfaceUi();
    }
    return;
  }

  const requested = Math.round(
    Number(days) ||
      (sameStock ? Number(dealFiveDayState.loadDays) : 0) ||
      DEAL_FIVEDAY_LOAD_DAYS,
  );
  const target = Math.max(
    DEAL_FIVEDAY_LOAD_DAYS,
    Math.min(DEAL_FIVEDAY_LOAD_MAX, requested),
  );
  // 同股已有足量缓存：切回成交分析只重画，不重拉/不清屏
  if (
    !force &&
    !extend &&
    sameStock &&
    (dealFiveDayState.items || []).length &&
    Number(dealFiveDayState.loadDays) >= target &&
    !dealFiveDayState.loading
  ) {
    if (revealSize > 0) {
      dealFiveDayState.viewSize = Math.max(dealFiveDayViewSize(), Math.round(revealSize));
      clampDealFiveDayViewport({ stickRight: wasRight });
    }
    renderDealFiveDayPanel();
    syncDealTicksSurfaceUi();
    return;
  }
  const gen = ++dealFiveDayState.loadGen;
  dealFiveDayState.code = code;
  dealFiveDayState.loading = true;
  dealFiveDayState.extending = Boolean(extend && prevTotal);
  dealFiveDayState.error = "";
  dealFiveDayState.truncated = false;
  if (!dealFiveDayState.extending) dealFiveDayState.hoverIndex = null;
  dealFiveDayState.loadDays = target;
  renderDealFiveDayPanel();
  syncDealTicksSurfaceUi();
  try {
    const qs = new URLSearchParams({
      code,
      days: String(target),
    });
    if (force) qs.set("refresh", "1");
    const json = await api(`/api/stocks/intraday?${qs.toString()}`);
    if (gen !== dealFiveDayState.loadGen) return;
    const data = json.data || {};
    dealFiveDayState.items = Array.isArray(data.trends) ? data.trends : [];
    dealFiveDayState.days = Array.isArray(data.days) ? data.days : [];
    dealFiveDayState.source = String(data.source || "");
    dealFiveDayState.truncated = Boolean(data.truncated);
    const total = dealFiveDayTotalDays();
    if (dealFiveDayState.extending && prevTotal && total > prevTotal) {
      // 补拉的是更早的交易日（数组左侧），平移下标保持原视口
      dealFiveDayState.viewStart += total - prevTotal;
    }
    if (!Number.isFinite(dealFiveDayState.viewSize) || dealFiveDayState.viewSize < 1) {
      dealFiveDayState.viewSize = DEAL_FIVEDAY_DEFAULT_VIEW;
    }
    if (revealSize > 0) {
      dealFiveDayState.viewSize = Math.max(dealFiveDayViewSize(), Math.round(revealSize));
    }
    clampDealFiveDayViewport({ stickRight: !dealFiveDayState.extending || wasRight });
    dealFiveDayState.loading = false;
    dealFiveDayState.extending = false;
    dealFiveDayState.error = "";
    renderDealFiveDayPanel();
    syncDealTicksSurfaceUi();
  } catch (err) {
    if (gen !== dealFiveDayState.loadGen) return;
    dealFiveDayState.loading = false;
    dealFiveDayState.extending = false;
    dealFiveDayState.error = String(err?.message || err || "五日成交加载失败");
    renderDealFiveDayPanel();
    syncDealTicksSurfaceUi();
  }
}

function dealAnalysisVisible() {
  return activeMainPanel === "judgment" && judgmentSubTab === "deal";
}

/* ---------- 成交分析 · 实时卡：分时 ↔ 日线 ---------- */

function readDealTicksSurface() {
  try {
    const raw = String(localStorage.getItem(DEAL_TICKS_SURFACE_KEY) || "").trim();
    if (DEAL_TICKS_SURFACES.has(raw)) return raw;
  } catch {
    /* ignore */
  }
  return "live";
}

function writeDealTicksSurface(mode) {
  try {
    localStorage.setItem(DEAL_TICKS_SURFACE_KEY, mode);
  } catch {
    /* ignore */
  }
}

function isDealTicksDaySurface() {
  return dealAnalysisVisible() && dealTicksSurfaceState.mode === "day";
}

function dealDayViewWindow() {
  const all = dealTicksSurfaceState.allItems || [];
  const total = all.length;
  let size = Number(dealTicksSurfaceState.viewSize) || 0;
  if (size <= 0 || size >= total) size = total;
  const maxStart = Math.max(0, total - size);
  const start = Math.min(Math.max(0, Number(dealTicksSurfaceState.viewStart) || 0), maxStart);
  return {
    all,
    total,
    size,
    maxStart,
    start,
    items: total ? all.slice(start, start + size) : [],
  };
}

function syncDealDayScrollBar() {
  const bar = els.ticksChartScrollBar;
  const wrap = els.ticksChartAxisScroll;
  if (!bar) return;
  const { maxStart, start, total, size } = dealDayViewWindow();
  const canScroll = total > size && maxStart > 0;
  if (wrap) {
    wrap.classList.toggle(
      "is-disabled",
      !canScroll && !dealTicksSurfaceState.historyLoading && !dealTicksSurfaceState.historyExhausted,
    );
  }
  bar.disabled = !canScroll;
  bar.min = "0";
  bar.max = String(Math.max(0, maxStart));
  bar.step = "1";
  bar.value = String(start);
  const ratio = total > 0 ? Math.min(1, size / total) : 1;
  const thumbPx = Math.max(28, Math.round(48 + ratio * 72));
  bar.style.setProperty("--thumb-w", `${thumbPx}px`);
}

/** 日线框头右侧留给悬浮 OHLC；空闲时清空，不写来源/区间提示。 */
function refreshDealDayStatus() {
  if (!els.ticksChartMeta) return;
  if (dealTicksSurfaceState.loading && !(dealTicksSurfaceState.allItems || []).length) {
    return;
  }
  if (dealTicksSurfaceState.historyLoading) {
    els.ticksChartMeta.textContent = "加载更早日线…";
    return;
  }
  // 正在悬浮时不要清掉 OHLC
  if (dealTicksSurfaceState.hoverIndex != null) return;
  els.ticksChartMeta.textContent = "";
  els.ticksChartMeta.innerHTML = "";
}

function setDealDayViewStart(nextStart, { render = true, hoverIndex = null } = {}) {
  const { maxStart } = dealDayViewWindow();
  const start = Math.min(Math.max(0, Math.round(nextStart)), maxStart);
  dealTicksSurfaceState.viewStart = start;
  dealTicksSurfaceState.items = dealDayViewWindow().items;
  syncDealDayScrollBar();
  if (render) renderDealDayChart(hoverIndex);
  if (start <= 15) void loadOlderDealDayKline();
  return start;
}

function zoomDealDayViewport(anchorRatio, factor, { render = true } = {}) {
  const total = (dealTicksSurfaceState.allItems || []).length;
  if (total <= 1) return false;
  const win = dealDayViewWindow();
  const minSize = chartMinViewSize(total, { ticks: false });
  const ratio = Math.min(1, Math.max(0, Number(anchorRatio) || 0.5));
  let nextSize = Math.round(win.size * factor);
  nextSize = Math.max(minSize, Math.min(total, nextSize));
  if (nextSize === win.size) {
    if (factor > 1 && !dealTicksSurfaceState.historyExhausted) void loadOlderDealDayKline();
    return false;
  }
  const anchorIndex = win.start + ratio * win.size;
  let nextStart = Math.round(anchorIndex - ratio * nextSize);
  nextStart = Math.max(0, Math.min(nextStart, total - nextSize));
  dealTicksSurfaceState.viewSize = nextSize;
  dealTicksSurfaceState.viewStart = nextStart;
  dealTicksSurfaceState.items = dealDayViewWindow().items;
  syncDealDayScrollBar();
  if (render) renderDealDayChart();
  if (nextStart <= 15) void loadOlderDealDayKline();
  return true;
}

function panDealDayByPixels(dx, canvasWidth) {
  const { size, maxStart } = dealDayViewWindow();
  if (maxStart <= 0 || size <= 0) return false;
  const layout = chartLayout(canvasWidth, 300, { compact: true });
  const barW = layout.price.w / size;
  if (barW <= 0) return false;
  const deltaBars = Math.round(-dx / barW);
  if (!deltaBars) return false;
  setDealDayViewStart(dealTicksSurfaceState.viewStart + deltaBars, { render: true });
  return true;
}

function pointerDealDayIndex(evt) {
  const canvas = els.ticksChart;
  const wrap = els.ticksChartWrap;
  const items = dealTicksSurfaceState.items || [];
  if (!canvas || !wrap || !items.length) return null;
  const rect = canvas.getBoundingClientRect();
  const x = evt.clientX - rect.left;
  const layout = chartLayout(rect.width, rect.height, { compact: true });
  if (x < layout.price.x || x > layout.price.x + layout.price.w) return null;
  const t = (x - layout.price.x) / layout.price.w;
  return Math.min(items.length - 1, Math.max(0, Math.floor(t * items.length)));
}

function hideDealDayHover() {
  dealTicksSurfaceState.hoverIndex = null;
  if (els.ticksChartHoverCard) {
    els.ticksChartHoverCard.classList.add("hidden");
    els.ticksChartHoverCard.setAttribute("aria-hidden", "true");
    els.ticksChartHoverCard.innerHTML = "";
  }
  if (els.ticksChartMeta && isDealTicksDaySurface()) {
    els.ticksChartMeta.textContent = "";
    els.ticksChartMeta.innerHTML = "";
  }
}

function updateDealDayHover(index) {
  const items = dealTicksSurfaceState.items || [];
  if (index == null || index < 0 || index >= items.length) {
    hideDealDayHover();
    return;
  }
  dealTicksSurfaceState.hoverIndex = index;
  const d = items[index] || {};
  const day = String(d.time || "").slice(0, 10);
  const o = Number(d.open);
  const h = Number(d.high);
  const l = Number(d.low);
  const c = Number(d.close);
  const vol = Number(d.volume);
  const prev = index > 0 ? Number(items[index - 1]?.close) : null;
  let pct = null;
  if (Number.isFinite(c) && Number.isFinite(prev) && prev) {
    pct = ((c - prev) / prev) * 100;
  }
  const cls = pct > 0 ? "change-up" : pct < 0 ? "change-down" : "";
  const pctText =
    pct == null || !Number.isFinite(pct)
      ? "—"
      : `${pct > 0 ? "+" : ""}${pct.toFixed(2)}%`;
  // 悬浮写到框头右侧 meta 位（原状态文案位置），不再用第二行 hover card
  if (els.ticksChartHoverCard) {
    els.ticksChartHoverCard.classList.add("hidden");
    els.ticksChartHoverCard.setAttribute("aria-hidden", "true");
    els.ticksChartHoverCard.innerHTML = "";
  }
  if (!els.ticksChartMeta) return;
  els.ticksChartMeta.innerHTML = `<span class="deal-day-hover-stats">
    <span>${escapeHtml(day)}</span>
    <span class="${cls}"><b>${escapeHtml(Number.isFinite(c) ? fmtNum(c) : "—")}</b></span>
    <span class="${cls}">${escapeHtml(pctText)}</span>
    <span>开 <b>${escapeHtml(Number.isFinite(o) ? fmtNum(o) : "—")}</b></span>
    <span>高 <b>${escapeHtml(Number.isFinite(h) ? fmtNum(h) : "—")}</b></span>
    <span>低 <b>${escapeHtml(Number.isFinite(l) ? fmtNum(l) : "—")}</b></span>
    <span>量 ${escapeHtml(Number.isFinite(vol) ? fmtVol(vol) : "—")}</span>
  </span>`;
}

function drawDealDayRangePick(ctx, layout, items) {
  const pick = dealTicksSurfaceState.rangePick || {};
  const a = pick.a;
  const b = pick.b;
  if (!a && !b) return;
  const n = items.length;
  if (!n) return;
  const dates = items.map((d) => String(d?.time || "").slice(0, 10));
  const idxA = a ? dates.indexOf(a) : -1;
  const idxB = b ? dates.indexOf(b) : -1;
  const { price, volume } = layout;
  const slot = price.w / n;
  const accent = cssVar("--accent", "#2ad4b8");

  if (idxA >= 0 && idxB >= 0) {
    const lo = Math.min(idxA, idxB);
    const hi = Math.max(idxA, idxB);
    const x0 = price.x + lo * slot;
    const w = (hi - lo + 1) * slot;
    ctx.save();
    ctx.fillStyle = "rgba(42, 212, 184, 0.14)";
    ctx.fillRect(x0, price.y, w, price.h);
    if (volume?.h) ctx.fillRect(x0, volume.y, w, volume.h);
    ctx.restore();
  }

  const mark = (i, label) => {
    if (i < 0) return;
    const x = price.x + (i + 0.5) * slot;
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(x, price.y);
    ctx.lineTo(x, price.y + price.h);
    if (volume?.h) {
      ctx.moveTo(x, volume.y);
      ctx.lineTo(x, volume.y + volume.h);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = accent;
    ctx.font = '10px "IBM Plex Sans", "Noto Sans SC", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(label, x, price.y + 4);
    ctx.restore();
  };
  mark(idxA, b ? "起" : "①");
  if (b) mark(idxB, "止");
}

function renderDealDayChart(hoverIndex = null) {
  const canvas = els.ticksChart;
  const wrap = els.ticksChartWrap;
  if (!canvas || !wrap) return;
  if (dealMainFoldState.folded && dealAnalysisVisible()) return;

  const dpr = window.devicePixelRatio || 1;
  const cssW = Math.max(240, wrap.clientWidth || 320);
  const cssH = Math.max(240, wrap.clientHeight || 300);
  if (wrap.clientWidth > 0 && wrap.clientHeight > 0) {
    dealSurfacePaint.ticksW = Math.round(wrap.clientWidth);
    dealSurfacePaint.ticksH = Math.round(wrap.clientHeight);
  }
  canvas.width = Math.floor(cssW * dpr);
  canvas.height = Math.floor(cssH * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const colors = chartColors();
  paintChartFrame(ctx, cssW, cssH, colors);
  const items = dealTicksSurfaceState.items || [];
  if (!items.length) {
    if (els.ticksChartEmpty) {
      els.ticksChartEmpty.textContent = dealTicksSurfaceState.loading
        ? "正在加载日线…"
        : "暂无日线数据";
      els.ticksChartEmpty.classList.toggle("hidden", Boolean(dealTicksSurfaceState.loading));
    }
    syncDealDayScrollBar();
    return;
  }
  if (els.ticksChartEmpty) els.ticksChartEmpty.classList.add("hidden");

  const layout = chartLayout(cssW, cssH, { compact: true });
  const hi = hoverIndex != null ? hoverIndex : dealTicksSurfaceState.hoverIndex;
  // 均线必须按成交分析日线自己的 allItems + 可见窗切片，不能回落到行情 chartState
  const win = dealDayViewWindow();
  const maBundle = getKlineMaBundle(win.all, win.start, win.size || items.length);
  drawKlineChart(ctx, layout, items, "day", colors, hi, maBundle);
  drawDealDayRangePick(ctx, layout, items);
  syncDealDayScrollBar();
  refreshDealDayStatus();
}

async function loadOlderDealDayKline() {
  if (!code || dealTicksSurfaceState.historyLoading || dealTicksSurfaceState.historyExhausted) {
    return;
  }
  const all = dealTicksSurfaceState.allItems || [];
  if (!all.length) return;
  const first = String(all[0]?.time || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(first)) {
    dealTicksSurfaceState.historyExhausted = true;
    refreshDealDayStatus();
    return;
  }
  dealTicksSurfaceState.historyLoading = true;
  refreshDealDayStatus();
  try {
    const endDay = shiftIsoDate(first, -1);
    const qs = new URLSearchParams({
      code,
      period: "day",
      adjust: "qfq",
      limit: "2000",
      end: endDay || first,
    });
    const json = await api(`/api/stocks/line?${qs.toString()}`);
    const older = (json.data?.items || []).filter(
      (d) => String(d?.time || "").slice(0, 10) < first,
    );
    if (!older.length) {
      if (json.data?.source) dealTicksSurfaceState.source = json.data.source;
      if (json.data?.full_history) dealTicksSurfaceState.historyExhausted = true;
    } else {
      const seen = new Set(older.map((d) => String(d?.time || "").slice(0, 10)));
      const merged = [
        ...older,
        ...all.filter((d) => !seen.has(String(d?.time || "").slice(0, 10))),
      ];
      const keepSize = Number(dealTicksSurfaceState.viewSize) || 90;
      dealTicksSurfaceState.allItems = merged;
      dealTicksSurfaceState.viewStart = older.length;
      dealTicksSurfaceState.viewSize = keepSize;
      dealTicksSurfaceState.items = dealDayViewWindow().items;
      if (json.data?.source) dealTicksSurfaceState.source = json.data.source;
      if (json.data?.full_history) dealTicksSurfaceState.historyExhausted = true;
    }
  } catch {
    /* ignore */
  } finally {
    dealTicksSurfaceState.historyLoading = false;
    syncDealDayScrollBar();
    if (dealTicksSurfaceState.allItems.length && isDealTicksDaySurface()) {
      refreshDealDayStatus();
      renderDealDayChart();
    }
  }
}

async function loadDealDayChart({ force = false, silent = false } = {}) {
  if (!code || !els.ticksChart) return;
  const sameStock = dealTicksSurfaceState.code === code;
  if (
    !force &&
    sameStock &&
    (dealTicksSurfaceState.allItems || []).length &&
    !dealTicksSurfaceState.loading
  ) {
    dealTicksSurfaceState.items = dealDayViewWindow().items;
    if (!silent) renderDealDayChart();
    syncDealTicksSurfaceUi();
    return;
  }
  const gen = ++dealTicksSurfaceState.loadGen;
  dealTicksSurfaceState.code = code;
  dealTicksSurfaceState.loading = true;
  if (!silent) {
    setTicksChartStatus("正在加载日线…");
    hideDealDayHover();
  }
  try {
    const conf = CHART_MODES.day;
    const qs = new URLSearchParams({
      code,
      period: "day",
      adjust: "qfq",
      limit: String(conf.limit || 320),
    });
    if (force) qs.set("refresh", "1");
    const json = await api(`/api/stocks/line?${qs.toString()}`);
    if (gen !== dealTicksSurfaceState.loadGen) return;
    const data = json.data || {};
    const nextItems = Array.isArray(data.items) ? data.items : [];
    const total = nextItems.length;
    const viewSize = Math.min(total, conf.viewSize || 90);
    dealTicksSurfaceState.allItems = nextItems;
    dealTicksSurfaceState.viewSize = viewSize;
    dealTicksSurfaceState.viewStart = Math.max(0, total - viewSize);
    dealTicksSurfaceState.items = dealDayViewWindow().items;
    dealTicksSurfaceState.source = String(data.source || "");
    dealTicksSurfaceState.historyExhausted = Boolean(data.full_history);
    dealTicksSurfaceState.loading = false;
    if (!nextItems.length) {
      setTicksChartStatus("暂无日线数据", { empty: true });
      renderDealDayChart();
      return;
    }
    if (els.ticksChartEmpty) els.ticksChartEmpty.classList.add("hidden");
    renderDealDayChart();
    syncDealTicksSurfaceUi();
  } catch (err) {
    if (gen !== dealTicksSurfaceState.loadGen) return;
    dealTicksSurfaceState.loading = false;
    dealTicksSurfaceState.allItems = [];
    dealTicksSurfaceState.items = [];
    setTicksChartStatus(err?.message || "日线加载失败", { empty: true });
    renderDealDayChart();
  }
}

function handleDealDayRangeTap(viewIndex) {
  const items = dealTicksSurfaceState.items || [];
  if (viewIndex == null || viewIndex < 0 || viewIndex >= items.length) return;
  const day = String(items[viewIndex]?.time || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;

  const pick = dealTicksSurfaceState.rangePick || (dealTicksSurfaceState.rangePick = { a: null, b: null });
  if (!pick.a || (pick.a && pick.b)) {
    pick.a = day;
    pick.b = null;
    refreshDealDayStatus();
    renderDealDayChart(viewIndex);
    syncDealTicksSurfaceUi();
    return;
  }

  pick.b = day;
  const lo = pick.a <= pick.b ? pick.a : pick.b;
  const hi = pick.a <= pick.b ? pick.b : pick.a;
  refreshDealDayStatus();
  renderDealDayChart(viewIndex);
  syncDealTicksSurfaceUi();
  void loadDealFiveDay({ force: true, start: lo, end: hi });
}

function resetDealFiveDayRange() {
  dealTicksSurfaceState.rangePick = { a: null, b: null };
  void loadDealFiveDay({
    force: true,
    clearRange: true,
    days: DEAL_FIVEDAY_LOAD_DAYS,
  });
  if (isDealTicksDaySurface()) {
    refreshDealDayStatus();
    renderDealDayChart();
  }
  syncDealTicksSurfaceUi();
}

function applyDealTicksSurface(mode, { force = false } = {}) {
  const next = DEAL_TICKS_SURFACES.has(mode) ? mode : "live";
  const prev = dealTicksSurfaceState.mode;
  if (!force && prev === next) {
    syncDealTicksSurfaceUi();
    return;
  }
  dealTicksSurfaceState.mode = next;
  writeDealTicksSurface(next);
  syncDealTicksSurfaceUi();
  if (!dealAnalysisVisible()) return;
  if (next === "day") {
    hideTicksHoverCard();
    void loadDealDayChart({ silent: false });
  } else {
    hideDealDayHover();
    syncTicksChartScrollBar();
    renderTicksChart();
    refreshTicksChartWindowStatus();
  }
}

function syncDealTicksSurfaceUi() {
  const card = ticksChartCardEl();
  const toggle = document.getElementById("dealTicksSurfaceToggle");
  const resetBtn = document.getElementById("dealTicksRangeResetBtn");
  const title = document.getElementById("ticksChartTitle");
  const inDeal = dealAnalysisVisible();
  if (!dealTicksSurfaceState.mode || !DEAL_TICKS_SURFACES.has(dealTicksSurfaceState.mode)) {
    dealTicksSurfaceState.mode = readDealTicksSurface();
  }
  if (toggle) toggle.hidden = !inDeal;
  // 标题固定「实时」，模式靠切换按钮表达，避免两字宽微差挤动按钮
  if (title) title.textContent = "实时";
  if (!inDeal) {
    if (card) card.removeAttribute("data-ticks-surface");
    if (resetBtn) {
      resetBtn.hidden = true;
      resetBtn.disabled = true;
    }
    return;
  }
  const mode = dealTicksSurfaceState.mode;
  if (card) card.setAttribute("data-ticks-surface", mode);
  if (toggle) {
    toggle.querySelectorAll("[data-ticks-surface]").forEach((btn) => {
      const active = btn.getAttribute("data-ticks-surface") === mode;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }
  const pick = dealTicksSurfaceState.rangePick || {};
  const ranged = Boolean(dealFiveDayState.rangeStart && dealFiveDayState.rangeEnd);
  const picking = Boolean(pick.a);
  const canReset = mode === "day" && (ranged || picking);
  if (resetBtn) {
    // 日线模式始终占位；无可恢复选区时禁用，避免显隐跳动
    resetBtn.hidden = mode !== "day";
    resetBtn.disabled = !canReset;
  }
}

function bindDealTicksSurface() {
  if (dealTicksSurfaceState.bound) return;
  dealTicksSurfaceState.bound = true;
  if (!dealTicksSurfaceState.mode || !DEAL_TICKS_SURFACES.has(dealTicksSurfaceState.mode)) {
    dealTicksSurfaceState.mode = readDealTicksSurface();
  }
  const toggle = document.getElementById("dealTicksSurfaceToggle");
  toggle?.addEventListener("click", (ev) => {
    const btn = ev.target?.closest?.("[data-ticks-surface]");
    if (!btn || !toggle.contains(btn)) return;
    const mode = btn.getAttribute("data-ticks-surface");
    if (!DEAL_TICKS_SURFACES.has(mode)) return;
    applyDealTicksSurface(mode);
  });
  const resetBtn = document.getElementById("dealTicksRangeResetBtn");
  resetBtn?.addEventListener("click", () => {
    resetDealFiveDayRange();
  });
  syncDealTicksSurfaceUi();
}

function unmountDealAnalysisQuotes() {
  cancelDealAnalysisBoot();
  stopDealEntrustPolling();
  stopDealStatsPolling();
  dealEntrustState.loadGen += 1;
  dealStatsState.loadGen += 1;
  dealFiveDayState.loadGen += 1;
  dealTicksSurfaceState.loadGen += 1;
  if (!dealQuotesHome.mounted && !document.getElementById("dealHeroSlot")?.contains(els.metricsPanels)) {
    syncDealTicksSurfaceUi();
    return;
  }
  const metrics = els.metricsPanels;
  const ticksCard = ticksChartCardEl();
  restoreNodeHome(metrics, dealQuotesHome.metricsParent, dealQuotesHome.metricsNext);
  restoreNodeHome(ticksCard, dealQuotesHome.ticksParent, dealQuotesHome.ticksNext);
  dealQuotesHome.mounted = false;
  // 行情页恢复「实时」外观；偏好仍记在 localStorage
  syncDealTicksSurfaceUi();
  if (els.ticksChart) {
    hideDealDayHover();
    syncTicksChartScrollBar();
    renderTicksChart();
  }
}

function syncAddGroupBtn() {
  const btn = els.addGroupBtn;
  if (!btn) return;
  const show = isQuotesPanel(activeMainPanel) && !!code;
  btn.hidden = !show;
  if (!code) {
    btn.removeAttribute("data-add-group");
    delete btn.dataset.code;
    delete btn.dataset.name;
    return;
  }
  const name = stockDisplayName || nameHint || "";
  btn.setAttribute("data-add-group", code);
  btn.dataset.code = code;
  btn.dataset.name = name;
}

/** @type {{ mode: string, adjust: 'qfq'|'hfq'|'none', loading: boolean, kind: 'kline', items: any[], allItems: any[], viewStart: number, viewSize: number, preClose: number|null, source: string, meta: string, hoverAbsIndex: number|null }} */
const chartState = {
  mode: "day",
  adjust: "qfq",
  loading: false,
  kind: "kline",
  items: [],
  allItems: [],
  viewStart: 0,
  viewSize: 90,
  preClose: null,
  source: "",
  meta: "",
  hoverAbsIndex: null,
  historyExhausted: false,
  historyLoading: false,
  // 峰/谷数据只服务 K线分析主图（研判）；行情页日K不标注、也不请求
  extremaEnabled: true,
  extrema: [],
  peakScores: [],
  troughScores: [],
  extremaRangeBeg: "",
  extremaRangeEnd: "",
  extremaRangeLayer: 3,
  extremaLayer: 3,
  extremaFetching: false,
  extremaTimer: 0,
};

/** 走势 combo 底部指标：pe 估值 | fundflow 资金流 | margin 融资融券 */
let comboMetricState = "fundflow";

/** @type {{ loading: boolean, liveFetching: boolean, liveFetchPending: boolean, liveFetchGen: number, items: any[], allItems: any[], viewStart: number, viewSize: number, preClose: number|null, source: string, cached: boolean, live: boolean, phase: string, tradeDate: string, hoverTime: string|null }} */
const ticksState = {
  loading: false,
  /** 当前 allItems 仅为 1m K 线兜底（不是逐笔），成交明细列表不要展示 */
  bootstrap: false,
  liveFetching: false,
  liveFetchPending: false,
  liveFetchGen: 0,
  items: [],
  allItems: [],
  viewStart: 0,
  viewSize: 0,
  preClose: null,
  source: "",
  cached: false,
  live: false,
  phase: "closed",
  tradeDate: "",
  hoverTime: null,
  hoverSecond: null,
  hoverRange: null,
  hoverTickIndexes: [],
  hoverLinkKey: "",
  hoverOrigin: "",
  listHover: false,
  chartHovering: false,
  linkPin: null,
  hoverBigDeal: null,
  hoverDealPreferred: null,
  hoverDealPaintId: "",
  sessionView: null,
  viewDay: "",
  loadGen: 0,
};

const livePollState = {
  profileFetching: false,
  profilePending: false,
  /** 上次日K/分钟K静默刷新的 epoch ms；live 期间节流 */
  klineAt: 0,
};

/** live 期间日K/分钟K自动刷新间隔（毫秒）。 */
const KLINE_LIVE_REFRESH_MS = 30000;

const TICKS_LIVE_POS = -40;
const TICKS_DRAW_MAX = 1800;
/** 会话轴最小可视跨度（15 秒，单位为 session offset 分钟）。 */
const TICKS_SESSION_MIN_SPAN = 15 / 60;

const CHART_MODES = {
  "1m": { label: "1分", kind: "kline", period: "1m", limit: 720, viewSize: 240, adjust: "none" },
  "5m": { label: "5分", kind: "kline", period: "5m", limit: 480, viewSize: 96, adjust: "none" },
  "15m": { label: "15分", kind: "kline", period: "15m", limit: 360, viewSize: 80, adjust: "none" },
  "30m": { label: "30分", kind: "kline", period: "30m", limit: 360, viewSize: 80, adjust: "none" },
  "60m": { label: "60分", kind: "kline", period: "60m", limit: 240, viewSize: 72, adjust: "none" },
  day: { label: "日K", kind: "kline", period: "day", limit: 320, viewSize: 90, adjust: "qfq" },
  week: { label: "周K", kind: "kline", period: "week", limit: 360, viewSize: 80, adjust: "qfq" },
  month: { label: "月K", kind: "kline", period: "month", limit: 240, viewSize: 72, adjust: "qfq" },
};

const MINUTE_KLINE_MODES = new Set(["1m", "5m", "15m", "30m", "60m"]);
const ADJUSTABLE_KLINE_MODES = new Set(["day", "week", "month"]);

function isMinuteKline(mode) {
  return MINUTE_KLINE_MODES.has(mode);
}

function isAdjustableKline(mode) {
  return ADJUSTABLE_KLINE_MODES.has(mode);
}

function adjustLabel(adjust) {
  if (adjust === "none") return "不复权";
  if (adjust === "hfq") return "后复权";
  return "前复权";
}

function klineAdjustFor(mode) {
  if (isAdjustableKline(mode)) return chartState.adjust;
  const conf = CHART_MODES[mode];
  return conf?.adjust || "none";
}

function syncChartAdjustUi(mode = chartState.mode) {
  const show = isAdjustableKline(mode);
  if (els.chartAdjustWrap) els.chartAdjustWrap.classList.toggle("hidden", !show);
  if (!els.chartAdjustSelect) return;
  els.chartAdjustSelect.disabled = !show;
  els.chartAdjustSelect.value = klineAdjustFor(mode);
  syncComboLegend(mode);
}

function comboPanesEnabled(mode = chartState.mode) {
  return !isMinuteKline(mode);
}

function syncComboLegend(mode = chartState.mode) {
  const card = els.priceChart?.closest(".chart-card--kline");
  const combo = comboPanesEnabled(mode);
  const metric = comboMetricState;
  if (card) card.classList.toggle("is-combo", combo);
  if (els.comboMetricWrap) els.comboMetricWrap.classList.toggle("hidden", !combo);
  if (els.peLegendWrap) els.peLegendWrap.classList.toggle("hidden", !combo || metric !== "pe");
  if (els.fundflowLegendWrap) els.fundflowLegendWrap.classList.toggle("hidden", !combo || metric !== "fundflow");
  if (els.marginLegendWrap) els.marginLegendWrap.classList.toggle("hidden", !combo || metric !== "margin");
  syncLcComboLegend();
}

function syncChartModeSelect(mode = chartState.mode) {
  if (!els.chartModeSelect) return;
  if (els.chartModeSelect.value !== mode) els.chartModeSelect.value = mode;
}

/** K 均线：周期按当前 K 线根数（周K 的 MA5 = 5 周，1分的 MA5 = 5 分钟） */
const KLINE_MA_LINES = [
  { period: 5, key: "ma5", label: "MA5", color: "#f0b429" },
  { period: 10, key: "ma10", label: "MA10", color: "#5b9dff" },
  { period: 20, key: "ma20", label: "MA20", color: "#d48cff" },
];
const MA3_LINE = { period: 3, key: "ma3", label: "MA3", color: "#2ad4b8" };
const MA60_LINE = { period: 60, key: "ma60", label: "MA60", color: "#e07a5f" };
/** K线分析日K走势的均线组：3 / 5 / 10 / 20 / 60 日 */
const LC_KLINE_MA_LINES = [MA3_LINE, ...KLINE_MA_LINES, MA60_LINE];
/** 技术分析均线图的完整均线组：3 / 5 / 10 / 20 / 60 日 */
const TECH_MA_LINES = [MA3_LINE, ...KLINE_MA_LINES, MA60_LINE];
const TECH_GRID_H = 160;

function techGridHeight(cat) {
  return cat === "basic" ? TECH_GRID_H : 0;
}

function techChartHeight(cat, cssH) {
  return Math.max(160, cssH - techGridHeight(cat));
}

function computeSmaSeries(closes, period) {
  const n = closes.length;
  const out = new Array(n).fill(null);
  if (period <= 0 || n < period) return out;
  for (let i = period - 1; i < n; i += 1) {
    let sum = 0;
    let ok = true;
    for (let j = i - period + 1; j <= i; j += 1) {
      const v = Number(closes[j]);
      if (!Number.isFinite(v)) {
        ok = false;
        break;
      }
      sum += v;
    }
    // 前 period-1 根及缺数窗口保持 null，绝不写 0
    if (ok) out[i] = sum / period;
  }
  return out;
}

function maPoint(vals, index) {
  if (!Array.isArray(vals) || index == null || index < 0 || index >= vals.length) {
    return null;
  }
  const raw = vals[index];
  if (raw == null || raw === "") return null;
  const v = Number(raw);
  return Number.isFinite(v) ? v : null;
}

function getKlineMaBundle(allItems, start, size, lines = KLINE_MA_LINES) {
  const all = Array.isArray(allItems) ? allItems : chartState.allItems || [];
  const closes = all.map((d) => Number(d.close));
  const full = {};
  for (const line of lines) {
    full[line.key] = computeSmaSeries(closes, line.period);
  }
  let s = start;
  let n = size;
  if (s == null || n == null) {
    const win = chartViewWindow();
    s = win.start;
    n = win.size;
  }
  const visible = {};
  for (const line of lines) {
    visible[line.key] = (full[line.key] || []).slice(s, s + n);
  }
  return { full, visible, lines };
}

async function api(path, options = {}) {
  if (window.OrbitHttp) {
    const json = await OrbitHttp.get(path, options);
    if (json && json.ok === false) {
      throw new Error(json.error || "请求失败");
    }
    return json;
  }
  const res = await fetch(path, options);
  const json = await res.json();
  if (!res.ok || !json.ok) {
    throw new Error(json.error || `请求失败 (${res.status})`);
  }
  return json;
}

function toFiniteOrNull(v) {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n !== 0 ? n : null;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function displayValue(v) {
  if (v == null || String(v).trim() === "") return "-";
  return String(v).trim();
}

function changeClass(v) {
  const text = displayValue(v);
  if (text === "-") return "";
  const num = parseFloat(String(text).replace(/%/g, "").replace(/,/g, ""));
  if (!Number.isFinite(num)) return "";
  if (num > 0) return "change-up";
  if (num < 0) return "change-down";
  return "";
}

function truncateText(text, max = 160) {
  const s = String(text || "").trim();
  if (s.length <= max) return s;
  return `${s.slice(0, max)}…`;
}

function setError(message) {
  if (!message) {
    els.errorBox.classList.add("hidden");
    els.errorBox.textContent = "";
    return;
  }
  els.errorBox.textContent = message;
  els.errorBox.classList.remove("hidden");
}

function daysLabel(days) {
  if (days <= DEFAULT_DAYS) return "最新";
  if (days >= 360) {
    const years = days / 365;
    const rounded = years >= 10 ? Math.round(years) : Math.round(years * 10) / 10;
    return `近约 ${rounded} 年`;
  }
  return `近 ${days} 天`;
}

/** 指标含义说明（点击展示，尽量白话） */
const METRIC_TIPS = {
  最新: "现在这只股票的最新成交价格。",
  涨幅: "今天比昨天收盘涨了还是跌了，用百分比表示。比如 +2% 就是比昨天贵了 2%。",
  涨跌: "今天比昨天收盘贵了或便宜了多少钱（元）。",
  市值: "按现在股价算，整家公司值多少钱：股价 × 全部股份。",
  换手: "今天卖掉又买走的股份，大概占能流通股份的多少。越高说明今天买卖越热闹。",
  今开: "今天开盘时的第一笔成交价。",
  昨收: "昨天收盘时的价格，用来对比今天涨跌。",
  最高: "今天到现在，成交过的最高价。",
  最低: "今天到现在，成交过的最低价。",
  均价: "把今天所有成交平均一下，大概多少钱一股买到的。",
  总手: "今天一共成交了多少手。1 手 = 100 股。",
  金额: "今天一共成交了多少钱。",
  "换手(实)": "只拿真正容易卖掉的股份来算活跃度，比普通换手更能看出“好卖的那部分”交易有多热。",
  现手: "刚刚那一笔买卖成交了多少手。",
  量比: "今天到现在平均每分钟成交量，和过去几天同时段比。大于 1 说明今天成交比平时更活跃。",
  振幅: "今天最高价和最低价差了多少，相对昨天收盘的比例。越大说明今天价格晃得越厉害。",
  实体涨幅: "从今天开盘价到现在的涨跌，主要看开盘以后实际走出的方向。",
  涨停: "今天按规定允许涨到的最高价。碰到它往往买不进或很难买。",
  跌停: "今天按规定允许跌到的最低价。碰到它往往卖不出或很难卖。",
  外盘: "主动按卖价买进去的成交量。多了，常被看作买的人更积极。",
  内盘: "主动按买价卖出来的成交量。多了，常被看作卖的人更积极。",
  委买: "现在排队等着买的委托量有多少。",
  委卖: "现在排队等着卖的委托量有多少。",
  委差: "想买的量减去想卖的量。正数说明买的人排队更多，负数相反。",
  委比: "买卖排队力量的对比。越接近 +100% 买盘越强，越接近 −100% 卖盘越强。",
  盘后委买: "收盘后那段固定价格交易里，还有多少人挂单想买。",
  盘后量: "收盘后那段时间成交了多少。",
  盘后额: "收盘后那段时间成交了多少钱。",
  "52周最高": "过去一年里出现过的最高价（已按分红送股等做过前复权调整）。",
  "52周最低": "过去一年里出现过的最低价（已按分红送股等做过前复权调整）。",
  历史最高: "上市以来出现过的最高价（前复权后，方便和现在价格对比）。",
  历史最低: "上市以来出现过的最低价（前复权后，方便和现在价格对比）。",
  "市盈率(动)": "用现在市值去除以“预计今年能赚多少钱”。越低通常越便宜，但还要看行业和增长。",
  "市盈率(静)": "用现在市值去除以“去年已经赚到的钱”。看历史盈利贵不贵。",
  "市盈率(TTM)": "用现在市值去除以“最近四个季度一共赚了多少”。看最近一年盈利贵不贵。",
  市净率: "股价相对公司账面净资产贵不贵。数字越小，相对净资产越便宜。",
  "市销率(TTM)": "用现在市值去除以最近一年的销售收入。适合看还没稳定赚钱、但收入很重要的公司。",
  每股收益: "摊到每一股上，公司最近赚了多少钱。",
  每股净资产: "摊到每一股上，公司账面上有多少净资产。",
  净资产收益率: "公司用股东的钱，一年大概能赚回百分之几。越高通常说明赚钱能力越强。",
  "股息(TTM)": "最近一年，平均每股大概分了多少红（税前，仅供参考）。",
  股息率: "按现在股价算，分红收益率大概多少。比如 3%，相当于股价里约有 3% 来自分红。",
  净利增速: "净利润比去年同期增长了多少。正数是赚得更多，负数是赚得更少。",
  营收增速: "销售收入比去年同期增长了多少。",
  总股本: "公司一共发行了多少股。",
  流通股: "现在能在市场上买卖的股份有多少。",
  自由流通股: "去掉大股东等不太容易拿出来卖的股份后，真正好流通的股份大概有多少。",
  总市值: "按现价算，整家公司值多少钱。",
  流通市值: "按现价算，能流通的那部分股份值多少钱。",
  自由流通市值: "按现价算，真正好流通的那部分股份值多少钱。",
  发行股本: "发行或披露口径下的股本数量。",
  注册资本: "工商登记里写的注册资本。",
  纳入时间: "这只股票被放进当前这个申万行业分类的时间。",
  上市时间: "这只股票正式上市交易的日子。",
};

function metricTip(label) {
  return METRIC_TIPS[label] || "";
}

function metricCell([label, value, cls = "", note = ""]) {
  const tip = metricTip(label);
  const tipAttr = tip ? ` data-tip="${escapeHtml(tip)}"` : "";
  const tipClass = tip ? " has-tip" : "";
  const tipBtn = tip
    ? ` role="button" tabindex="0" aria-expanded="false" aria-label="${escapeHtml(label)}：查看指标说明"`
    : "";
  const noteHtml = note
    ? `<span class="detail-note">${escapeHtml(note).replace(/\n/g, "<br>")}</span>`
    : "";
  return `
    <div class="stat-cell${tipClass}"${tipAttr}${tipBtn}>
      <span class="detail-label">${escapeHtml(label)}</span>
      <span class="detail-value ${cls}">${escapeHtml(displayValue(value))}</span>
      ${noteHtml}
    </div>`;
}

function metricTipLayer() {
  let el = document.getElementById("metricTipFloat");
  if (!el) {
    el = document.createElement("div");
    el.id = "metricTipFloat";
    el.className = "metric-tip-float hidden";
    el.setAttribute("role", "tooltip");
    document.body.appendChild(el);
  }
  return el;
}

function hideMetricTipLayer() {
  const el = document.getElementById("metricTipFloat");
  if (!el) return;
  el.classList.add("hidden");
  el.textContent = "";
}

function placeMetricTip(cell) {
  const text = cell?.getAttribute("data-tip") || "";
  if (!text) {
    hideMetricTipLayer();
    return;
  }
  const layer = metricTipLayer();
  layer.textContent = text;
  layer.classList.remove("hidden");
  layer.style.left = "0px";
  layer.style.top = "0px";
  const rect = cell.getBoundingClientRect();
  const tip = layer.getBoundingClientRect();
  const pad = 8;
  let left = rect.left;
  let top = rect.bottom + 6;
  if (left + tip.width > window.innerWidth - pad) {
    left = rect.right - tip.width;
  }
  left = Math.min(Math.max(pad, left), window.innerWidth - tip.width - pad);
  if (top + tip.height > window.innerHeight - pad) {
    top = rect.top - tip.height - 6;
  }
  top = Math.min(Math.max(pad, top), window.innerHeight - tip.height - pad);
  layer.style.left = `${Math.round(left)}px`;
  layer.style.top = `${Math.round(top)}px`;
}

function closeMetricTips(except = null) {
  document.querySelectorAll(".stat-cell.has-tip.is-tip-open").forEach((el) => {
    if (except && el === except) return;
    el.classList.remove("is-tip-open");
    el.setAttribute("aria-expanded", "false");
  });
  if (!except) hideMetricTipLayer();
}

function setupMetricTips() {
  const root = document.querySelector(".quotes-layout") || document.querySelector(".company-hero");
  if (!root || root.dataset.tipBound === "1") return;
  root.dataset.tipBound = "1";

  const syncOpenTip = () => {
    const open = root.querySelector(".stat-cell.has-tip.is-tip-open");
    if (open) placeMetricTip(open);
    else hideMetricTipLayer();
  };

  root.addEventListener("click", (event) => {
    const cell = event.target.closest(".stat-cell.has-tip");
    if (!cell || !root.contains(cell)) return;
    event.preventDefault();
    const opening = !cell.classList.contains("is-tip-open");
    closeMetricTips(opening ? cell : null);
    cell.classList.toggle("is-tip-open", opening);
    cell.setAttribute("aria-expanded", opening ? "true" : "false");
    if (opening) placeMetricTip(cell);
    else hideMetricTipLayer();
  });

  root.addEventListener("keydown", (event) => {
    const cell = event.target.closest(".stat-cell.has-tip");
    if (!cell || !root.contains(cell)) return;
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    cell.click();
  });

  root.addEventListener("scroll", syncOpenTip, { passive: true });
  window.addEventListener("resize", syncOpenTip);

  document.addEventListener("click", (event) => {
    if (event.target.closest(".stat-cell.has-tip")) return;
    if (event.target.closest(".metric-tip-float")) return;
    closeMetricTips();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMetricTips();
  });
}

function yuanFromWan(wan) {
  const n = Number(wan);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 10000);
}

function wanFromYuan(yuan) {
  const n = Number(yuan);
  if (!Number.isFinite(n) || n < 0) return 0;
  const wan = n / 10000;
  return Number.isInteger(wan) ? wan : Math.round(wan * 100) / 100;
}

function formatWanInput(yuan) {
  if (yuan == null || !Number.isFinite(Number(yuan))) return "";
  return String(wanFromYuan(yuan));
}

function parseWanInputValue(value) {
  const raw = String(value || "")
    .trim()
    .replace(/,/g, "")
    .replace(/万/g, "");
  if (!raw || raw === ".") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

function bigDealMinAmount() {
  const stored = Number(bigDealState.minAmount);
  if (Number.isFinite(stored) && stored >= 0) return stored;
  return BIG_DEAL_DEFAULT_YUAN;
}

function bigDealMaxAmount() {
  const stored = Number(bigDealState.maxAmount);
  if (Number.isFinite(stored) && stored > 0) return stored;
  return null;
}

function bigDealRangeLabel() {
  const minWan = wanFromYuan(bigDealMinAmount());
  const maxYuan = bigDealMaxAmount();
  if (maxYuan == null) return `${minWan}万以上`;
  return `${minWan}–${wanFromYuan(maxYuan)}万`;
}

function readStoredBigDealMinAmount() {
  try {
    const raw = Number(localStorage.getItem(BIG_DEAL_MIN_KEY));
    if (Number.isFinite(raw) && raw >= 0) return raw;
  } catch {
    /* ignore */
  }
  return BIG_DEAL_DEFAULT_YUAN;
}

function readStoredBigDealMaxAmount() {
  try {
    const raw = localStorage.getItem(BIG_DEAL_MAX_KEY);
    if (raw == null || raw === "" || raw === "none") return null;
    const n = Number(raw);
    if (Number.isFinite(n) && n > 0) return n;
  } catch {
    /* ignore */
  }
  return null;
}

function persistBigDealRange(minYuan, maxYuan) {
  const min = Number.isFinite(Number(minYuan)) && Number(minYuan) >= 0 ? Number(minYuan) : BIG_DEAL_DEFAULT_YUAN;
  const max = Number.isFinite(Number(maxYuan)) && Number(maxYuan) > 0 ? Number(maxYuan) : null;
  bigDealState.minAmount = min;
  bigDealState.maxAmount = max;
  try {
    localStorage.setItem(BIG_DEAL_MIN_KEY, String(min));
    if (max == null) localStorage.removeItem(BIG_DEAL_MAX_KEY);
    else localStorage.setItem(BIG_DEAL_MAX_KEY, String(max));
  } catch {
    /* ignore */
  }
}

function hydrateBigDealRange() {
  if (bigDealState.rangeHydrated) return;
  persistBigDealRange(readStoredBigDealMinAmount(), readStoredBigDealMaxAmount());
  bigDealState.rangeHydrated = true;
}

function filterBigDealsByRange(items) {
  const min = bigDealMinAmount();
  const max = bigDealMaxAmount();
  return (items || []).filter((row) => {
    const amount = Number(row?.amount);
    if (!Number.isFinite(amount)) return false;
    if (amount < min) return false;
    if (max != null && amount > max) return false;
    return true;
  });
}

function applyBigDealRangeFilter() {
  bigDealState.items = filterBigDealsByRange(bigDealState.rawItems);
  bigDealState.total = bigDealState.items.length;
  bigDealChartState.items = filterBigDealsByRange(bigDealChartState.rawItems);
  refreshBigDealList();
  if (isTicksSurfaceActive() && els.ticksChart) renderTicksChart();
}

function syncBigDealRangeInputs() {
  const minEl = document.getElementById("bigDealMinWan");
  const maxEl = document.getElementById("bigDealMaxWan");
  if (minEl && document.activeElement !== minEl) minEl.value = formatWanInput(bigDealMinAmount());
  if (maxEl && document.activeElement !== maxEl) maxEl.value = formatWanInput(bigDealMaxAmount());
}

function commitBigDealRange({ swap = true } = {}) {
  const minEl = document.getElementById("bigDealMinWan");
  const maxEl = document.getElementById("bigDealMaxWan");
  const minWan = parseWanInputValue(minEl?.value);
  const maxWan = parseWanInputValue(maxEl?.value);
  let minYuan = minWan == null ? bigDealMinAmount() : yuanFromWan(minWan);
  let maxYuan = maxWan == null ? null : yuanFromWan(maxWan);
  if (minYuan == null) minYuan = BIG_DEAL_DEFAULT_YUAN;
  if (swap && maxYuan != null && maxYuan < minYuan) {
    const tmp = minYuan;
    minYuan = maxYuan;
    maxYuan = tmp;
  }
  const minChanged = minYuan !== Number(bigDealState.minAmount);
  const prevMax = bigDealMaxAmount();
  const maxChanged = maxYuan !== prevMax;
  persistBigDealRange(minYuan, maxYuan);
  if (swap) syncBigDealRangeInputs();
  if (!minChanged && !maxChanged) return;
  window.clearTimeout(bigDealRangeReloadTimer);
  bigDealRangeReloadTimer = window.setTimeout(() => {
    if (minChanged) {
      void loadBigDeals({ keep: true });
      void loadBigDealChart({ refresh: true });
      return;
    }
    applyBigDealRangeFilter();
  }, 180);
}

function bindBigDealRange() {
  const root = els.metricsPanels || els.metricsGrid;
  if (!root || root.dataset.bigDealRangeBound === "1") return;
  root.dataset.bigDealRangeBound = "1";
  const isRangeInput = (el) => el && (el.id === "bigDealMinWan" || el.id === "bigDealMaxWan");
  root.addEventListener("input", (event) => {
    if (!isRangeInput(event.target)) return;
    event.stopPropagation();
    window.clearTimeout(bigDealRangeReloadTimer);
    bigDealRangeReloadTimer = window.setTimeout(() => commitBigDealRange({ swap: false }), 480);
  });
  root.addEventListener("change", (event) => {
    if (!isRangeInput(event.target)) return;
    event.stopPropagation();
    commitBigDealRange({ swap: true });
  });
  root.addEventListener("blur", (event) => {
    if (!isRangeInput(event.target)) return;
    commitBigDealRange({ swap: true });
  }, true);
  root.addEventListener("keydown", (event) => {
    if (!isRangeInput(event.target)) return;
    event.stopPropagation();
    if (event.key !== "Enter") return;
    event.preventDefault();
    commitBigDealRange({ swap: true });
  });
  syncBigDealRangeInputs();
}

function shiftIsoDate(iso, days) {
  const [y, m, d] = String(iso || "").split("-").map(Number);
  if (!y || !m || !d) return "";
  const dt = new Date(Date.UTC(y, m - 1, d + Number(days || 0)));
  return dt.toISOString().slice(0, 10);
}

function cnSessionDay() {
  const now = cnNowParts();
  const open = 9 * 60 + 15;
  if (now.weekday === 0) return shiftIsoDate(now.dateStr, -2);
  if (now.weekday === 6) return shiftIsoDate(now.dateStr, -1);
  if (now.minutes < open) return shiftIsoDate(now.dateStr, now.weekday === 1 ? -3 : -1);
  return now.dateStr;
}

function ticksViewDay() {
  return String(ticksState.viewDay || cnSessionDay()).slice(0, 10);
}

function isTicksHistoryView() {
  return String(ticksState.viewDay || "") !== "" && ticksViewDay() !== cnSessionDay();
}

function syncTicksDayInput() {}

function bindTicksDayPicker() {}

async function applyTicksViewDay(iso) {
  const session = cnSessionDay();
  const today = cnNowParts().dateStr;
  let next = String(iso || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(next)) next = session;
  if (next > today) next = today;
  const prev = ticksViewDay();
  ticksState.viewDay = next === session ? "" : next;
  if (ticksViewDay() === prev) {
    return ticksViewDay();
  }
  ticksState.liveFetchGen += 1;
  ticksState.loadGen += 1;
  ticksState.liveFetchPending = false;
  ticksState.linkPin = null;
  ticksState.hoverRange = null;
  ticksState.hoverSecond = null;
  ticksState.hoverTickIndexes = [];
  ticksState.hoverLinkKey = "";
  ticksState.listHover = false;
  ticksState.sessionView = null;
  hideTicksHoverCard();
  applyTicksItems([], { resetViewport: true });
  bigDealState.rawItems = [];
  bigDealState.items = [];
  bigDealState.total = 0;
  bigDealState.error = "";
  bigDealChartState.rawItems = [];
  bigDealChartState.items = [];
  bigDealChartState.error = "";
  syncTicksDayInput();
  refreshBigDealList();
  refreshTicksTapeList();
  if (dealAnalysisVisible()) {
    renderDealFiveDayPanel();
  }
  const history = isTicksHistoryView();
  if (history) {
    ticksState.live = false;
    ticksState.phase = "closed";
    setTicksChartStatus("");
    if (els.ticksChartEmpty) els.ticksChartEmpty.classList.add("hidden");
    renderTicksChart();
    void loadTicksChart({ silent: true });
    void loadBigDeals();
    void loadBigDealChart();
    return;
  }
  ticksState.phase = cnMarketPhase();
  ticksState.live = ticksState.phase === "live";
  void loadTicksChart({ silent: false, refresh: ticksState.live });
  void loadBigDeals({ refresh: ticksState.live });
  void loadBigDealChart({ refresh: ticksState.live });
  if (ticksState.live) void pollTicksLive();
}

const tapeScrollRaf = new WeakMap();

/** 用户翻离最新数据后，静止多久自动回到底部（毫秒）。 */
const TAPE_FOLLOW_IDLE_MS = 60 * 1000;

function tapeIsPinnedToLatest(scroller) {
  if (!scroller) return true;
  const maxTop = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
  if (maxTop <= 4) return true;
  return scroller.scrollTop >= maxTop - 48;
}

const tapeFollowTimers = new WeakMap();

function tapeHostOf(scroller) {
  return scroller?.closest?.(".ticks-tape-body, .big-deal-body") || null;
}

function clearTapeFollowTimer(host) {
  const id = host ? tapeFollowTimers.get(host) : 0;
  if (id) {
    window.clearTimeout(id);
    tapeFollowTimers.delete(host);
  }
}

function tapeFollowLatest(host) {
  if (!host) return;
  delete host.dataset.tapeDetached;
  const scroller = host.querySelector(".ticks-tape-scroll, .big-deal-scroll");
  if (scroller) scroller.scrollTop = scroller.scrollHeight;
}

function pinTapeToLatest(host) {
  clearTapeFollowTimer(host);
  tapeFollowLatest(host);
}

/**
 * 用户滚动成交列表后同步“是否跟随最新”：
 * 贴底 → 继续跟随；翻走 → 记到容器上，静止 1 分钟后自动回到底部。
 */
function syncTapeFollowState(scroller) {
  const host = tapeHostOf(scroller);
  if (!host) return;
  if (tapeIsPinnedToLatest(scroller)) {
    pinTapeToLatest(host);
    return;
  }
  host.dataset.tapeDetached = "1";
  clearTapeFollowTimer(host);
  const id = window.setTimeout(() => {
    tapeFollowTimers.delete(host);
    tapeFollowLatest(host);
  }, TAPE_FOLLOW_IDLE_MS);
  tapeFollowTimers.set(host, id);
}

function restoreTapeScroll(scroller, prevTop, prevHeight, followLatest = false) {
  if (!scroller) return;
  const pin = followLatest || !prevHeight;
  const apply = () => {
    if (!scroller.isConnected) return;
    const maxTop = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    scroller.scrollTop = pin ? maxTop : Math.min(prevTop, maxTop);
  };
  apply();
  const prev = tapeScrollRaf.get(scroller);
  if (prev != null) window.cancelAnimationFrame(prev);
  const id = window.requestAnimationFrame(() => {
    apply();
    const id2 = window.requestAnimationFrame(() => {
      apply();
      tapeScrollRaf.delete(scroller);
    });
    tapeScrollRaf.set(scroller, id2);
  });
  tapeScrollRaf.set(scroller, id);
}

function tapeTimeKey(row) {
  return String(row?.time || "");
}

function sortTapeByTimeAsc(items) {
  return (items || [])
    .slice()
    .sort((a, b) => tapeTimeKey(a).localeCompare(tapeTimeKey(b)) || String(a?.event_id || "").localeCompare(String(b?.event_id || "")));
}

function tapeTickItems() {
  return sortTapeByTimeAsc(ticksState.allItems || []);
}

function timeToSec(value) {
  const minutes = parseClockMinutes(value);
  if (minutes == null) return null;
  return minutes * 60;
}

function tickLinkInterval(items, index) {
  if (index < 0 || index >= items.length) return null;
  const to = timeToSec(items[index]?.time);
  if (to == null) return null;
  // 两端闭 [上一档, 本档]；档点可归相邻两档
  if (index === 0) return { from: -Infinity, to, indexes: [index], closed: true };
  const from = timeToSec(items[index - 1]?.time);
  return { from: from == null ? -Infinity : from, to, indexes: [index], closed: true };
}

function tickLinkRangeForClock(clock) {
  const items = tapeTickItems();
  const key = tickClockSecond(clock);
  const sec = timeToSec(clock);
  if (sec == null) return null;
  if (!items.length) return { from: -Infinity, to: sec, indexes: [] };

  const atKey = [];
  for (let i = 0; i < items.length; i += 1) {
    if (tickClockSecond(items[i].time) === key) atKey.push(i);
  }
  if (atKey.length) {
    const first = atKey[0];
    const last = atKey[atKey.length - 1];
    const from = first > 0 ? timeToSec(items[first - 1].time) : -Infinity;
    const to = timeToSec(items[last].time);
    return {
      from: from == null ? -Infinity : from,
      to: to ?? sec,
      indexes: atKey,
      closed: true,
    };
  }

  let succ = -1;
  for (let i = 0; i < items.length; i += 1) {
    const stamp = timeToSec(items[i].time);
    if (stamp != null && stamp >= sec) {
      succ = i;
      break;
    }
  }
  if (succ >= 0) return tickLinkInterval(items, succ);
  const lastTo = timeToSec(items[items.length - 1]?.time);
  return { from: lastTo == null ? -Infinity : lastTo, to: sec, indexes: [] };
}

function linkedTickClock(range) {
  const items = tapeTickItems();
  const indexes = range?.indexes || [];
  if (!indexes.length) return "";
  return tickClockSecond(items[indexes[indexes.length - 1]]?.time);
}

function quoteClockForEvent(clock) {
  const key = tickClockSecond(clock);
  if (!key) return "";
  return linkedTickClock(tickLinkRangeForClock(clock)) || key;
}

function dealInHoverRange(clock, range = ticksState.hoverRange) {
  if (!range) return false;
  const sec = timeToSec(clock);
  if (sec == null) return false;
  // 悬浮分时成交档：两端闭 [上一档, 本档]，与后端截止窗一致
  if (range.closed) return sec >= range.from && sec <= range.to;
  // 悬浮资金动向 / 图表：左开右闭，确保命中的这一笔本身被包含
  return sec > range.from && sec <= range.to;
}

function tapeLinkOriginOfRow(row) {
  if (!row) return "list";
  if (row.closest("#bigDealBody")) return "deals";
  if (row.closest("#ticksTapeBody")) return "ticks";
  return "list";
}

function scrollTapeRowsToCenter(root, rows) {
  const scroller = root?.querySelector(".big-deal-scroll, .ticks-tape-scroll");
  if (!scroller || !rows?.length) return;
  const first = rows[0];
  const last = rows[rows.length - 1];
  if (!first.isConnected || !last.isConnected) return;
  const scrollerRect = scroller.getBoundingClientRect();
  const top = first.getBoundingClientRect().top;
  const bottom = last.getBoundingClientRect().bottom;
  const groupCenter = (top + bottom) / 2;
  const viewCenter = scrollerRect.top + scroller.clientHeight / 2;
  const maxTop = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
  scroller.scrollTop = Math.max(0, Math.min(maxTop, scroller.scrollTop + (groupCenter - viewCenter)));
}

function syncTapeLinkHighlight({ scroll = false, origin = "" } = {}) {
  const range = ticksState.hoverRange;
  const tickSet = new Set((ticksState.hoverTickIndexes || []).map(String));
  const prefId = String(ticksState.hoverDealPreferred?.event_id || "");
  const targets = [
    { root: document.getElementById("ticksTapeBody"), skip: origin === "ticks", kind: "ticks" },
    { root: document.getElementById("bigDealBody"), skip: origin === "deals", kind: "deals" },
  ];
  for (const { root, skip, kind } of targets) {
    if (!root) continue;
    const linked = [];
    let primary = null;
    root.querySelectorAll("tbody tr[data-clock]").forEach((tr) => {
      const on =
        kind === "ticks"
          ? tickSet.has(String(tr.dataset.tickIndex || ""))
          : dealInHoverRange(tr.dataset.time || tr.dataset.clock, range);
      const isPrimary = on && prefId && tr.dataset.eventId === prefId;
      tr.classList.toggle("is-linked", on);
      tr.classList.toggle("is-linked-primary", Boolean(isPrimary));
      if (on) linked.push(tr);
      if (isPrimary) primary = tr;
    });
    if (scroll && !skip && linked.length) {
      const focusRows = primary ? [primary] : linked;
      window.requestAnimationFrame(() => scrollTapeRowsToCenter(root, focusRows));
    }
  }
}

function ensureTicksSecondVisible(clock) {
  const off = sessionOffset(parseClockMinutes(clock));
  if (off == null) return false;
  const range = ticksEffectiveSessionRange();
  if (!range) return false;
  if (off >= range.start - 1e-6 && off <= range.end + 1e-6) return false;
  const span = Math.max(TICKS_SESSION_MIN_SPAN, range.end - range.start);
  const full = sessionDuration();
  let start = off - span / 2;
  let end = start + span;
  if (start < 0) {
    start = 0;
    end = Math.min(full, span);
  }
  if (end > full) {
    end = full;
    start = Math.max(0, full - span);
  }
  ticksState.sessionView = start <= 1e-6 && end >= full - 1e-6 ? null : { start, end };
  syncTicksChartScrollBar();
  refreshTicksChartWindowStatus();
  return true;
}

function pinTicksChartLink(clock, { preferred, scrollLists = true } = {}) {
  applyTicksLinkHover(clock, { origin: "chart", preferred, scrollLists });
  if (!ticksState.hoverSecond || !ticksState.hoverRange) {
    ticksState.linkPin = null;
    return "";
  }
  ticksState.linkPin = {
    clock: ticksState.hoverSecond,
    range: ticksState.hoverRange,
    indexes: (ticksState.hoverTickIndexes || []).slice(),
    preferred: ticksState.hoverDealPreferred,
  };
  return ticksState.hoverSecond;
}

function restoreTicksLinkPin() {
  const pin = ticksState.linkPin;
  if (!pin?.clock) return false;
  const range = tickLinkRangeForClock(pin.preferred?.time || pin.clock);
  ticksState.linkPin = {
    ...pin,
    range,
    indexes: range?.indexes || [],
  };
  ticksState.hoverSecond = pin.clock;
  ticksState.hoverRange = range;
  ticksState.hoverTickIndexes = range?.indexes || [];
  ticksState.hoverLinkKey = range
    ? `chart:${range.from}:${range.to}:${(range.indexes || []).join(",")}:${String(pin.preferred?.event_id || "")}`
    : "";
  ticksState.hoverOrigin = "chart";
  ticksState.hoverDealPreferred = pin.preferred || null;
  syncTapeLinkHighlight();
  return true;
}

function applyTicksLinkHover(clock, { origin = "chart", preferred, tickIndex, scrollLists = true } = {}) {
  const key = tickClockSecond(clock);
  if (preferred !== undefined) ticksState.hoverDealPreferred = preferred;
  const prefId = String(ticksState.hoverDealPreferred?.event_id || "");
  let range = null;
  const idx = Number(tickIndex);
  if (origin === "ticks" && tickIndex != null && String(tickIndex) !== "" && Number.isFinite(idx)) {
    range = tickLinkInterval(tapeTickItems(), idx);
  } else if (key) {
    range = tickLinkRangeForClock(preferred?.time || key);
  }
  const nextKey = range
    ? `${origin}:${range.from}:${range.to}:${(range.indexes || []).join(",")}:${prefId}`
    : "";
  const changed = nextKey !== ticksState.hoverLinkKey;
  ticksState.hoverSecond = key || null;
  ticksState.hoverRange = range;
  ticksState.hoverTickIndexes = range?.indexes || [];
  ticksState.hoverLinkKey = nextKey;
  ticksState.hoverOrigin = key ? origin : "";
  if (origin === "list" || origin === "ticks" || origin === "deals") {
    ticksState.listHover = Boolean(key);
  } else if (origin === "chart") {
    ticksState.listHover = false;
  }
  if (!key) {
    ticksState.hoverRange = null;
    ticksState.hoverTickIndexes = [];
    ticksState.hoverLinkKey = "";
    syncTapeLinkHighlight();
    return "";
  }
  if (origin !== "chart") ensureTicksSecondVisible(key);
  fillTicksQuoteCardFromSecond(linkedTickClock(range) || key);
  if (changed) {
    syncTapeLinkHighlight({ scroll: Boolean(scrollLists), origin });
    if (origin !== "chart") renderTicksChart();
  } else if (scrollLists && origin !== "chart") {
    syncTapeLinkHighlight({ scroll: true, origin });
  }
  return key;
}

function bindTapeChartLink() {
  const root = els.metricsPanels;
  if (!root || root.dataset.tapeLinkBound === "1") return;
  root.dataset.tapeLinkBound = "1";
  root.addEventListener("pointerover", (event) => {
    const row = event.target.closest("tr[data-clock]");
    if (!row || !root.contains(row)) return;
    const from = event.relatedTarget instanceof Element ? event.relatedTarget.closest("tr[data-clock]") : null;
    if (from === row) return;
    applyTicksLinkHover(row.dataset.time || row.dataset.clock, {
      origin: tapeLinkOriginOfRow(row),
      tickIndex: row.dataset.tickIndex,
      preferred: row.dataset.eventId
        ? { event_id: row.dataset.eventId, time: row.dataset.time || row.dataset.clock }
        : null,
      scrollLists: true,
    });
  });
  root.addEventListener("pointerout", (event) => {
    const row = event.target.closest("tr[data-clock]");
    if (!row) return;
    const next = event.relatedTarget instanceof Element ? event.relatedTarget.closest("tr[data-clock]") : null;
    if (next && root.contains(next)) return;
    ticksState.listHover = false;
    hideTicksHoverCard();
    renderTicksChart();
  });
  // 用户滚动成交列表（分时成交 / 资金动向）时记录跟随状态；1 分钟无操作自动回到底部
  const onTapeScrollIntent = (event) => {
    const target = event.target;
    const host = target instanceof Element ? target.closest(".ticks-tape-body, .big-deal-body") : null;
    if (!host || !root.contains(host)) return;
    root.dataset.tapeIntentAt = String(Date.now());
    // 等这一帧滚完再判断位置；用 host 取当前滚动容器，避免刚好碰上列表重绘
    window.setTimeout(() => {
      const scroller = host.querySelector(".ticks-tape-scroll, .big-deal-scroll");
      if (scroller) syncTapeFollowState(scroller);
    }, 120);
  };
  root.addEventListener("wheel", onTapeScrollIntent, { passive: true });
  root.addEventListener("pointerdown", onTapeScrollIntent);
  root.addEventListener("touchstart", onTapeScrollIntent, { passive: true });
  root.addEventListener("keydown", onTapeScrollIntent);
  // 拖动滚动条时只有一次 pointerdown，滚动过程靠这里补判（程序化滚动没有 intent，不会误判）
  root.addEventListener(
    "scroll",
    (event) => {
      const scroller = event.target;
      if (!(scroller instanceof Element)) return;
      if (!scroller.classList.contains("ticks-tape-scroll") && !scroller.classList.contains("big-deal-scroll")) return;
      if (Date.now() - Number(root.dataset.tapeIntentAt || 0) > 1500) return;
      syncTapeFollowState(scroller);
    },
    true,
  );
}

function renderBigDealListHtml() {
  if (bigDealState.loading && !bigDealState.items.length) {
    return `<p class="muted metrics-loading">正在加载大单…</p>`;
  }
  if (bigDealState.error && !bigDealState.items.length) {
    return `<p class="muted">${escapeHtml(bigDealState.error)}</p>`;
  }
  if (!bigDealState.items.length) {
    if (isTicksHistoryView() && !bigDealState.loading) return "";
    return `<p class="muted">暂无 ${escapeHtml(bigDealRangeLabel())} 的大单</p>`;
  }
  const rows = sortTapeByTimeAsc(bigDealState.items)
    .map((row) => {
      const side = String(row.side || "");
      const tone = side === "buy" ? "change-up" : side === "sell" ? "change-down" : "";
      const tag = displayValue(row.aggressor_label);
      const lots = Number(row.volume_lots);
      const lotsText = Number.isFinite(lots) ? `${Math.round(lots)}手` : "-";
      return `<tr class="${tone}" data-clock="${escapeHtml(tickClockSecond(row.time))}" data-time="${escapeHtml(String(row.time || ""))}" data-event-id="${escapeHtml(String(row.event_id || ""))}">
          <td>${escapeHtml(displayValue(row.time))}</td>
          <td><span class="big-deal-tag">${escapeHtml(tag)}</span></td>
          <td>${escapeHtml(fmtWan(row.amount))}</td>
          <td>${escapeHtml(lotsText)}</td>
          <td>${escapeHtml(fmtNum(row.price))}</td>
        </tr>`;
    })
    .join("");
  const total = Number(bigDealState.total) || bigDealState.items.length;
  const metaBits = [
    bigDealState.sessionDay || "",
    bigDealState.cached ? "盘后缓存" : "",
    `共${total}笔`,
    bigDealRangeLabel(),
  ].filter(Boolean);
  return `
      <div class="big-deal-scroll">
        <table class="big-deal-table">
          <thead>
            <tr>
              <th>时间</th>
              <th>主/被</th>
              <th>金额</th>
              <th>手数</th>
              <th>均价</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      ${metaBits.length ? `<p class="big-deal-meta muted">${escapeHtml(metaBits.join(" · "))}</p>` : ""}`;
}

function refreshBigDealList() {
  const body = document.getElementById("bigDealBody");
  if (!body) {
    if (els.metricsPanels || els.metricsGrid) renderMetrics(metricsStock);
    return;
  }
  const raw = Array.isArray(bigDealState.items) ? bigDealState.items : [];
  const newest = raw.length ? raw[raw.length - 1] : null;
  const paintKey = [
    bigDealState.loading ? "1" : "0",
    raw.length,
    newest?.time || "",
    newest?.amount ?? "",
    newest?.event_id || "",
    bigDealRangeLabel(),
    bigDealState.error || "",
  ].join(":");
  const scroller = body.querySelector(".big-deal-scroll");
  // 命中缓存时不要先全量 sort，切换成交分析时否则会卡主线程
  if (paintKey === body.dataset.paintKey && scroller) {
    // 未翻走就始终贴最新（面板从隐藏变可见时也靠这里补一次定位）
    if (body.dataset.tapeDetached !== "1") {
      restoreTapeScroll(scroller, scroller.scrollTop, scroller.scrollHeight, true);
    }
    return;
  }
  const followLatest = body.dataset.tapeDetached !== "1";
  const prevTop = scroller?.scrollTop || 0;
  const prevHeight = scroller?.scrollHeight || 0;
  body.dataset.paintKey = paintKey;
  body.innerHTML = renderBigDealListHtml();
  restoreTapeScroll(body.querySelector(".big-deal-scroll"), prevTop, prevHeight, followLatest);
  if (ticksState.linkPin && !ticksState.listHover) restoreTicksLinkPin();
  else syncTapeLinkHighlight();
}

function renderBigDealSection() {
  hydrateBigDealRange();
  return `
    <section class="metrics-section big-deal-section">
      <div class="big-deal-head">
        <h4 class="metrics-section-title">资金动向</h4>
        <div class="big-deal-range" aria-label="资金范围（万）">
          <input id="bigDealMinWan" class="big-deal-range-input" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" aria-label="最低金额（万）" placeholder="最低" value="${escapeHtml(formatWanInput(bigDealMinAmount()))}" />
          <span class="big-deal-range-sep">–</span>
          <input id="bigDealMaxWan" class="big-deal-range-input" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" aria-label="最高金额（万）" placeholder="不限" value="${escapeHtml(formatWanInput(bigDealMaxAmount()))}" />
          <span class="big-deal-range-unit">万</span>
        </div>
      </div>
      <div id="bigDealBody" class="big-deal-body">${renderBigDealListHtml()}</div>
    </section>`;
}

function renderTicksTapeSection() {
  return `
    <section class="metrics-section ticks-tape-section" id="ticksTapeSection">
      <div class="ticks-tape-head">
        <h4 class="metrics-section-title">分时成交</h4>
        <p id="ticksTapeMeta" class="ticks-tape-meta muted"></p>
      </div>
      <div id="ticksTapeBody" class="ticks-tape-body"></div>
    </section>`;
}

function tickTradeCount(row) {
  const n = Number(row?.count);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 1;
}

function refreshTicksTapeList() {
  const body = document.getElementById("ticksTapeBody");
  const meta = document.getElementById("ticksTapeMeta");
  if (!body) return;
  const all = ticksState.allItems || [];
  const total = all.length;
  const newest = total ? all[total - 1] : null;
  const bootstrapHint = ticksState.phase === "live" ? "分钟线兜底，等待逐笔成交…" : "仅分钟线数据";
  const metaText = (ticksState.bootstrap
    ? [ticksState.tradeDate || "", ticksState.source || "", bootstrapHint]
    : [ticksState.tradeDate || "", ticksState.cached ? "盘后缓存" : "", ticksState.source || "", total ? `${total}次分时成交` : ""]
  )
    .filter(Boolean)
    .join(" · ");
  if (meta) meta.textContent = metaText;

  const paintKey = [
    "tick-count-total",
    ticksState.loading ? "1" : "0",
    ticksState.bootstrap ? "1" : "0",
    total,
    newest?.time || "",
    newest?.price ?? "",
    newest?.volume ?? "",
    newest?.count ?? "",
  ].join(":");
  // 先比对指纹再 sort/拼表；切换成交分析时列表通常未变
  if (paintKey === body.dataset.paintKey && body.querySelector("tbody")) return;
  body.dataset.paintKey = paintKey;

  let html;
  if (ticksState.bootstrap) {
    const hint = ticksState.phase === "live" ? "正在加载逐笔成交…" : "暂无逐笔成交（当前仅有分钟线数据）";
    html = `<p class="muted metrics-loading">${hint}</p>`;
  } else if (ticksState.loading && !total) {
    html = `<p class="muted metrics-loading">正在加载成交明细…</p>`;
  } else if (!total) {
    html = isTicksHistoryView() ? "" : `<p class="muted">${ticksState.phase === "live" ? "等待成交" : "暂无成交明细"}</p>`;
  } else {
    const items = sortTapeByTimeAsc(all);
    const rows = items
      .map((row, index) => {
        const side = tickSideMeta(row);
        const tone = side.cls;
        const clock = tickClockSecond(row.time) || displayValue(row.time);
        const lots = Number(row.volume);
        const lotsText = Number.isFinite(lots) ? fmtVolLots(lots) : "-";
        const count = Number(row.count);
        const countText = Number.isFinite(count) && count > 1 ? `/${Math.round(count)}笔` : "";
        return `<tr class="${tone}" data-clock="${escapeHtml(clock)}" data-time="${escapeHtml(String(row.time || ""))}" data-tick-index="${index}">
          <td>${escapeHtml(clock)}</td>
          <td>${escapeHtml(fmtNum(row.price))}</td>
          <td>${escapeHtml(lotsText)}${countText ? `<span class="tick-lots-count">${escapeHtml(countText)}</span>` : ""}</td>
          <td><span class="big-deal-tag">${escapeHtml(side.text || "-")}</span></td>
        </tr>`;
      })
      .join("");
    html = `
      <div class="big-deal-scroll ticks-tape-scroll">
        <table class="big-deal-table">
          <thead>
            <tr>
              <th>时间</th>
              <th>成交价</th>
              <th>手数</th>
              <th>方向</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>`;
  }
  const scroller = body.querySelector(".ticks-tape-scroll");
  // 默认贴住最新成交；翻走后保持原位，syncTapeFollowState 会在静止 1 分钟后拉回最新
  const followLatest = body.dataset.tapeDetached !== "1";
  const prevTop = scroller?.scrollTop || 0;
  const prevHeight = scroller?.scrollHeight || 0;
  body.innerHTML = html;
  restoreTapeScroll(body.querySelector(".ticks-tape-scroll"), prevTop, prevHeight, followLatest);
  if (ticksState.linkPin && !ticksState.listHover) restoreTicksLinkPin();
  else syncTapeLinkHighlight();
}

/** 进入成交分析时把成交明细钉到最新一笔（live 常态）。 */
function pinTicksTapeToLatest() {
  pinTapeToLatest(document.getElementById("ticksTapeBody"));
}

/** 进入成交分析时把资金动向钉到最新一笔（live 常态）。 */
function pinBigDealTapeToLatest() {
  pinTapeToLatest(document.getElementById("bigDealBody"));
}

function flattenMetricRows(rows) {
  return (rows || []).flatMap((items) => items.filter(([, v]) => displayValue(v) !== "-"));
}

const VALUATION_HISTORY_FIELDS = {
  "市盈率(动)": "pe_dyn",
  "市盈率(静)": "pe_static",
  "市盈率(TTM)": "pe_ttm",
  市净率: "pb",
  "市销率(TTM)": "ps_ttm",
};

function valuationSeriesStats(items, key) {
  const vals = [];
  for (const item of items || []) {
    const n = Number(item?.[key]);
    if (Number.isFinite(n) && n > 0) vals.push(n);
  }
  if (!vals.length) return null;
  let high = vals[0];
  let low = vals[0];
  for (const v of vals) {
    if (v > high) high = v;
    if (v < low) low = v;
  }
  return { high, low, median: quantile(vals, 0.5) };
}

function valuationHistoryNote(label) {
  const key = VALUATION_HISTORY_FIELDS[label];
  if (!key) return "";
  const stats = valuationSeriesStats(peState.allItems, key);
  if (!stats) return "";
  return `历史最高 ${fmtNum(stats.high)}\n历史最低 ${fmtNum(stats.low)}\n中位数 ${fmtNum(stats.median)}`;
}

function renderFundamentalsRow(items) {
  if (!items.length) return "";
  return `<div class="fundamentals-row">
    <div class="company-metrics metrics-inline-row">${items.map(metricCell).join("")}</div>
  </div>`;
}

function readFundamentalsFolded() {
  try {
    return localStorage.getItem(FUNDAMENTALS_FOLD_KEY) === "1";
  } catch {
    return false;
  }
}

function persistFundamentalsFolded(folded) {
  try {
    localStorage.setItem(FUNDAMENTALS_FOLD_KEY, folded ? "1" : "0");
  } catch {
    /* ignore */
  }
}

function applyFundamentalsFold(folded) {
  const panel = els.fundamentalsPanel;
  if (!panel) return;
  panel.classList.toggle("is-collapsed", folded);
  const btn = document.getElementById("fundamentalsFoldBtn");
  if (!btn) return;
  btn.setAttribute("aria-expanded", folded ? "false" : "true");
  btn.setAttribute("aria-label", folded ? "展开基本信息" : "折叠基本信息");
  btn.title = folded ? "展开" : "折叠";
  btn.textContent = folded ? "▸" : "▾";
}

function bindFundamentalsFold() {
  const head = document.querySelector("#fundamentalsPanel .fundamentals-head");
  if (!head || head.dataset.bound === "1") return;
  head.dataset.bound = "1";
  head.addEventListener("click", (event) => {
    if (event.target.closest(".stat-cell")) return;
    const panel = els.fundamentalsPanel;
    if (!panel || panel.classList.contains("hidden")) return;
    const next = !panel.classList.contains("is-collapsed");
    applyFundamentalsFold(next);
    persistFundamentalsFolded(next);
  });
  applyFundamentalsFold(readFundamentalsFolded());
}

function renderFundamentals(stock = metricsStock) {
  const panel = els.fundamentalsPanel;
  const body = els.fundamentalsBody;
  if (!panel || !body) return;

  const mcap =
    stock.total_market_cap ||
    (stock.market_cap ? `${displayValue(stock.market_cap)}亿` : "");
  const valuation = flattenMetricRows([
    [
      ["市盈率(动)", stock.pe],
      ["市盈率(静)", stock.pe_static],
      ["市盈率(TTM)", stock.pe_ttm],
      ["市净率", stock.pb],
      ["市销率(TTM)", stock.ps_ttm],
      ["每股净资产", stock.bvps],
      ["股息(TTM)", stock.dividend_ttm],
      ["股息率", stock.dividend_yield],
    ],
  ]);
  const capital = flattenMetricRows([
    [
      ["总股本", stock.total_shares],
      ["流通股", stock.float_shares],
      ["自由流通股", stock.free_float_shares],
      ["上市时间", stock.list_date],
      ["注册资本", stock.registered_capital],
      ["发行股本", stock.issued_shares],
    ],
    [
      ["总市值", mcap],
      ["流通市值", stock.float_market_cap],
      ["自由流通市值", stock.free_float_market_cap],
    ],
  ]);
  const html = [
    renderFundamentalsRow(valuation.map((item) => [...item, "", valuationHistoryNote(item[0])])),
    renderFundamentalsRow(capital),
  ]
    .filter(Boolean)
    .join("");
  body.innerHTML = html;
  panel.classList.toggle("hidden", !html);
  applyFundamentalsFold(readFundamentalsFolded());
}

function renderMetrics(stock = metricsStock) {
  const panels = els.metricsPanels || els.metricsGrid;
  if (!panels) return;
  metricsStock = stock && typeof stock === "object" ? stock : metricsStock;
  renderFundamentals(metricsStock);

  const mounted = document.getElementById("bigDealBody") && document.getElementById("ticksTapeBody");
  if (mounted) {
    bindBigDealRange();
    bindTapeChartLink();
    bindTicksDayPicker();
    syncTicksDayInput();
    return;
  }

  const html = [renderTicksTapeSection(), renderBigDealSection()].filter(Boolean).join("");
  panels.innerHTML = html || `<p class="muted">暂无指标数据</p>`;
  bindBigDealRange();
  syncBigDealRangeInputs();
  bindTapeChartLink();
  bindTicksDayPicker();
  syncTicksDayInput();
  refreshTicksTapeList();
}

/* ============================ 技术分析（研判 · 五类日K） ============================ */
const TECH_CATS = ["basic", "trend", "momentum", "volume", "volatility"];
const TECH_EVAL_KEYS = {
  basic: ["均线", "局部极值"],
  trend: ["MACD", "ADX", "SAR"],
  momentum: ["RSI", "KDJ", "CCI"],
  volume: ["ADL", "CMF"],
  volatility: ["BOLL", "NATR"],
};
const TECH_SUBPLOT_DEFAULT = {
  basic: "volume",
  trend: "macd",
  momentum: "kdj",
  volume: "adl",
  volatility: "natr",
};
const TECH_LINE_COLORS = {
  rsi: "#f0b429",
  k: "#f0b429",
  d: "#7aa2f7",
  j: "#e07a5f",
  cci: "#2ad4b8",
  adx: "#f0b429",
  plus_di: "#e63946",
  minus_di: "#2a9d8f",
  adl: "#7aa2f7",
  cmf: "#2ad4b8",
  natr: "#e07a5f",
};
const TECH_TREND_FIELDS = {
  basic: [
    { series: "ma", key: "ma5", label: "MA5" },
    { series: "ma", key: "ma10", label: "MA10" },
    { series: "ma", key: "ma20", label: "MA20" },
  ],
  trend: [
    { series: "macd", key: "macd", label: "MACD" },
    { series: "adx", key: "adx", label: "ADX" },
    { series: "sar", key: "trend", label: "SAR", kind: "side" },
  ],
  momentum: [
    { series: "rsi", key: "rsi", label: "RSI" },
    { series: "kdj", key: "k", label: "K" },
    { series: "kdj", key: "j", label: "J" },
    { series: "cci", key: "cci", label: "CCI" },
  ],
  volume: [
    { series: "adl", key: "adl", label: "ADL" },
    { series: "cmf", key: "cmf", label: "CMF" },
  ],
  volatility: [
    { series: "boll", key: "bandwidth", label: "带宽" },
    { series: "natr", key: "natr", label: "NATR" },
  ],
};

const technicalState = {
  loading: false,
  error: "",
  data: null,
  loadedCode: "",
  allItems: [],
  series: {},
  viewStart: 0,
  viewSize: 90,
  lock: true,
  historyLoading: false,
  historyExhausted: false,
  hoverDate: null,
  bound: false,
  overlays: {
    basic: new Set(["ma3", "ma5", "ma10", "ma20", "ma60", "extrema"]),
    trend: new Set(["sar"]),
    momentum: new Set(),
    volume: new Set(),
    volatility: new Set(["boll"]),
  },
  subplot: { ...TECH_SUBPLOT_DEFAULT },
  localView: {},
};

function technicalEls() {
  return {
    page: document.getElementById("technicalAnalysisPage"),
    error: document.getElementById("technicalAnalysisError"),
    body: document.getElementById("technicalAnalysisBody"),
    empty: document.getElementById("technicalAnalysisEmpty"),
  };
}

function technicalFmtNum(v) {
  if (v == null) return "—";
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v);
  const abs = Math.abs(n);
  if (abs !== 0 && abs < 0.01) return n.toFixed(4);
  if (abs < 1000) return String(Math.round(n * 1000) / 1000);
  return String(Math.round(n * 100) / 100);
}

function techCard(cat) {
  return document.querySelector(`.tech-chart-card[data-tech-cat="${cat}"]`);
}

function techNormalizeDaily(rows) {
  return (Array.isArray(rows) ? rows : []).map((r) => {
    const t = String(r.time || r.date || "").slice(0, 10);
    return {
      ...r,
      time: t,
      date: t,
      open: Number(r.open),
      high: Number(r.high),
      low: Number(r.low),
      close: Number(r.close),
      volume: Number(r.volume) || 0,
    };
  }).filter((r) => r.time);
}

function techViewWindow(cat = null) {
  const all = technicalState.allItems || [];
  const total = all.length;
  const useLocal = cat && !technicalState.lock && technicalState.localView[cat];
  const src = useLocal ? technicalState.localView[cat] : technicalState;
  let size = Number(src.viewSize) || 90;
  if (size <= 0 || size > total) size = total || 90;
  const maxStart = Math.max(0, total - size);
  const start = Math.min(Math.max(0, Number(src.viewStart) || 0), maxStart);
  return {
    all,
    total,
    size,
    maxStart,
    start,
    items: total ? all.slice(start, start + size) : [],
  };
}

function techSetViewStart(next, { render = true, cat = null } = {}) {
  const win = techViewWindow(cat);
  const start = Math.min(Math.max(0, Number(next) || 0), win.maxStart);
  const prevStart = technicalState.lock || !cat
    ? technicalState.viewStart
    : technicalState.localView[cat]?.viewStart ?? technicalState.viewStart;
  if (technicalState.lock || !cat) {
    technicalState.viewStart = start;
  } else {
    const loc = technicalState.localView[cat] || {
      viewStart: technicalState.viewStart,
      viewSize: technicalState.viewSize,
    };
    loc.viewStart = start;
    technicalState.localView[cat] = loc;
  }
  if (render) renderAllTechCharts();
  if (start <= 0 && Number(next) < prevStart && !technicalState.historyExhausted) {
    void loadOlderTechnicalAnalysis({ mode: "pan" });
  }
}

function techZoomViewport(anchorRatio, factor, { render = true, cat = null } = {}) {
  const win = techViewWindow(cat);
  if (win.total <= 0) return;
  const minSize = 20;
  const maxSize = win.total;
  const ratioRaw = Number(anchorRatio);
  const ratio = Math.min(1, Math.max(0, Number.isFinite(ratioRaw) ? ratioRaw : 0.5));
  // 与 K线分析一致：factor>1 显示更多日K（缩小），factor<1 放大
  let nextSize = Math.round(win.size * factor);
  nextSize = Math.min(maxSize, Math.max(minSize, nextSize));
  const anchorIndex = win.start + ratio * win.size;
  let nextStart = Math.round(anchorIndex - ratio * nextSize);
  nextStart = Math.min(Math.max(0, nextStart), Math.max(0, win.total - nextSize));
  if (technicalState.lock || !cat) {
    technicalState.viewSize = nextSize;
    technicalState.viewStart = nextStart;
  } else {
    technicalState.localView[cat] = { viewStart: nextStart, viewSize: nextSize };
  }
  if (render) renderAllTechCharts(cat && !technicalState.lock ? cat : null);
  if (factor > 1 && !technicalState.historyExhausted) {
    const capped = nextSize >= win.total || nextStart <= 15 || nextStart + nextSize >= win.total - 5;
    if (capped) void loadOlderTechnicalAnalysis({ mode: "zoom" });
  }
}

function techPanByPixels(dx, canvasWidth, cat) {
  const win = techViewWindow(cat);
  if (win.maxStart <= 0 || win.size <= 0) return false;
  const useMetric = cat !== "basic";
  const layout = chartLayout(canvasWidth, techChartHeight(cat, 300), {
    combo: useMetric,
    fundflow: useMetric,
    padLeft: cat === "basic" ? 34 : 52,
  });
  const barW = layout.price.w / win.size;
  if (barW <= 0) return false;
  const deltaBars = Math.round(-dx / barW);
  if (!deltaBars) return false;
  techSetViewStart(win.start + deltaBars, { render: true, cat });
  return true;
}

function techSyncScrollBar(cat) {
  const card = techCard(cat);
  if (!card) return;
  const bar = card.querySelector("[data-tech-scroll]");
  const wrap = card.querySelector("[data-tech-axis]");
  const win = techViewWindow(cat);
  const canScroll = win.total > win.size && win.maxStart > 0;
  if (wrap) wrap.classList.toggle("is-disabled", !canScroll);
  if (!bar) return;
  bar.disabled = !canScroll;
  bar.min = "0";
  bar.max = String(Math.max(0, win.maxStart));
  bar.value = String(win.start);
  const ratio = win.total > 0 ? Math.min(1, win.size / win.total) : 1;
  bar.style.setProperty("--thumb-w", `${Math.max(28, Math.round(48 + ratio * 72))}px`);
}

function techMaBundle(cat, start, size) {
  const bundle = getKlineMaBundle(technicalState.allItems, start, size, TECH_MA_LINES);
  const visibleSet = technicalState.overlays.basic || new Set();
  if (cat !== "basic") {
    return { full: bundle.full, visible: {}, lines: TECH_MA_LINES };
  }
  const visible = {};
  for (const line of TECH_MA_LINES) {
    visible[line.key] = visibleSet.has(line.key) ? bundle.visible[line.key] || [] : [];
  }
  return { full: bundle.full, visible, lines: TECH_MA_LINES };
}

function techAlignedSeries(key, items) {
  // series 行只有 date；alignMetricsToKline / itemAxisDate 只读 time
  const rows = (technicalState.series?.[key] || []).map((r) => ({
    ...r,
    time: r.time || r.date,
  }));
  return alignMetricsToKline(items, rows);
}

/** 通用指标副图：多折线 + 可选参考水平线 */
function drawTechLinePane(ctx, layout, items, colors, hoverIndex, {
  keys = [],
  keyColors = {},
  levels = [],
  centerZero = false,
  fixedMin = null,
  fixedMax = null,
} = {}) {
  const n = items.length;
  if (!n || !keys.length) return false;
  const { price } = layout;
  const values = [];
  for (const d of items) {
    for (const k of keys) {
      const v = Number(d?.[k]);
      if (Number.isFinite(v)) values.push(v);
    }
  }
  if (!values.length) return false;

  let lo;
  let hi;
  if (Number.isFinite(fixedMin) && Number.isFinite(fixedMax)) {
    lo = fixedMin;
    hi = fixedMax;
  } else {
    lo = Math.min(...values);
    hi = Math.max(...values);
    if (centerZero) {
      const peak = Math.max(Math.abs(lo), Math.abs(hi), 1e-6);
      lo = -peak;
      hi = peak;
    } else if (hi <= lo) {
      lo -= 1;
      hi += 1;
    }
  }
  const priceScale = buildPriceScale(lo, hi, {
    tickCount: priceScaleTickCount(price.h),
    padRatio: centerZero ? 0.08 : 0.06,
    center: centerZero ? 0 : undefined,
  });
  const yAt = (p) =>
    price.y + ((priceScale.max - p) / (priceScale.max - priceScale.min || 1)) * price.h;
  const slot = price.w / n;
  const xAt = (i) => price.x + (i + 0.5) * slot;

  const yTicks = (priceScale.ticks || []).map(yAt);
  const xTicks = [0, 0.5, 1].map((t) => price.x + price.w * t);
  drawGrid(ctx, price, yTicks, xTicks, colors);

  ctx.save();
  ctx.fillStyle = colors.muted || "#8494a8";
  ctx.font = '10px "JetBrains Mono", Consolas, monospace';
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const tick of priceScale.ticks || []) {
    const v = Number(tick);
    if (!Number.isFinite(v)) continue;
    const label = Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2);
    ctx.fillText(label, price.x - 6, yAt(v));
  }
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(price.x, price.y, price.w, price.h);
  ctx.clip();

  for (const level of levels) {
    const y = yAt(level);
    ctx.strokeStyle = "rgba(132, 148, 168, 0.45)";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(price.x, y);
    ctx.lineTo(price.x + price.w, y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (centerZero) {
    const y0 = yAt(0);
    ctx.strokeStyle = colors.muted || "#8494a8";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(price.x, y0);
    ctx.lineTo(price.x + price.w, y0);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  for (const key of keys) {
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < n; i += 1) {
      const v = Number(items[i]?.[key]);
      if (!Number.isFinite(v)) {
        started = false;
        continue;
      }
      const x = xAt(i);
      const y = yAt(v);
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = keyColors[key] || TECH_LINE_COLORS[key] || "#2ad4b8";
    ctx.lineWidth = 1.35;
    ctx.stroke();
  }

  if (hoverIndex != null && hoverIndex >= 0 && hoverIndex < n) {
    const x = xAt(hoverIndex);
    ctx.strokeStyle = colors.cross;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x, price.y);
    ctx.lineTo(x, price.y + price.h);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const key of keys) {
      const v = Number(items[hoverIndex]?.[key]);
      if (!Number.isFinite(v)) continue;
      ctx.fillStyle = keyColors[key] || TECH_LINE_COLORS[key] || "#2ad4b8";
      ctx.beginPath();
      ctx.arc(x, yAt(v), 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  return true;
}

function techPaintSubplot(ctx, metricPane, items, colors, hoverIndex, subplot) {
  const metricColors = {
    accent: cssVar("--accent", "#2ad4b8"),
    muted: colors.muted,
    up: colors.up,
    down: colors.down,
    grid: colors.grid,
    cross: colors.cross,
  };
  if (subplot === "macd") {
    return drawMacdPane(
      ctx,
      metricPane,
      techAlignedSeries("macd", items),
      metricColors,
      hoverIndex
    );
  }
  if (subplot === "adx") {
    return drawTechLinePane(ctx, metricPane, techAlignedSeries("adx", items), metricColors, hoverIndex, {
      keys: ["adx", "plus_di", "minus_di"],
      levels: [25],
    });
  }
  if (subplot === "rsi") {
    return drawTechLinePane(ctx, metricPane, techAlignedSeries("rsi", items), metricColors, hoverIndex, {
      keys: ["rsi"],
      fixedMin: 0,
      fixedMax: 100,
      levels: [30, 70],
    });
  }
  if (subplot === "kdj") {
    return drawTechLinePane(ctx, metricPane, techAlignedSeries("kdj", items), metricColors, hoverIndex, {
      keys: ["k", "d", "j"],
      levels: [20, 80],
    });
  }
  if (subplot === "cci") {
    return drawTechLinePane(ctx, metricPane, techAlignedSeries("cci", items), metricColors, hoverIndex, {
      keys: ["cci"],
      levels: [-100, 100],
    });
  }
  if (subplot === "adl") {
    return drawTechLinePane(ctx, metricPane, techAlignedSeries("adl", items), metricColors, hoverIndex, {
      keys: ["adl"],
    });
  }
  if (subplot === "cmf") {
    return drawTechLinePane(ctx, metricPane, techAlignedSeries("cmf", items), metricColors, hoverIndex, {
      keys: ["cmf"],
      centerZero: true,
      levels: [-0.1, 0.1],
    });
  }
  if (subplot === "natr") {
    return drawTechLinePane(ctx, metricPane, techAlignedSeries("natr", items), metricColors, hoverIndex, {
      keys: ["natr"],
    });
  }
  return false;
}

function techHoverIndexFromDate(items, date) {
  if (!date || !items.length) return null;
  const d = String(date).slice(0, 10);
  const idx = items.findIndex((row) => String(row.time || row.date || "").slice(0, 10) === d);
  return idx >= 0 ? idx : null;
}

function techUpdateHoverCard(cat, hoverIndex, evt, { absolute = false } = {}) {
  const card = techCard(cat);
  if (!card) return;
  const hoverEl = card.querySelector("[data-tech-hover]");
  if (!hoverEl) return;
  const win = techViewWindow(cat);
  const all = technicalState.allItems || [];
  const source = absolute ? all : win.items;
  if (hoverIndex == null || hoverIndex < 0 || hoverIndex >= source.length) {
    hoverEl.classList.add("hidden");
    hoverEl.setAttribute("aria-hidden", "true");
    hoverEl.innerHTML = "";
    return;
  }
  const d = source[hoverIndex];
  const absIndex = absolute
    ? Math.min(hoverIndex, Math.max(0, all.length - 1))
    : Math.min(Math.max(win.start + hoverIndex, 0), Math.max(0, all.length - 1));
  const overlays = technicalState.overlays[cat] || new Set();
  const row = (label, valueHtml, valueCls = "") =>
    `<span class="chart-hover-item"><span class="k">${escapeHtml(label)}</span><span class="v ${valueCls}">${valueHtml}</span></span>`;
  const pctText = (pct) => {
    if (pct == null || !Number.isFinite(Number(pct))) return null;
    const n = Number(pct);
    const cls = n > 0 ? "change-up" : n < 0 ? "change-down" : "";
    const sign = n > 0 ? "+" : "";
    return { text: `${sign}${n.toFixed(2)}%`, cls: `chart-hover-pct ${cls}` };
  };
  let pct = Number(d.pct_chg);
  if ((!Number.isFinite(pct) || pct === 0) && absIndex > 0) {
    const prevClose = Number(all[absIndex - 1]?.close);
    const close = Number(d.close);
    if (Number.isFinite(prevClose) && prevClose && Number.isFinite(close)) pct = ((close - prevClose) / prevClose) * 100;
  }
  const closeCls = Number.isFinite(pct) && pct > 0 ? "change-up" : Number.isFinite(pct) && pct < 0 ? "change-down" : "";
  const p = pctText(pct);
  const quoteRows = [
    row("开盘", escapeHtml(fmtNum(d.open))),
    row("最低", escapeHtml(fmtNum(d.low))),
    row("最高", escapeHtml(fmtNum(d.high))),
    row("收盘", escapeHtml(fmtNum(d.close)), closeCls),
    p ? row("涨跌幅", escapeHtml(p.text), p.cls) : "",
    row("成交量", escapeHtml(fmtVol(d.volume))),
  ].filter(Boolean);

  const { full: maFull } = getKlineMaBundle(all, win.start, win.size, TECH_MA_LINES);
  const auxRows = TECH_MA_LINES.filter((line) => cat === "basic" && overlays.has(line.key))
    .map((line) => {
      const value = maPoint(maFull[line.key] || [], absIndex);
      if (value == null) return "";
      return row(line.label, `<span style="color:${line.color}">${escapeHtml(fmtNum(value))}</span>`);
    })
    .filter(Boolean);
  const alignedHit = (seriesKey) => techAlignedSeries(seriesKey, [d])[0] || null;
  const detailRows = [];
  if (cat === "basic") {
    const tone = (value) => (value > 0 ? "change-up" : value < 0 ? "change-down" : "");
    const close = Number(d.close);
    const prevClose = Number(all[absIndex - 1]?.close);
    const mas = TECH_MA_LINES.map((line) => Number((maFull[line.key] || [])[absIndex]))
      .filter((value) => Number.isFinite(value));
    if (mas.length >= 2 && close > 0) {
      const sign = (value) => (value > 0 ? 1 : value < 0 ? -1 : 0);
      const dir = mas.slice(1).reduce((sum, value, i) => sum + sign(mas[i] - value), 0) / (mas.length - 1);
      const spread = (Math.max(...mas) - Math.min(...mas)) / close;
      detailRows.push(row("dir", escapeHtml(technicalFmtNum(dir)), tone(dir)));
      detailRows.push(row("spread", escapeHtml(technicalFmtNum(spread))));
    }
    for (const line of TECH_MA_LINES) {
      if (!overlays.has(line.key)) continue;
      const values = maFull[line.key] || [];
      const curMa = Number(values[absIndex]);
      const prevMa = Number(values[absIndex - 1]);
      const prev2Ma = Number(values[absIndex - 2]);
      const period = String(line.key).replace(/^ma/, "");
      const slope = Number.isFinite(curMa) && Number.isFinite(prevMa) && close
        ? (curMa - prevMa) / close
        : null;
      const prevSlope = Number.isFinite(prevMa) && Number.isFinite(prev2Ma) && prevClose
        ? (prevMa - prev2Ma) / prevClose
        : null;
      const accel = slope != null && prevSlope != null ? slope - prevSlope : null;
      const diff = Number.isFinite(curMa) && Number.isFinite(close) ? close - curMa : null;
      if (slope != null) detailRows.push(row(`斜率${period}`, escapeHtml(technicalFmtNum(slope)), tone(slope)));
      if (accel != null) detailRows.push(row(`加速${period}`, escapeHtml(technicalFmtNum(accel)), tone(accel)));
      if (diff != null) detailRows.push(row(`差值${period}`, escapeHtml(technicalFmtNum(diff)), tone(diff)));
    }
  }
  if (cat === "trend" && overlays.has("sar")) {
    const hit = alignedHit("sar");
    if (hit) auxRows.push(...sarHoverRows(hit, row));
  }
  if (cat === "volatility" && overlays.has("boll")) {
    const hit = alignedHit("boll");
    if (hit) auxRows.push(...bollHoverRows(hit, row));
  }
  const subplot = technicalState.subplot[cat] || TECH_SUBPLOT_DEFAULT[cat];
  if (subplot === "macd") {
    const hit = alignedHit("macd");
    if (hit) auxRows.push(...macdHoverRows(hit, row, { histLabel: "MACD" }));
  } else if (subplot === "adx") {
    const hit = alignedHit("adx");
    if (hit) auxRows.push(...adxHoverRows(hit, row));
  } else if (subplot && subplot !== "volume") {
    const hit = alignedHit(subplot);
    if (hit) {
      const labels = {
        rsi: [["rsi", "RSI"]],
        kdj: [["k", "K"], ["d", "D"], ["j", "J"]],
        cci: [["cci", "CCI"]],
        adl: [["adl", "ADL"]],
        cmf: [["cmf", "CMF"]],
        natr: [["natr", "NATR"]],
      }[subplot] || [];
      for (const [key, label] of labels) {
        const value = Number(hit[key]);
        if (Number.isFinite(value)) auxRows.push(row(label, escapeHtml(technicalFmtNum(value))));
      }
    }
  }
  const line = (items, withTime = false) =>
    `<div class="chart-hover-card-rows chart-hover-card-rows--inline">${
      withTime ? `<span class="chart-hover-card-time">${escapeHtml(String(d.time || "").slice(0, 10))}</span>` : ""
    }${items.join("")}</div>`;
  hoverEl.innerHTML = `<div class="chart-hover-card-stack">${line(quoteRows, true)}${
    auxRows.length ? line(auxRows) : ""
  }${detailRows.length ? line(detailRows) : ""}</div>`;
  hoverEl.classList.remove("hidden");
  hoverEl.setAttribute("aria-hidden", "false");
}

function techHideHover(cat) {
  const all = technicalState.allItems || [];
  // 与 K线分析一致：离开图表后回落到最新一根日K的数据
  techUpdateHoverCard(cat, all.length ? all.length - 1 : null, null, { absolute: true });
}

/** 均线下方格子阵列：一列对应一根日K，10 行依次为 3/5/10/20/60 斜率与价差 */
function drawTechMaGrid(ctx, rect, items, win, maFull, colors, hoverIndex, layout) {
  const { x, y, w, h } = rect;
  if (!items.length || w <= 0 || h <= 0 || !layout?.price) return;
  ctx.save();

  ctx.fillStyle = "rgba(9, 15, 24, 0.92)";
  ctx.fillRect(x, y, w, h);

  const headerH = 6;

  const bodyY = y + headerH;
  const bodyH = Math.max(0, h - headerH - 4);
  const rowH = bodyH / 10;
  const plotX = layout.price.x;
  const plotW = layout.price.w;
  const slot = plotW / items.length;
  const square = Math.max(2, Math.min(slot - 2, rowH - 3));

  ctx.fillStyle = "rgba(255, 255, 255, 0.018)";
  ctx.fillRect(plotX, bodyY, plotW, rowH * 5);
  ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
  ctx.fillRect(plotX, bodyY + rowH * 5, plotW, rowH * 5);
  ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
  ctx.fillRect(x + 1, bodyY, 2, rowH * 5);
  ctx.fillStyle = "rgba(255, 255, 255, 0.3)";
  ctx.fillRect(x + 1, bodyY + rowH * 5, 2, rowH * 5);
  ctx.font = '9px "Noto Sans SC", sans-serif';
  ctx.fillStyle = colors.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const rowLabels = ["斜3", "斜5", "斜10", "斜20", "斜60", "差3", "差5", "差10", "差20", "差60"];
  for (let r = 0; r < 10; r += 1) {
    ctx.fillText(rowLabels[r], x + 5, bodyY + (r + 0.5) * rowH);
  }

  if (hoverIndex != null && hoverIndex >= 0 && hoverIndex < items.length) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
    ctx.fillRect(plotX + hoverIndex * slot, bodyY, slot, bodyH);
  }

  for (let i = 0; i < items.length; i += 1) {
    const absIndex = win.start + i;
    const close = Number(items[i]?.close);
    const cx = plotX + (i + 0.5) * slot;
    for (let r = 0; r < 10; r += 1) {
      const line = TECH_MA_LINES[r % 5];
      const series = maFull[line.key] || [];
      const ma = Number(series[absIndex]);
      let value = null;
      if (Number.isFinite(ma) && Number.isFinite(close)) {
        if (r < 5) {
          const prev = Number(series[absIndex - 1]);
          if (Number.isFinite(prev) && close) value = (ma - prev) / close;
        } else {
          value = close - ma;
        }
      }
      if (value == null) continue;
      ctx.fillStyle = value >= 0 ? "#742a33" : "#1f5c3b";
      const sy = bodyY + r * rowH + (rowH - square) / 2;
      ctx.fillRect(cx - square / 2, sy, square, square);
    }
  }

  ctx.fillStyle = "rgba(132, 148, 168, 0.55)";
  ctx.fillRect(plotX, bodyY + rowH * 5 - 1, plotW, 1);
  ctx.restore();
}

function renderTechChart(cat, hoverIndex = null) {
  const card = techCard(cat);
  if (!card || card.hidden) return;
  const canvas = card.querySelector("[data-tech-canvas]");
  const wrap = card.querySelector("[data-tech-wrap]");
  const empty = card.querySelector("[data-tech-empty]");
  if (!canvas || !wrap) return;

  const win = techViewWindow(cat);
  const items = win.items;
  techSyncScrollBar(cat);

  if (!items.length) {
    if (empty) empty.classList.remove("hidden");
    techUpdateHoverCard(cat, null);
    return;
  }
  if (empty) empty.classList.add("hidden");

  let hi = hoverIndex;
  if (hi == null && technicalState.hoverDate) {
    hi = techHoverIndexFromDate(items, technicalState.hoverDate);
  }
  if (hi == null) {
    const all = technicalState.allItems || [];
    if (all.length) techUpdateHoverCard(cat, all.length - 1, null, { absolute: true });
  }

  const dpr = window.devicePixelRatio || 1;
  const cssW = Math.max(320, wrap.clientWidth || 640);
  const cssH = Math.max(240, wrap.clientHeight || 280);
  canvas.width = Math.floor(cssW * dpr);
  canvas.height = Math.floor(cssH * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const colors = chartColors();
  paintChartFrame(ctx, cssW, cssH, colors);
  const subplot = technicalState.subplot[cat] || TECH_SUBPLOT_DEFAULT[cat];
  // 基础类副图仅成交量 → combo=false；其余四类 = 价+量+指标区
  const useMetric = subplot !== "volume";
  const chartH = techChartHeight(cat, cssH);
  const layout = chartLayout(cssW, chartH, {
    combo: useMetric,
    fundflow: useMetric,
    padLeft: cat === "basic" ? 34 : 52,
  });

  const overlays = technicalState.overlays[cat] || new Set();
  const maBundle = techMaBundle(cat, win.start, win.size);
  const extrema = cat === "basic" && overlays.has("extrema")
    ? (technicalState.series.extrema || [])
    : null;
  const sarAligned = cat === "trend" && overlays.has("sar")
    ? techAlignedSeries("sar", items)
    : null;
  const bollAligned = cat === "volatility" && overlays.has("boll")
    ? techAlignedSeries("boll", items)
    : null;

  drawKlineChart(
    ctx,
    layout,
    items,
    "day",
    colors,
    hi,
    maBundle,
    extrema,
    null,
    sarAligned,
    bollAligned
  );

  if (cat === "basic") {
    drawTechMaGrid(
      ctx,
      { x: 0, y: chartH, w: cssW, h: cssH - chartH },
      items,
      win,
      maBundle.full,
      colors,
      hi,
      layout
    );
  }

  if (useMetric && layout.pe) {
    const metricPane = {
      price: layout.pe,
      volume: { x: layout.pe.x, y: layout.pe.y + layout.pe.h, w: layout.pe.w, h: 0 },
    };
    const painted = techPaintSubplot(ctx, metricPane, items, colors, hi, subplot);
    if (!painted) {
      drawPaneCenterLabel(ctx, layout.pe, `暂无 ${String(subplot).toUpperCase()}`, {
        muted: colors.muted,
      });
    }
  }
}

function renderAllTechCharts(onlyCat = null) {
  const cats = onlyCat ? [onlyCat] : TECH_CATS;
  for (const cat of cats) renderTechChart(cat);
}

function techLastSeriesPoint(seriesKey, key) {
  const rows = technicalState.series?.[seriesKey] || [];
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const value = Number(rows[i]?.[key]);
    if (Number.isFinite(value)) return { value, index: i, rows };
  }
  return null;
}

function techDirection(cur, prev) {
  if (!Number.isFinite(cur) || !Number.isFinite(prev)) {
    return { arrow: "→", tone: "flat" };
  }
  const diff = cur - prev;
  const eps = Math.max(1e-4, Math.abs(prev) * 0.001);
  if (diff > eps) return { arrow: "↑", tone: "up" };
  if (diff < -eps) return { arrow: "↓", tone: "down" };
  return { arrow: "→", tone: "flat" };
}

function techIndicatorTrend({ series, key, kind }) {
  const last = techLastSeriesPoint(series, key);
  if (!last) return { arrow: "→", tone: "flat", text: "—" };
  if (kind === "side") {
    if (last.value > 0) return { arrow: "↑", tone: "up", text: "多头" };
    if (last.value < 0) return { arrow: "↓", tone: "down", text: "空头" };
    return { arrow: "→", tone: "flat", text: "未定" };
  }
  if (!last.index) return { arrow: "→", tone: "flat", text: technicalFmtNum(last.value) };
  const prev = Number(last.rows[last.index - 1]?.[key]);
  return { ...techDirection(last.value, prev), text: technicalFmtNum(last.value) };
}

function techCategoryTrend(cat) {
  const evals = technicalState.data?.evaluation || {};
  const text = (TECH_EVAL_KEYS[cat] || [])
    .map((key) => `${key} ${evals[key] || ""}`)
    .join(" ");
  if (/偏空|空头|流出|下行|弱势区|超卖|跌破下轨|绿柱|背离/.test(text)) {
    return { arrow: "↓", tone: "down", label: "偏弱" };
  }
  if (/偏多|多头|流入|上行|强势区|超买|突破上轨|沿上轨|红柱|趋势强|走强/.test(text)) {
    return { arrow: "↑", tone: "up", label: "偏强" };
  }
  return { arrow: "→", tone: "flat", label: "震荡" };
}

function techTrendMeta(cat) {
  const summary = techCategoryTrend(cat);
  const indicators = (TECH_TREND_FIELDS[cat] || []).map((field) => {
    const trend = techIndicatorTrend(field);
    return `${field.label} ${trend.text}${trend.arrow}`;
  });
  return `${summary.arrow} ${summary.label}${indicators.length ? ` · ${indicators.join(" ")}` : ""}`;
}

function techApplyEvalTexts() {
  const evals = technicalState.data?.evaluation || {};
  for (const cat of TECH_CATS) {
    const card = techCard(cat);
    const el = card?.querySelector("[data-tech-eval]");
    if (!el) continue;
    const keys = TECH_EVAL_KEYS[cat] || [];
    const text = keys
      .map((k) => {
        const raw = evals[k];
        if (!raw) return "";
        // 卡头只留一句短评，去掉冗长数值尾巴
        const short = String(raw).split("（")[0].trim();
        return `${k} ${short}`;
      })
      .filter(Boolean)
      .join(" · ");
    el.textContent = [techTrendMeta(cat), text].filter(Boolean).join("｜");
  }
}

function techShowCards(show) {
  const box = technicalEls();
  if (box.empty) {
    box.empty.hidden = Boolean(show);
    box.empty.classList.toggle("hidden", Boolean(show));
  }
  for (const cat of TECH_CATS) {
    const card = techCard(cat);
    if (!card) continue;
    // 同时用 hidden + class：.chart-card 的 display:flex 会盖掉原生 [hidden]
    card.hidden = !show;
    card.classList.toggle("is-tech-pending", !show);
  }
}

/** 以 K线分析「走势」日K画布为基准，同步五张技术分析图的宽高 */
function syncTechChartSizeFromLc() {
  const body = technicalEls().body;
  const lcWrap = document.getElementById("lcChartWrap");
  if (!body || !lcWrap) return false;
  const rect = lcWrap.getBoundingClientRect();
  const width = Math.round(rect.width);
  const height = Math.round(rect.height);
  if (width < 320 || height < 200) return false;
  body.style.setProperty("--tech-chart-w", `${width}px`);
  body.style.setProperty("--tech-chart-h", `${height}px`);
  return true;
}

function techSchedulePaint() {
  window.requestAnimationFrame(() => {
    syncTechChartSizeFromLc();
    renderAllTechCharts();
    window.requestAnimationFrame(() => {
      syncTechChartSizeFromLc();
      renderAllTechCharts();
    });
  });
}

function renderTechnicalAnalysis() {
  const box = technicalEls();
  if (!box.body) return;
  if (technicalState.error) {
    if (box.error) {
      box.error.textContent = technicalState.error;
      box.error.classList.remove("hidden");
    }
    techShowCards(false);
    if (box.empty) {
      box.empty.hidden = false;
      box.empty.classList.remove("hidden");
      box.empty.textContent = "加载失败";
    }
    return;
  }
  if (box.error) box.error.classList.add("hidden");

  const data = technicalState.data;
  if (!data) {
    techShowCards(false);
    if (box.empty) {
      box.empty.hidden = false;
      box.empty.classList.remove("hidden");
      box.empty.textContent = "打开本页后加载日线与五类指标…";
    }
    return;
  }

  techShowCards(true);
  syncTechChartSizeFromLc();
  techApplyEvalTexts();
  setupTechnicalCharts();
  // 解除 hidden 后需等布局完成再画，否则 canvas 空白
  techSchedulePaint();
}

function techPointerIndex(cat, evt) {
  const card = techCard(cat);
  const canvas = card?.querySelector("[data-tech-canvas]");
  const wrap = card?.querySelector("[data-tech-wrap]");
  const items = techViewWindow(cat).items;
  if (!canvas || !wrap || !items.length) return null;
  const rect = canvas.getBoundingClientRect();
  const x = evt.clientX - rect.left;
  const y = evt.clientY - rect.top;
  const chartH = techChartHeight(cat, rect.height);
  if (y > chartH) return null;
  const subplot = technicalState.subplot[cat] || TECH_SUBPLOT_DEFAULT[cat];
  const useMetric = subplot !== "volume";
  const layout = chartLayout(rect.width, chartH, {
    combo: useMetric,
    fundflow: useMetric,
    padLeft: cat === "basic" ? 34 : 52,
  });
  if (x < layout.price.x || x > layout.price.x + layout.price.w) return null;
  const t = (x - layout.price.x) / layout.price.w;
  return Math.min(items.length - 1, Math.max(0, Math.floor(t * items.length)));
}

function setupTechnicalCharts() {
  if (technicalState.bound) return;
  const box = technicalEls();
  if (!box.body) return;
  technicalState.bound = true;

  for (const cat of TECH_CATS) {
    const card = techCard(cat);
    if (!card) continue;
    const canvas = card.querySelector("[data-tech-canvas]");
    const wrap = card.querySelector("[data-tech-wrap]");
    const scrollBar = card.querySelector("[data-tech-scroll]");
    const subplotSel = card.querySelector("[data-tech-subplot]");
    const overlayWrap = card.querySelector("[data-tech-overlays]");

    if (subplotSel) {
      subplotSel.value = technicalState.subplot[cat] || TECH_SUBPLOT_DEFAULT[cat];
      subplotSel.addEventListener("change", () => {
        technicalState.subplot[cat] = subplotSel.value;
        renderTechChart(cat);
      });
    }

    overlayWrap?.querySelectorAll(".fundflow-legend-item input[type=checkbox]").forEach((input) => {
      input.addEventListener("change", () => {
        const key = input.closest(".fundflow-legend-item")?.getAttribute("data-series");
        if (!key) return;
        const set = technicalState.overlays[cat] || new Set();
        if (input.checked) set.add(key);
        else set.delete(key);
        technicalState.overlays[cat] = set;
        renderTechChart(cat);
      });
    });

    bindChartPaneInteractions({
      canvas,
      wrap,
      scrollBar,
      hideHover: () => {
        technicalState.hoverDate = null;
        techHideHover(cat);
      },
      updateHover: (idx, evt) => {
        const items = techViewWindow(cat).items;
        const d = items[idx];
        technicalState.hoverDate = d ? String(d.time || "").slice(0, 10) : null;
        techUpdateHoverCard(cat, idx, evt);
        if (technicalState.lock) {
          for (const other of TECH_CATS) {
            if (other === cat) continue;
            renderTechChart(other, techHoverIndexFromDate(techViewWindow(other).items, technicalState.hoverDate));
            techUpdateHoverCard(other, techHoverIndexFromDate(techViewWindow(other).items, technicalState.hoverDate), null);
          }
        }
      },
      render: (idx) => {
        if (technicalState.lock) renderAllTechCharts();
        else renderTechChart(cat, idx);
      },
      pointerIndexAt: (evt) => techPointerIndex(cat, evt),
      panByPixels: (dx, width) => techPanByPixels(dx, width, cat),
      viewWindow: () => {
        const w = techViewWindow(cat);
        return { ...w, full: false, span: 0 };
      },
      setViewStart: (next, opts) => techSetViewStart(next, { ...opts, cat }),
      zoomViewport: (anchor, factor, opts) => techZoomViewport(anchor, factor, { ...opts, cat }),
      syncScrollBar: () => {
        if (technicalState.lock) TECH_CATS.forEach(techSyncScrollBar);
        else techSyncScrollBar(cat);
      },
      layoutPctAxis: () => false,
      layoutCompact: false,
      chartHeightFor: (rect) => techChartHeight(cat, rect.height),
      padLeftFor: () => (cat === "basic" ? 34 : 52),
    });
  }

  // K线分析画布尺寸随窗口变化，五张技术分析图同步跟随
  const lcWrap = document.getElementById("lcChartWrap");
  if (typeof ResizeObserver !== "undefined" && lcWrap) {
    let sizeFrame = 0;
    const sizeObserver = new ResizeObserver(() => {
      window.cancelAnimationFrame(sizeFrame);
      sizeFrame = window.requestAnimationFrame(() => {
        if (syncTechChartSizeFromLc()) renderAllTechCharts();
      });
    });
    sizeObserver.observe(lcWrap);
  } else {
    window.addEventListener("resize", () => {
      if (syncTechChartSizeFromLc()) renderAllTechCharts();
    });
  }
}

async function loadOlderTechnicalAnalysis({ mode = "zoom" } = {}) {
  if (!code || technicalState.loading || technicalState.historyLoading || technicalState.historyExhausted) return;
  const current = technicalState.allItems || [];
  if (!current.length) return;
  const first = String(current[0]?.time || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(first)) {
    technicalState.historyExhausted = true;
    return;
  }
  technicalState.historyLoading = true;
  try {
    const endDay = shiftIsoDate(first, -1);
    const qs = new URLSearchParams();
    qs.set("code", code);
    qs.set("adjust", "qfq");
    qs.set("end", endDay || first);
    qs.set("daily_limit", "0");
    qs.set("extrema_layers", "3");
    const json = await api(`/api/stocks/technical-analysis?${qs.toString()}`);
    const existingDates = new Set(current.map((row) => String(row.time || row.date || "").slice(0, 10)));
    const seen = new Set();
    const fresh = techNormalizeDaily(json?.data?.daily)
      .filter((row) => row.time < first)
      .filter((row) => {
        if (seen.has(row.time) || existingDates.has(row.time)) return false;
        seen.add(row.time);
        return true;
      });
    if (!fresh.length) {
      technicalState.historyExhausted = true;
      return;
    }

    const incomingSeries = json?.data?.series || {};
    const mergedSeries = {};
    const keys = new Set([
      ...Object.keys(technicalState.series || {}),
      ...Object.keys(incomingSeries),
    ]);
    const rowKey = (key, row) => {
      const date = String(row?.date || row?.time || "").slice(0, 10);
      return key === "extrema" ? `${date}|${row?.type}|${row?.layer}` : date;
    };
    for (const key of keys) {
      const map = new Map();
      for (const row of technicalState.series?.[key] || []) {
        const k = rowKey(key, row);
        if (k && !String(k).startsWith("|")) map.set(k, row);
      }
      for (const row of incomingSeries[key] || []) {
        const date = String(row?.date || row?.time || "").slice(0, 10);
        if (date >= first) continue;
        const k = rowKey(key, row);
        if (k && !String(k).startsWith("|") && !map.has(k)) map.set(k, row);
      }
      mergedSeries[key] = [...map.values()].sort((a, b) =>
        String(a.date || a.time || "").localeCompare(String(b.date || b.time || ""))
      );
    }

    const prevStart = technicalState.viewStart;
    const prevSize = technicalState.viewSize;
    technicalState.allItems = [...fresh, ...current];
    technicalState.series = mergedSeries;
    if (mode === "zoom") {
      technicalState.viewSize = Math.min(technicalState.allItems.length, prevSize + fresh.length);
      technicalState.viewStart = Math.min(
        Math.max(0, prevStart + fresh.length),
        Math.max(0, technicalState.allItems.length - technicalState.viewSize)
      );
    } else {
      technicalState.viewStart = Math.min(
        Math.max(0, prevStart + fresh.length - 1),
        Math.max(0, technicalState.allItems.length - prevSize)
      );
    }
  } catch {
    /* 保留当前数据，允许下次手势重试 */
  } finally {
    technicalState.historyLoading = false;
    renderAllTechCharts();
  }
}

async function loadTechnicalAnalysis({ refresh = false } = {}) {
  const box = technicalEls();
  if (!box.body) return;
  if (technicalState.loading) return;
  if (!refresh && technicalState.data && technicalState.loadedCode === code) {
    renderTechnicalAnalysis();
    return;
  }
  technicalState.loading = true;
  technicalState.error = "";
  if (box.error) box.error.classList.add("hidden");
  techShowCards(false);
  if (box.empty) {
    box.empty.hidden = false;
    box.empty.classList.remove("hidden");
    box.empty.textContent = "加载中…";
  }
  try {
    const qs = new URLSearchParams();
    if (code) qs.set("code", code);
    // 与 K线分析「走势」一致：先取近端日K + 前复权，历史在缩放/平移到边界时再补
    qs.set("adjust", "qfq");
    qs.set("daily_limit", "0");
    qs.set("extrema_layers", "3");
    const json = await api(`/api/stocks/technical-analysis?${qs.toString()}`);
    const data = json.data || null;
    technicalState.data = data;
    technicalState.loadedCode = code;
    technicalState.allItems = techNormalizeDaily(data?.daily);
    technicalState.series = data?.series || {};
    const hint = Number(data?.meta?.view_size_hint) || 90;
    const total = technicalState.allItems.length;
    technicalState.viewSize = Math.min(hint, total || hint);
    technicalState.viewStart = Math.max(0, total - technicalState.viewSize);
    technicalState.localView = {};
    technicalState.hoverDate = null;
    technicalState.historyLoading = false;
    technicalState.historyExhausted = false;
  } catch (err) {
    technicalState.error = err && err.message ? err.message : "加载失败";
    technicalState.data = null;
    technicalState.loadedCode = "";
    technicalState.allItems = [];
    technicalState.series = {};
    technicalState.historyLoading = false;
    technicalState.historyExhausted = false;
  } finally {
    technicalState.loading = false;
    renderTechnicalAnalysis();
  }
}

function applyStock(stock, industryMeta = {}) {
  const displayName = stock.name || nameHint || code;
  stockDisplayName = displayName;
  document.title = `${displayName} · 公司详情`;
  els.pageTitle.textContent = displayName;
  els.companyName.textContent = displayName;

  const codeText = stock.full_code || stock.code || code;
  if (els.companyCodeChip) {
    els.companyCodeChip.textContent = codeText || "";
    els.companyCodeChip.hidden = !codeText;
  }

  const breadcrumbParts = [
    industryMeta.l1_name,
    industryMeta.l2_name,
    industryMeta.name || industryMeta.l3_name,
  ].filter(Boolean);
  els.companyBreadcrumb.textContent = breadcrumbParts.length
    ? breadcrumbParts.join(" / ")
    : "公司详情";

  renderMetrics(stock);
  notifyAnalysisIdentity(stock, { ready: true });
  syncAddGroupBtn();
  if (judgmentSubTab === "technical") loadTechnicalAnalysis({ refresh: true });
}

function cninfoWhy(item) {
  const tab = String(item?.tab || cninfoTab || "fulltext");
  const tabLabel = CNINFO_TAB_LABELS[tab] || "公告";
  const why = String(item?.why || item?.category || "").trim();
  if (tab === "relation" || tab === "supervise") {
    if (!why || why === "公告") return tabLabel;
    if (why === tabLabel || why.startsWith(`${tabLabel} ·`) || why.startsWith(`${tabLabel}·`)) {
      return why;
    }
    return `${tabLabel} · ${why}`;
  }
  return why || tabLabel;
}

function renderCninfoList(items) {
  if (!items.length) {
    return renderNewsList(items, "暂无匹配的巨潮公告");
  }
  return renderNewsList(
    items.map((item) => {
      const why = cninfoWhy(item);
      const summary = String(item.summary || "").trim();
      return {
        ...item,
        why,
        summary: summary && summary !== why && summary !== "公告" ? summary : "",
      };
    }),
    "暂无匹配的巨潮公告"
  );
}

function detectExchangeMarket(stockCode = code) {
  const digits = String(stockCode || "").replace(/\D/g, "");
  if (!digits) return "";
  const c = digits.padStart(6, "0");
  if (/^(60|68|90)/.test(c)) return "sse";
  if (/^(00|30|20)/.test(c)) return "szse";
  if (/^[84]/.test(c) || c.startsWith("92")) return "bse";
  return "";
}

function exchangeTitleText(market = exchangeState.market) {
  return EXCHANGE_MARKET_TITLES[market] || EXCHANGE_MARKET_TITLES[detectExchangeMarket()] || "交易所公告";
}

function exchangeWhy(item) {
  return String(item?.why || item?.category || item?.heading || "").trim()
    || (exchangeTab === "inquiries" ? "问询函" : "公告");
}

function renderExchangeList(items) {
  if (!items.length) {
    return renderNewsList(items, "暂无匹配的交易所公告");
  }
  return renderNewsList(
    items.map((item) => {
      const why = exchangeWhy(item);
      const summary = String(item.summary || "").trim();
      return {
        ...item,
        why,
        summary: summary && summary !== why && summary !== "公告" ? summary : "",
      };
    }),
    "暂无匹配的交易所公告"
  );
}

function renderNewsList(items, emptyText) {
  if (!items.length) {
    return `<p class="muted">${escapeHtml(emptyText)}</p>`;
  }
  return items
    .map((item) => {
      const title = escapeHtml(item.title || "无标题");
      const url = String(item.url || "").trim();
      const titleHtml = url
        ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${title}</a>`
        : `<span>${title}</span>`;
      const extra =
        item.kind === "report" && item.rating
          ? `<span class="news-why">${escapeHtml(item.rating)}</span>`
          : item.why
            ? `<span class="news-why">${escapeHtml(item.why)}</span>`
            : "";
      return `
        <article class="news-item">
          <div class="news-item-meta">
            <time>${escapeHtml(item.published_at || "-")}</time>
            <span>${escapeHtml(item.source || "-")}</span>
            ${extra}
          </div>
          <h3>${titleHtml}</h3>
          <p>${escapeHtml(truncateText(item.summary || ""))}</p>
        </article>
      `;
    })
    .join("");
}

function setMetricsLoading(message = "正在加载指标…") {
  const panels = els.metricsPanels || els.metricsGrid;
  if (panels) {
    panels.innerHTML = `<p class="muted metrics-loading">${escapeHtml(message)}</p>`;
  }
}

async function loadBigDeals({ refresh = false, keep = false } = {}) {
  if (!code) return;
  hydrateBigDealRange();
  if (!keep || !bigDealState.items.length) {
    bigDealState.loading = !bigDealState.items.length;
    refreshBigDealList();
  }
  try {
    const qs = new URLSearchParams({
      code,
      scope: "big_deal",
      source: "tonghuashun",
      limit: "0",
      order: "asc",
      min_amount: String(bigDealMinAmount()),
    });
    if (refresh && !isTicksHistoryView()) qs.set("refresh", "1");
    qs.set("day", ticksViewDay());
    const json = await api(`/api/stocks/fund-flow?${qs.toString()}`);
    const data = json.data || {};
    bigDealState.rawItems = Array.isArray(data.items) ? data.items : [];
    bigDealState.items = filterBigDealsByRange(bigDealState.rawItems);
    bigDealState.note = String(data.note || "");
    bigDealState.cached = Boolean(data.cached);
    bigDealState.sessionDay = String(data.session_day || "");
    bigDealState.total = bigDealState.items.length;
    bigDealState.error = "";
  } catch (err) {
    bigDealState.error = err.message || String(err);
    if (!bigDealState.items.length) {
      bigDealState.rawItems = [];
      bigDealState.items = [];
    }
  } finally {
    bigDealState.loading = false;
    refreshBigDealList();
  }
}

async function loadBigDealChart({ refresh = false } = {}) {
  if (!code) return;
  hydrateBigDealRange();
  bigDealChartState.loading = !bigDealChartState.items.length;
  try {
    const qs = new URLSearchParams({
      code,
      scope: "big_deal",
      source: "tonghuashun",
      limit: "0",
      min_amount: String(bigDealMinAmount()),
    });
    if (refresh && !isTicksHistoryView()) qs.set("refresh", "1");
    qs.set("day", ticksViewDay());
    const json = await api(`/api/stocks/fund-flow?${qs.toString()}`);
    const data = json.data || {};
    bigDealChartState.rawItems = Array.isArray(data.items) ? data.items : [];
    bigDealChartState.items = filterBigDealsByRange(bigDealChartState.rawItems);
    bigDealChartState.note = String(data.note || "");
    bigDealChartState.cached = Boolean(data.cached);
    bigDealChartState.sessionDay = String(data.session_day || "");
    bigDealChartState.error = "";
  } catch (err) {
    bigDealChartState.error = err.message || String(err);
    if (!bigDealChartState.items.length) {
      bigDealChartState.rawItems = [];
      bigDealChartState.items = [];
    }
  } finally {
    bigDealChartState.loading = false;
    if (isTicksSurfaceActive() && els.ticksChart) renderTicksChart();
  }
}

async function loadProfile({ silent = false, refresh = false, liveOnly = false } = {}) {
  if (!code) {
    setError("缺少公司代码");
    return null;
  }

  if (!silent) {
    applyHeaderOnly({ code, name: nameHint });
    bigDealState.loading = !bigDealState.items.length;
    renderMetrics(metricsStock);
    void loadBigDeals({ refresh });
    void loadBigDealChart({ refresh });
    if (dealAnalysisVisible() && dealModeIsStats()) {
      void loadDealStatsPack({ refresh });
    }
    if (dealAnalysisVisible() && dealModeIsChip()) {
      void loadDealChip({ refresh });
    }
  }

  try {
    const qs = new URLSearchParams({ code });
    if (industry) qs.set("industry", industry);
    if (nameHint) qs.set("name", nameHint);
    if (refresh) qs.set("refresh", "1");
    if (liveOnly) qs.set("live", "1");
    const json = await api(`/api/stocks/profile?${qs.toString()}`);
    const data = json.data || {};
    const stock = data.stock || {};
    applyStock(stock, data.industry || {});
    if (liveOnly && !isTicksHistoryView()) {
      const live = cnMarketPhase() === "live";
      void loadBigDeals({ refresh: live });
      void loadBigDealChart({ refresh: live });
    }
    if (!liveOnly) {
      try {
        sessionStorage.removeItem(`stock:${code}`);
      } catch {
        /* ignore */
      }
    }
    return stock;
  } catch (err) {
    if (!silent) {
      setError(err.message || String(err));
    }
    return null;
  }
}

function applyHeaderOnly(stock = {}, industryMeta = {}) {
  const displayName = stock.name || nameHint || code;
  stockDisplayName = displayName;
  document.title = `${displayName} · 公司详情`;
  els.pageTitle.textContent = displayName;
  els.companyName.textContent = displayName;

  const codeText = stock.full_code || stock.code || code;
  if (els.companyCodeChip) {
    els.companyCodeChip.textContent = codeText || "";
    els.companyCodeChip.hidden = !codeText;
  }

  const breadcrumbParts = [
    industryMeta.l1_name,
    industryMeta.l2_name,
    industryMeta.name || industryMeta.l3_name,
  ].filter(Boolean);
  els.companyBreadcrumb.textContent = breadcrumbParts.length
    ? breadcrumbParts.join(" / ")
    : "公司详情";
  notifyAnalysisIdentity(stock, { ready: false });
  syncAddGroupBtn();
}

async function loadOfficialNews() {
  await Promise.all([loadExchange(), loadCninfo(), loadPress()]);
}

async function loadOtherNews() {
  await Promise.all(PLATFORM_HUBS.map((hub) => loadPlatform(hub.id)));
}

async function loadNewsGroup(group = newsGroup, { refresh = false } = {}) {
  if (!code) return;
  if (refresh) newsBootstrapped[group] = true;
  if (group === NEWS_GROUP_FINANCIALS) {
    await loadFinancials({ refresh });
    return;
  }
  if (group === NEWS_GROUP_REPORTS) {
    await loadPeriodic({ refresh });
    return;
  }
  if (group === NEWS_GROUP_OTHER) {
    await loadOtherNews();
  } else {
    await loadOfficialNews();
  }
}

function syncNewsRefreshButtons() {
  const onNews = activeMainPanel === "news";
  const onFinancials = newsGroup === NEWS_GROUP_FINANCIALS;
  const onReports = newsGroup === NEWS_GROUP_REPORTS;
  if (els.refreshNewsBtn) {
    els.refreshNewsBtn.hidden = !onNews || onFinancials;
    els.refreshNewsBtn.textContent = onReports ? "刷新报告" : "刷新资讯";
  }
  if (els.refreshFinancialsBtn) {
    els.refreshFinancialsBtn.hidden = !onNews || !onFinancials;
  }
}

function syncNewsGroupUi() {
  const group = newsGroup;
  if (els.panelNews) {
    els.panelNews.dataset.newsSource = group;
  }
  if (els.newsSourceBar) {
    els.newsSourceBar.querySelectorAll("[data-source]").forEach((btn) => {
      const active = btn.getAttribute("data-source") === group;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
  }
  syncNewsRefreshButtons();
  syncNewsHubLayout();
}

function setNewsGroup(nextGroup, { reload = true } = {}) {
  const group = normalizeNewsGroup(nextGroup);
  if (group === newsGroup) return;
  newsGroup = group;
  syncNewsGroupUi();
  if (!reload || activeMainPanel !== "news") return;
  if (!newsBootstrapped[group]) {
    newsBootstrapped[group] = true;
    loadNewsGroup(group, { refresh: false });
  }
}

function syncOthersRefreshButtons() {
  const onOthers = activeMainPanel === "others";
  if (els.refreshListBtn) {
    els.refreshListBtn.hidden = !onOthers || othersSubTab !== "lhb";
  }
  if (els.refreshHoldersBtn) {
    els.refreshHoldersBtn.hidden = !onOthers || othersSubTab !== "holders";
  }
}

function syncOthersSubTabUi() {
  const view = othersSubTab;
  if (els.panelOthers) {
    els.panelOthers.dataset.othersView = view;
  }
  if (els.othersSourceBar) {
    els.othersSourceBar.querySelectorAll("[data-source]").forEach((btn) => {
      const active = btn.getAttribute("data-source") === view;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
  }
  syncOthersRefreshButtons();
}

function bootstrapOthersSubTab(view = othersSubTab) {
  if (view === "lhb") {
    if (!companyListBootstrapped) {
      companyListBootstrapped = true;
      loadCompanyList({ refresh: false });
    }
  } else if (view === "holders") {
    if (!holdersBootstrapped) {
      holdersBootstrapped = true;
      fundHoldersBootstrapped = true;
      loadHolders({ refresh: false });
      loadHolderNum({ refresh: false });
      loadFundHolders({ refresh: false });
    }
  }
}

function setOthersSubTab(nextView, { reload = true } = {}) {
  const view = normalizeOthersSubTab(nextView);
  if (view === othersSubTab) return;
  othersSubTab = view;
  syncOthersSubTabUi();
  if (!reload || activeMainPanel !== "others") return;
  bootstrapOthersSubTab(view);
}

function judgmentFamilyOf(view) {
  if (BUSINESS_FAMILY_VIEWS.has(view)) return "business";
  if (EARNINGS_VIEWS.has(view)) return "earnings";
  if (view === "kline") return "kline";
  if (view === "deal") return "deal";
  if (view === "sentiment") return "sentiment";
  if (view === "technical") return "technical";
  return view;
}

function syncJudgmentToolPages(view = judgmentSubTab) {
  const isKline = view === "kline";
  const isDeal = view === "deal";
  const isSpec = view === "sentiment";
  const isTech = view === "technical";
  const toolOnly = isKline || isDeal || isSpec || isTech;
  const aiPage = document.querySelector("#panel-judgment .company-analysis-page");
  const lcPage = document.getElementById("lineComparePage");
  const dealPage = document.getElementById("dealAnalysisPage");
  const specPage = document.getElementById("speculationPage");
  const techPage = document.getElementById("technicalAnalysisPage");
  if (aiPage) {
    aiPage.hidden = toolOnly;
    aiPage.setAttribute("aria-hidden", toolOnly ? "true" : "false");
  }
  // 工具页之间不切换 [hidden]（避免 display:none 拆布局）；用 judgmentFamily CSS 停泊/唤醒
  if (lcPage) {
    lcPage.hidden = !toolOnly;
    lcPage.setAttribute("aria-hidden", isKline ? "false" : "true");
  }
  if (dealPage) {
    dealPage.hidden = !toolOnly;
    dealPage.setAttribute("aria-hidden", isDeal ? "false" : "true");
  }
  if (specPage) {
    specPage.hidden = !toolOnly;
    specPage.setAttribute("aria-hidden", isSpec ? "false" : "true");
  }
  if (techPage) {
    techPage.hidden = !toolOnly;
    techPage.setAttribute("aria-hidden", isTech ? "false" : "true");
  }
  syncDealQuotesMount();
}

function syncDealQuotesMount() {
  const inJudgment = activeMainPanel === "judgment";
  const onDeal = inJudgment && judgmentSubTab === "deal";
  if (inJudgment && (onDeal || dealQuotesHome.mounted)) {
    // 研判内切换子页时保留挂载：仅首次进入成交分析才搬运行情 DOM 并拉数，
    // 成交分析 ↔ K线分析 来回切换走轻量路径，避免重复挂载/重绘造成卡顿
    mountDealAnalysisQuotes({ activate: onDeal });
    return;
  }
  unmountDealAnalysisQuotes();
}

function syncJudgmentSubTabUi() {
  const view = judgmentSubTab;
  const family = judgmentFamilyOf(view);
  if (els.panelJudgment) {
    els.panelJudgment.dataset.judgmentView = view;
    els.panelJudgment.dataset.judgmentFamily = family;
  }
  if (els.judgmentSourceBar) {
    els.judgmentSourceBar.querySelectorAll("[data-source]").forEach((btn) => {
      const active = btn.getAttribute("data-source") === family;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
  }
  if (els.bizViewBar) {
    els.bizViewBar.hidden = family !== "business";
    els.bizViewBar.querySelectorAll("[data-biz-view]").forEach((btn) => {
      const active = btn.getAttribute("data-biz-view") === view;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
  }
  if (els.refreshQuotesBtn) {
    els.refreshQuotesBtn.hidden = !isTicksSurfaceActive();
  }
  syncJudgmentToolPages(view);
}

function bootstrapJudgmentSubTab(view = judgmentSubTab) {
  // 页面显隐 / DOM 挂载已由 syncJudgmentSubTabUi → syncJudgmentToolPages 完成，这里只做数据激活
  if (view === "kline") {
    // CompanyLcKline.show 内部已补画；这里不再二次 renderLcChart
    const shown = window.LineCompare?.show?.({
      code,
      name: stockDisplayName || nameHint || "",
    });
    Promise.resolve(shown).finally(() => {
      window.requestAnimationFrame(() => syncLcChartScrollBar());
    });
    return;
  }
  window.LineCompare?.hide?.();
  if (view === "deal") {
    if (els.refreshQuotesBtn) els.refreshQuotesBtn.hidden = !code;
    // 首次挂载由 scheduleDealAnalysisBoot 负责；已挂载由 mount 轻量补帧，这里不再叠画
    return;
  }
  if (view === "sentiment") {
    loadSpeculation({ refresh: false });
    return;
  }
  if (view === "technical") {
    loadTechnicalAnalysis({ refresh: false });
    return;
  }
  window.CompanyAnalysis?.onPanel?.(view);
}

function setJudgmentSubTab(nextView, { reload = true } = {}) {
  const view = normalizeJudgmentSubTab(nextView);
  if (BUSINESS_FAMILY_VIEWS.has(view)) lastBusinessView = view;
  if (view === judgmentSubTab) {
    // AI syncIdentity/applyChrome 可能改坏源栏 DOM，即使 view 未变也重同步
    syncJudgmentSubTabUi();
    if (
      reload
      && activeMainPanel === "judgment"
      && (view === "kline" || view === "deal" || view === "sentiment")
    ) {
      bootstrapJudgmentSubTab(view);
    }
    return;
  }
  judgmentSubTab = view;
  syncJudgmentSubTabUi();
  if (!reload || activeMainPanel !== "judgment") return;
  bootstrapJudgmentSubTab(view);
}

const speculationState = {
  loading: false,
  error: "",
  data: null,
  bootstrapped: false,
  gene: null,
  geneLoading: false,
  geneError: "",
};

const SPECULATION_GENE_CHARTS = [
  { key: "水下金叉", title: "水下金叉" },
  { key: "即将水下金叉", title: "即将水下金叉" },
  { key: "水上金叉", title: "水上金叉" },
  { key: "即将水上金叉", title: "即将水上金叉" },
];

const SPECULATION_GENE_LOOKBACK_YEARS = 3;

function speculationEls() {
  return {
    page: document.getElementById("speculationPage"),
    meta: document.getElementById("speculationMeta"),
    error: document.getElementById("speculationError"),
    body: document.getElementById("speculationBody"),
    refresh: document.getElementById("speculationRefreshBtn"),
  };
}

function speculationGeneBegIso() {
  const listRaw = String(metricsStock?.list_date || "").trim();
  const digits = listRaw.replace(/\D/g, "");
  let listIso = "";
  if (digits.length >= 8) {
    listIso = `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
  }
  const now = new Date();
  const floor = new Date(now.getFullYear() - SPECULATION_GENE_LOOKBACK_YEARS, now.getMonth(), now.getDate());
  const floorIso = `${floor.getFullYear()}-${String(floor.getMonth() + 1).padStart(2, "0")}-${String(floor.getDate()).padStart(2, "0")}`;
  if (listIso && listIso > floorIso) return listIso;
  return floorIso;
}

function speculationGenePct(v, digits = 2) {
  if (v == null || !Number.isFinite(Number(v))) return "—";
  return `${(Number(v) * 100).toFixed(digits)}%`;
}

function speculationGeneAbsGapText(pt) {
  if (!pt || pt.closer == null) return "—";
  if (pt.absGapPct != null && Number.isFinite(pt.absGapPct)) {
    return speculationGenePct(pt.absGapPct, 1);
  }
  if (pt.absGap != null && Number.isFinite(pt.absGap)) {
    return String(Number(pt.absGap).toFixed(2));
  }
  return "—";
}

function speculationGeneCloserLabel(closer) {
  if (closer === "peak") return "近峰";
  if (closer === "trough") return "近谷";
  return "—";
}

function speculationGeneEventsBySignal(pack, signal) {
  const events = Array.isArray(pack?.events) ? pack.events : [];
  return events.filter((ev) => String(ev?.signal || "") === signal);
}

function speculationGenePointFromEvent(ev) {
  const pe = ev?.prior_extrema || {};
  const closer = pe.closer === "peak" || pe.closer === "trough" ? pe.closer : null;
  const absGap = pe.abs_gap == null || !Number.isFinite(Number(pe.abs_gap))
    ? null
    : Number(pe.abs_gap);
  const absGapPct = pe.abs_gap_pct == null || !Number.isFinite(Number(pe.abs_gap_pct))
    ? null
    : Number(pe.abs_gap_pct);
  const breakChg = ev?.break_close_chg == null || !Number.isFinite(Number(ev.break_close_chg))
    ? null
    : Number(ev.break_close_chg);
  return {
    date: String(ev?.date || ""),
    gain: ev?.max_close_gain == null || !Number.isFinite(Number(ev.max_close_gain))
      ? null
      : Number(ev.max_close_gain),
    drop: ev?.max_close_drop == null || !Number.isFinite(Number(ev.max_close_drop))
      ? null
      : Number(ev.max_close_drop),
    baseClose: ev?.base_close,
    failed: Boolean(ev?.judgment_failed),
    breakDate: ev?.break_date || null,
    breakClose: ev?.break_close == null ? null : Number(ev.break_close),
    breakChg,
    openEnded: Boolean(ev?.dif_above_open_ended),
    closer,
    closerLabel: pe.closer_label || speculationGeneCloserLabel(closer),
    closerDate: pe.closer_date || null,
    closerPrice: pe.closer_price == null ? null : Number(pe.closer_price),
    absGap,
    absGapPct,
    gapPct: pe.gap_pct == null || !Number.isFinite(Number(pe.gap_pct))
      ? null
      : Number(pe.gap_pct),
  };
}

function speculationHolderRows(items) {
  if (!items?.length) {
    return `<tr class="is-empty"><td colspan="7">暂无数据</td></tr>`;
  }
  return items
    .map((item) => {
      const changeCls = holderChangeClass(item);
      return `<tr class="is-row">
        <td>${escapeHtml(item.rank ?? "")}</td>
        <td>${escapeHtml(item.name || "-")}</td>
        <td class="num">${escapeHtml(displayValue(item.shares_fmt))}</td>
        <td class="num">${escapeHtml(displayValue(item.ratio_fmt))}</td>
        <td class="num ${changeCls}">${escapeHtml(displayValue(item.change_fmt))}</td>
        <td>${escapeHtml(displayValue(item.shares_type || item.holder_type))}</td>
        <td class="num">${escapeHtml(displayValue(item.market_value_fmt))}</td>
      </tr>`;
    })
    .join("");
}

function speculationFundRows(items) {
  if (!items?.length) {
    return `<tr class="is-empty"><td colspan="5">暂无剔重后基金持股</td></tr>`;
  }
  return items
    .slice(0, 40)
    .map((item) => `<tr class="is-row">
      <td>${escapeHtml(item.name || "-")}</td>
      <td>${escapeHtml(displayValue(item.org_type))}</td>
      <td class="num">${escapeHtml(displayValue(item.shares_fmt))}</td>
      <td class="num">${escapeHtml(displayValue(item.total_share_ratio))}</td>
      <td class="num">${escapeHtml(displayValue(item.market_value))}</td>
    </tr>`)
    .join("");
}

function speculationHeatColumn(sourceKey, block) {
  const current = block?.current || {};
  const ranks = Array.isArray(block?.ranks) ? block.ranks : [];
  const daily = Array.isArray(block?.daily) ? block.daily : [];
  const rankText = current.rank != null ? `第 ${current.rank} 名` : "未上榜/无";
  const historyNote = current.history_available
    ? "近十日排名"
    : "暂仅今日（历史待日采）";
  const rankRows = ranks.length
    ? ranks
        .slice()
        .reverse()
        .map((row) => `<div class="speculation-heat-row">
          <time>${escapeHtml(row.date || "")}</time>
          <strong>${row.rank != null ? escapeHtml(String(row.rank)) : "—"}</strong>
        </div>`)
        .join("")
    : `<p class="muted speculation-heat-empty">${escapeHtml(
        current.title || (sourceKey === "eastmoney" ? "暂无排名历史" : historyNote)
      )}</p>`;
  const dailyRows = daily
    .slice()
    .reverse()
    .map((row) => `<div class="speculation-heat-row">
      <time>${escapeHtml(row.date || "")}</time>
      <span>帖 ${escapeHtml(String(row.post_count ?? 0))} · 回 ${escapeHtml(String(row.reply_count ?? 0))} · 合计 ${escapeHtml(String(row.comment_total ?? 0))}</span>
    </div>`)
    .join("");
  return `<section class="speculation-heat-col" data-source="${escapeHtml(sourceKey)}">
    <header class="speculation-heat-head">
      <h4>${escapeHtml(block?.label || sourceKey)}</h4>
      <p class="muted">${escapeHtml(rankText)} · ${escapeHtml(historyNote)}</p>
    </header>
    <div class="speculation-heat-block">
      <h5>热度排名</h5>
      <div class="speculation-heat-list">${rankRows}</div>
    </div>
    <div class="speculation-heat-block">
      <h5>每日评论（帖+回复）</h5>
      <div class="speculation-heat-list">${dailyRows || '<p class="muted">暂无</p>'}</div>
    </div>
  </section>`;
}

function renderSpeculation(data) {
  const ui = speculationEls();
  if (!ui.body) return;
  if (!data) {
    ui.body.innerHTML = `<p class="muted speculation-empty">暂无炒作分析数据</p>`;
    return;
  }
  const chip = data.chip || {};
  const sit = chip.sit || {};
  const funds = data.funds || {};
  const holders = data.holders || {};
  const freeHolders = data.free_holders || {};
  const heat = data.heat || {};
  const chipRows = [
    ["总股本", chip.total_shares_fmt, "总市值", chip.total_market_cap_fmt],
    ["流通股", chip.float_shares_fmt, "流通市值", chip.float_market_cap_fmt],
    ["自由流通股", chip.free_float_shares_fmt, "自由流通市值", chip.free_float_market_cap_fmt],
  ]
    .map(
      ([a, av, b, bv]) => `<div class="speculation-chip-row">
        <span>${escapeHtml(a)}</span><strong>${escapeHtml(displayValue(av))}</strong>
        <span>${escapeHtml(b)}</span><strong>${escapeHtml(displayValue(bv))}</strong>
      </div>`
    )
    .join("");
  const sitRows = ["long", "mid", "short"]
    .map((key) => {
      const row = sit[key] || {};
      return `<div class="speculation-sit-row">
        <span>${escapeHtml(row.label || key)}（${escapeHtml(row.pct_fmt || "")}）</span>
        <strong>${escapeHtml(displayValue(row.shares_fmt))}</strong>
        <strong>${escapeHtml(displayValue(row.market_cap_fmt))}</strong>
      </div>`;
    })
    .join("");

  ui.body.innerHTML = `
    <section class="speculation-section" aria-label="筹码与坐庄门槛">
      <header class="speculation-section-head">
        <h3>筹码与坐庄门槛</h3>
        <p class="muted">${escapeHtml(chip.note || "自由流通口径 · 规则阈值")}</p>
      </header>
      <div class="speculation-chip-grid">${chipRows}</div>
      <div class="speculation-sit-grid">
        <div class="speculation-sit-head"><span>档位</span><span>股数</span><span>市值</span></div>
        ${sitRows}
      </div>
    </section>

    <section class="speculation-section" aria-label="股东与基金">
      <header class="speculation-section-head">
        <h3>股东结构</h3>
        <p class="muted">基金占比分母=总股本 · 已剔除前十大（含流通前十）</p>
      </header>
      <div class="speculation-fund-summary">
        <div class="speculation-kpi"><span>持股基金</span><strong>${escapeHtml(String(funds.count ?? "—"))} 只</strong></div>
        <div class="speculation-kpi"><span>基金持股</span><strong>${escapeHtml(displayValue(funds.shares_fmt))}</strong></div>
        <div class="speculation-kpi"><span>占总股本</span><strong>${escapeHtml(displayValue(funds.ratio_fmt))}</strong></div>
        <div class="speculation-kpi"><span>剔重条数</span><strong>${escapeHtml(String(funds.excluded_in_top10 ?? 0))}</strong></div>
      </div>
      <div class="speculation-holders-grid">
        <div class="speculation-table-wrap">
          <h4>${escapeHtml(holders.label || "前十大股东")} · ${escapeHtml(holders.report_date || "")}</h4>
          <table class="speculation-table">
            <thead><tr><th>名次</th><th>股东</th><th>持股</th><th>占比</th><th>变动</th><th>类型</th><th>市值</th></tr></thead>
            <tbody>${speculationHolderRows(holders.items)}</tbody>
          </table>
        </div>
        <div class="speculation-table-wrap">
          <h4>${escapeHtml(freeHolders.label || "前十大流通股东")} · ${escapeHtml(freeHolders.report_date || "")}</h4>
          <table class="speculation-table">
            <thead><tr><th>名次</th><th>股东</th><th>持股</th><th>占比</th><th>变动</th><th>类型</th><th>市值</th></tr></thead>
            <tbody>${speculationHolderRows(freeHolders.items)}</tbody>
          </table>
        </div>
      </div>
      <div class="speculation-table-wrap">
        <h4>剔重后基金持股 · ${escapeHtml(funds.report_date || "")}</h4>
        <table class="speculation-table">
          <thead><tr><th>基金</th><th>类型</th><th>持股</th><th>占总股本</th><th>市值</th></tr></thead>
          <tbody>${speculationFundRows(funds.items)}</tbody>
        </table>
      </div>
    </section>

    <section class="speculation-section" aria-label="社区热度">
      <header class="speculation-section-head">
        <h3>社区热度</h3>
        <p class="muted">${escapeHtml(heat.note || "东财十日 + 同花顺/雪球今日")}</p>
      </header>
      <div class="speculation-heat-grid">
        ${speculationHeatColumn("eastmoney", heat.eastmoney)}
        ${speculationHeatColumn("tonghuashun", heat.tonghuashun)}
        ${speculationHeatColumn("xueqiu", heat.xueqiu)}
      </div>
    </section>

    ${speculationGeneSectionHtml()}`;
  paintSpeculationGene();
}

function speculationGeneSectionHtml() {
  const cards = SPECULATION_GENE_CHARTS.map(
    (cfg) => `<article class="speculation-gene-card" data-signal="${escapeHtml(cfg.key)}">
      <header class="speculation-gene-card-head">
        <h4>${escapeHtml(cfg.title)}</h4>
        <p class="muted" data-gene-count>—</p>
      </header>
      <div class="speculation-gene-legend">
        <span><i style="background:var(--up,#ff5d6c)"></i>最大涨幅</span>
        <span><i style="background:var(--down,#3dd68c)"></i>最大跌幅</span>
        <span class="speculation-gene-legend-mark is-peak">▲近峰</span>
        <span class="speculation-gene-legend-mark is-trough">▼近谷</span>
      </div>
      <div class="speculation-gene-chart-wrap">
        <canvas data-gene-canvas="${escapeHtml(cfg.key)}" role="img" aria-label="${escapeHtml(cfg.title)}：横轴金叉日期，纵轴最大涨跌幅，标注近峰/近谷与绝对差距"></canvas>
        <div class="speculation-gene-tip" hidden></div>
      </div>
    </article>`
  ).join("");
  return `<section class="speculation-section" aria-label="MACD 金叉股性">
      <header class="speculation-section-head">
        <h3>MACD 金叉股性</h3>
        <p class="muted" id="speculationGeneMeta">横轴=金叉日 · 纵轴=后续 DIF≥DEA 段最大涨/跌幅 · 默认近 ${SPECULATION_GENE_LOOKBACK_YEARS} 年</p>
      </header>
      <div id="speculationGeneSummary" class="speculation-gene-summary"></div>
      <div id="speculationGeneBody" class="speculation-gene-grid">${cards}</div>
    </section>`;
}

function speculationGeneTipEl(wrap) {
  let tip = wrap?.querySelector(":scope > .speculation-gene-tip");
  if (!tip && wrap) {
    tip = document.createElement("div");
    tip.className = "speculation-gene-tip";
    tip.hidden = true;
    wrap.appendChild(tip);
  }
  return tip;
}

function bindSpeculationGeneCanvas(canvas) {
  if (!canvas || canvas.dataset.geneBound === "1") return;
  canvas.dataset.geneBound = "1";
  const wrap = canvas.parentElement;
  const onMove = (ev) => {
    const geom = canvas._geneGeom;
    const points = canvas._genePoints;
    if (!geom || !points?.length) return;
    const rect = canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const idx = Math.round((x - geom.padL) / geom.step);
    if (idx < 0 || idx >= points.length) {
      const tip = speculationGeneTipEl(wrap);
      if (tip) tip.hidden = true;
      canvas._geneHover = -1;
      drawSpeculationGeneChart(canvas, points, canvas._geneTitle || "");
      return;
    }
    canvas._geneHover = idx;
    drawSpeculationGeneChart(canvas, points, canvas._geneTitle || "");
    const tip = speculationGeneTipEl(wrap);
    if (!tip) return;
    const pt = points[idx];
    const colors = chartColors();
    const closerTxt = pt.closer
      ? `${speculationGeneCloserLabel(pt.closer)} · 绝对差距 ${speculationGeneAbsGapText(pt)}`
      : "无此前峰谷";
    const closerDetail = pt.closer
      ? `${pt.closerDate || "—"} @ ${pt.closerPrice == null ? "—" : pt.closerPrice}`
      : "—";
    const breakTxt = pt.breakDate
      ? `${pt.breakDate} · ${speculationGenePct(pt.breakChg)}`
      : pt.openEnded
        ? "未跌破（区间未结束）"
        : "—";
    tip.innerHTML = `<div class="speculation-gene-tip-date">${escapeHtml(pt.date)}</div>
      <div class="speculation-gene-tip-row"><span><i style="background:${colors.up}"></i>最大涨</span><b>${escapeHtml(speculationGenePct(pt.gain))}</b></div>
      <div class="speculation-gene-tip-row"><span><i style="background:${colors.down}"></i>最大跌</span><b>${escapeHtml(speculationGenePct(pt.drop))}</b></div>
      <div class="speculation-gene-tip-row"><span>收盘</span><b>${escapeHtml(pt.baseClose == null ? "—" : String(pt.baseClose))}</b></div>
      <div class="speculation-gene-tip-row"><span>跌破日</span><b>${escapeHtml(breakTxt)}</b></div>
      <div class="speculation-gene-tip-row"><span>峰谷</span><b>${escapeHtml(closerTxt)}</b></div>
      <div class="speculation-gene-tip-row"><span>参照</span><b>${escapeHtml(closerDetail)}</b></div>`;
    tip.hidden = false;
    const tipW = tip.offsetWidth || 150;
    const tipH = tip.offsetHeight || 70;
    let left = ev.clientX - rect.left + 12;
    let top = ev.clientY - rect.top + 12;
    if (left + tipW > rect.width - 4) left = Math.max(4, rect.width - tipW - 4);
    if (top + tipH > rect.height - 4) top = Math.max(4, ev.clientY - rect.top - tipH - 8);
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  };
  const onLeave = () => {
    canvas._geneHover = -1;
    const tip = speculationGeneTipEl(wrap);
    if (tip) tip.hidden = true;
    drawSpeculationGeneChart(canvas, canvas._genePoints || [], canvas._geneTitle || "");
  };
  canvas.addEventListener("mousemove", onMove);
  canvas.addEventListener("mouseleave", onLeave);
}

function drawSpeculationGenePeakMark(ctx, x, y, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - 5);
  ctx.lineTo(x + 4.5, y + 3.5);
  ctx.lineTo(x - 4.5, y + 3.5);
  ctx.closePath();
  ctx.fill();
}

function drawSpeculationGeneTroughMark(ctx, x, y, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y + 5);
  ctx.lineTo(x + 4.5, y - 3.5);
  ctx.lineTo(x - 4.5, y - 3.5);
  ctx.closePath();
  ctx.fill();
}

function drawSpeculationGeneChart(canvas, points, title) {
  if (!canvas) return;
  const wrap = canvas.parentElement;
  const colors = chartColors();
  const peakColor = colors.avg || "#f0b429";
  const troughColor = "#6ea8fe";
  const dpr = window.devicePixelRatio || 1;
  const cssW = Math.max(240, wrap?.clientWidth || canvas.clientWidth || 320);
  const cssH = Math.max(210, wrap?.clientHeight || 240);
  canvas.style.width = "100%";
  canvas.style.height = `${cssH}px`;
  canvas.width = Math.floor(cssW * dpr);
  canvas.height = Math.floor(cssH * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  canvas._genePoints = points;
  canvas._geneTitle = title;

  if (!points.length) {
    ctx.fillStyle = colors.muted;
    ctx.font = "12px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("区间内无此类信号", cssW / 2, cssH / 2);
    canvas._geneGeom = null;
    return;
  }

  const pad = { l: 44, r: 12, t: 28, b: 28 };
  const W = cssW - pad.l - pad.r;
  const H = cssH - pad.t - pad.b;
  const vals = [];
  for (const pt of points) {
    if (pt.gain != null) vals.push(pt.gain);
    if (pt.drop != null) vals.push(pt.drop);
  }
  let lo = vals.length ? Math.min(...vals, 0) : -0.05;
  let hi = vals.length ? Math.max(...vals, 0) : 0.05;
  if (lo === hi) {
    lo -= 0.05;
    hi += 0.05;
  }
  const span = hi - lo || 0.1;
  lo -= span * 0.08;
  hi += span * 0.1;
  const yAt = (v) => pad.t + ((hi - v) / (hi - lo)) * H;
  const step = points.length <= 1 ? W : W / (points.length - 1);
  const xAt = (i) => pad.l + i * step;
  canvas._geneGeom = { padL: pad.l, step, cssW: W };

  ctx.strokeStyle = colors.grid;
  ctx.lineWidth = 1;
  ctx.fillStyle = colors.muted;
  ctx.font = "10px sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let g = 0; g <= 4; g += 1) {
    const v = hi - ((hi - lo) * g) / 4;
    const y = pad.t + (H * g) / 4;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(pad.l + W, y);
    ctx.stroke();
    ctx.fillText(`${(v * 100).toFixed(0)}%`, pad.l - 6, y);
  }

  const yZero = yAt(0);
  ctx.save();
  ctx.strokeStyle = colors.ref;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(pad.l, yZero);
  ctx.lineTo(pad.l + W, yZero);
  ctx.stroke();
  ctx.restore();

  const drawSeries = (key, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    let started = false;
    points.forEach((pt, i) => {
      const v = pt[key];
      if (v == null) {
        started = false;
        return;
      }
      const x = xAt(i);
      const y = yAt(v);
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    });
    ctx.stroke();
    points.forEach((pt, i) => {
      const v = pt[key];
      if (v == null) return;
      const x = xAt(i);
      const y = yAt(v);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    });
  };
  drawSeries("gain", colors.up);
  drawSeries("drop", colors.down);

  const hover = typeof canvas._geneHover === "number" ? canvas._geneHover : -1;
  if (hover >= 0 && hover < points.length) {
    const x = xAt(hover);
    ctx.save();
    ctx.strokeStyle = colors.cross;
    ctx.beginPath();
    ctx.moveTo(x, pad.t);
    ctx.lineTo(x, pad.t + H);
    ctx.stroke();
    ctx.restore();
  }

  // 近峰/近谷标记 + 绝对差距标注
  const annotateStep = points.length <= 10
    ? 1
    : Math.max(1, Math.ceil(points.length / 10));
  points.forEach((pt, i) => {
    if (!pt.closer) return;
    const x = xAt(i);
    const markY = pad.t - 10;
    const markColor = pt.closer === "peak" ? peakColor : troughColor;
    if (pt.closer === "peak") drawSpeculationGenePeakMark(ctx, x, markY, markColor);
    else drawSpeculationGeneTroughMark(ctx, x, markY, markColor);

    const showLabel = i % annotateStep === 0 || i === points.length - 1 || i === hover;
    if (!showLabel) return;
    const gapTxt = speculationGeneAbsGapText(pt);
    if (gapTxt === "—") return;
    const tag = pt.closer === "peak" ? "峰" : "谷";
    ctx.fillStyle = markColor;
    ctx.font = i === hover ? "bold 10px sans-serif" : "9px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    const yLabel = markY - 6;
    // 交错避免重叠：奇数点略高
    const yOff = points.length > 8 && i % 2 === 1 ? -8 : 0;
    ctx.fillText(`${tag}${gapTxt}`, x, yLabel + yOff);
  });

  ctx.fillStyle = colors.muted;
  ctx.font = "10px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const labelStep = Math.max(1, Math.ceil(points.length / 6));
  points.forEach((pt, i) => {
    if (i % labelStep !== 0 && i !== points.length - 1) return;
    const d = String(pt.date || "");
    const label = d.length >= 10 ? d.slice(5) : d;
    ctx.fillText(label, xAt(i), pad.t + H + 8);
  });
}

function paintSpeculationGene() {
  const metaEl = document.getElementById("speculationGeneMeta");
  const summaryEl = document.getElementById("speculationGeneSummary");
  const st = speculationState;
  const pack = st.gene;

  if (metaEl) {
    if (st.geneLoading && !pack) metaEl.textContent = "正在加载 MACD 金叉股性…";
    else if (st.geneError && !pack) metaEl.textContent = `金叉股性加载失败：${st.geneError}`;
    else if (pack) {
      metaEl.textContent =
        `MACD ${pack.preset || "10,20,7"} · ${pack.beg || ""} → ${pack.end || ""} · ` +
        `事件 ${pack.event_count ?? 0} 条 · 标注近峰/近谷与绝对差距`;
    } else {
      metaEl.textContent =
        `横轴=金叉日 · 纵轴=最大涨跌幅 · ▲近峰 / ▼近谷 + 绝对差距 · 默认近 ${SPECULATION_GENE_LOOKBACK_YEARS} 年`;
    }
  }

  if (summaryEl) {
    if (!pack) {
      summaryEl.innerHTML = st.geneLoading
        ? `<span>加载中…</span>`
        : st.geneError
          ? `<span>${escapeHtml(st.geneError)}</span>`
          : "";
    } else {
      const by = pack.summary?.by_signal || {};
      const priorAll = pack.summary?.prior_extrema || {};
      const head = priorAll.closer_peak_count != null
        ? `<span>近峰 <strong>${Number(priorAll.closer_peak_count || 0)}</strong> · 近谷 <strong>${Number(
            priorAll.closer_trough_count || 0
          )}</strong> · 均绝对差距 ${escapeHtml(
            speculationGenePct(priorAll.avg_abs_gap_pct)
          )}</span>`
        : "";
      const rows = SPECULATION_GENE_CHARTS.map((cfg) => {
        const bucket = by[cfg.key] || {};
        const n = Number(bucket.count || speculationGeneEventsBySignal(pack, cfg.key).length || 0);
        return `<span>${escapeHtml(cfg.title)} <strong>${n}</strong> 次 · 均涨 ${escapeHtml(
          speculationGenePct(bucket.avg_max_close_gain)
        )} · 均跌 ${escapeHtml(speculationGenePct(bucket.avg_max_close_drop))} · 近峰 ${Number(
          bucket.closer_peak_count || 0
        )} / 近谷 ${Number(bucket.closer_trough_count || 0)}</span>`;
      }).join("");
      summaryEl.innerHTML = `${head}${rows}`;
    }
  }

  SPECULATION_GENE_CHARTS.forEach((cfg) => {
    const card = document.querySelector(`.speculation-gene-card[data-signal="${cfg.key}"]`);
    const canvas = document.querySelector(`canvas[data-gene-canvas="${cfg.key}"]`);
    const countEl = card?.querySelector("[data-gene-count]");
    const events = pack ? speculationGeneEventsBySignal(pack, cfg.key) : [];
    if (countEl) countEl.textContent = pack ? `${events.length} 次` : st.geneLoading ? "…" : "—";
    if (!canvas) return;
    const points = events.map(speculationGenePointFromEvent);
    bindSpeculationGeneCanvas(canvas);
    drawSpeculationGeneChart(canvas, points, cfg.title);
  });
}

function paintSpeculation() {
  const ui = speculationEls();
  const st = speculationState;
  if (ui.meta) {
    if (st.loading && !st.data) ui.meta.textContent = "正在加载…";
    else if (st.loading || st.geneLoading) ui.meta.textContent = `刷新中… · ${st.data?.as_of || ""}`;
    else if (st.error && !st.data) ui.meta.textContent = "加载失败";
    else {
      const bits = [st.data?.name || "", st.data?.code || "", st.data?.as_of ? `截至 ${st.data.as_of}` : ""]
        .filter(Boolean);
      ui.meta.textContent = bits.join(" · ") || "筹码门槛 · 十大股东 · 三源热度 · MACD 金叉股性";
    }
  }
  if (ui.error) {
    const msg = [st.error, st.geneError && !st.gene ? `金叉股性：${st.geneError}` : ""]
      .filter(Boolean)
      .join(" · ");
    ui.error.textContent = msg;
    ui.error.classList.toggle("hidden", !msg);
  }
  if (ui.refresh) ui.refresh.disabled = st.loading || st.geneLoading;
  if (st.loading && !st.data) {
    if (ui.body) ui.body.innerHTML = `<p class="muted speculation-empty">正在加载炒作分析…</p>`;
    return;
  }
  if (st.data) renderSpeculation(st.data);
  else if (st.error && ui.body) {
    ui.body.innerHTML = `<p class="muted speculation-empty">${escapeHtml(st.error)}</p>`;
  }
}

async function loadSpeculationGene({ refresh = false } = {}) {
  if (!code) return;
  if (speculationState.geneLoading) return;
  if (speculationState.gene && !refresh) {
    paintSpeculationGene();
    return;
  }
  speculationState.geneLoading = true;
  speculationState.geneError = "";
  paintSpeculation();
  try {
    const qs = new URLSearchParams({
      code,
      beg: speculationGeneBegIso(),
      preset: "10,20,7",
    });
    const json = await api(`/api/stocks/line-gene?${qs.toString()}`, {
      bypassCache: refresh,
      writeCache: true,
    });
    if (json && json.ok === false) {
      throw new Error(json.error || json.message || "金叉股性失败");
    }
    speculationState.gene = json.data || null;
  } catch (err) {
    speculationState.geneError = err?.message || String(err);
  } finally {
    speculationState.geneLoading = false;
    paintSpeculation();
  }
}

async function loadSpeculation({ refresh = false } = {}) {
  if (!code) return;
  if (speculationState.loading) return;
  if (speculationState.bootstrapped && speculationState.data && !refresh) {
    paintSpeculation();
    if (!speculationState.gene) loadSpeculationGene({ refresh: false });
    else paintSpeculationGene();
    return;
  }
  speculationState.loading = true;
  speculationState.error = "";
  paintSpeculation();
  try {
    const qs = new URLSearchParams({ code, heat: "1" });
    const json = await api(`/api/stocks/speculation?${qs.toString()}`, {
      bypassCache: refresh,
      writeCache: true,
    });
    if (json && json.ok === false) {
      throw new Error(json.error || json.message || "炒作分析失败");
    }
    speculationState.data = json.data || null;
    speculationState.bootstrapped = true;
  } catch (err) {
    speculationState.error = err?.message || String(err);
  } finally {
    speculationState.loading = false;
    paintSpeculation();
    loadSpeculationGene({ refresh });
  }
}

async function loadAllNews({ refresh = false, group = newsGroup } = {}) {
  if (!code) return;
  if (els.refreshNewsBtn) els.refreshNewsBtn.disabled = true;
  if (refresh) newsBootstrapped[group] = true;
  await loadNewsGroup(group, { refresh });
  if (els.refreshNewsBtn) els.refreshNewsBtn.disabled = false;
}

function emotionDaysParam(days) {
  const n = Number(days);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function emotionDaysLabel(days) {
  const n = emotionDaysParam(days);
  if (!n) return "不限日期";
  return daysLabel(n);
}

function emotionKindLabel(kind) {
  const map = {
    all: "全部",
    news: "新闻",
    reports: "研报",
    notices: "公告",
    margin: "融资融券",
    other: "其他",
    qa: "问董秘",
    meeting: "说明会",
    hot: "热门",
    search: "搜索",
  };
  return map[kind] || kind || "";
}

function emotionSortLabel(sort) {
  const map = { time: "发帖时间", reply: "最新回复", hot: "热门", default: "相关度" };
  return map[sort] || sort || "";
}

function emotionApiQuery(extra = {}) {
  const source = isXqEmotion() ? XQ_EMOTION_SOURCE : isThsEmotion() ? THS_EMOTION_SOURCE : EMOTION_SOURCE;
  const qs = new URLSearchParams({
    code,
    source,
    ...extra,
  });
  return qs;
}

function syncEmotionSourceUi() {
  const source = emotionSource;
  if (els.panelEmotion) {
    els.panelEmotion.dataset.emotionSource = source;
  }
  if (els.emotionSourceBar) {
    els.emotionSourceBar.querySelectorAll("[data-source]").forEach((btn) => {
      const active = btn.getAttribute("data-source") === source;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
  }
  if (els.emotionScoresTitle) {
    els.emotionScoresTitle.textContent = isXqEmotion(source)
      ? "社区快照"
      : isThsEmotion(source)
        ? "讨论热度"
        : "千股千评";
  }
  if (els.emotionRankTitle) {
    els.emotionRankTitle.textContent = isXqEmotion(source)
      ? "热股排名"
      : isThsEmotion(source)
        ? "热度排名"
        : "人气排名";
  }
  if (els.emotionPostsTitle) {
    els.emotionPostsTitle.textContent = isXqEmotion(source) ? "讨论帖" : isThsEmotion(source) ? "讨论帖" : "股吧帖子";
  }
  if (els.emotionSearchTitle) {
    els.emotionSearchTitle.textContent = isXqEmotion(source) ? "搜帖" : "股吧搜索";
  }
  if (els.emotionSearchKeyword) {
    els.emotionSearchKeyword.placeholder = isXqEmotion(source)
      ? "关键词搜帖，默认可用公司名"
      : "搜帖，默认可用公司名";
  }
  paintEmotionScores();
  paintEmotionRank();
  paintEmotionPosts();
  paintEmotionSearch();
  if (isThsEmotion(source)) {
    setEmotionDetailOpen(Boolean(thsEmotionState.detail.postId));
    paintThsEmotionDetail();
  } else if (isXqEmotion(source)) {
    setEmotionDetailOpen(Boolean(xqEmotionState.detail?.postId));
    paintXqEmotionDetail();
  } else {
    setEmotionDetailOpen(Boolean(emotionState.detail?.postId));
    paintEmotionDetail();
  }
  syncEmotionHubLayout();
}

function setEmotionSource(nextSource, { reload = true } = {}) {
  const source = normalizeEmotionSource(nextSource);
  if (source === emotionSource) return;
  closeEmotionDetail();
  emotionSource = source;
  syncEmotionSourceUi();
  if (!reload || activeMainPanel !== "emotion") return;
  if (!emotionBootstrapped[source]) {
    emotionBootstrapped[source] = true;
    loadAllEmotion({ refresh: false });
  } else {
    paintEmotionScores();
    paintEmotionRank();
    paintEmotionPosts();
    paintEmotionSearch();
  }
}

function renderEmotionPostList(items, emptyText) {
  if (!items.length) {
    return `<p class="muted">${escapeHtml(emptyText)}</p>`;
  }
  return items
    .map((item) => {
      const postId = String(item.post_id || item.article_id || "").trim();
      const title = escapeHtml(item.title || "无标题");
      const url = String(item.url || "").trim();
      const bits = [
        item.published_at || "",
        item.author || item.media_name || "",
        item.comment_count ? `评 ${item.comment_count}` : "",
        item.click_count ? `阅 ${item.click_count}` : "",
        item.like_count ? `赞 ${item.like_count}` : "",
        emotionKindLabel(item.kind),
      ].filter(Boolean);
      const summary = escapeHtml(truncateText(item.summary || item.content || "", 180));
      const external = url
        ? `<a class="emotion-post-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" title="打开原文">↗</a>`
        : "";
      return `
        <article class="news-item emotion-post-item" data-post-id="${escapeHtml(postId)}" role="button" tabindex="0">
          <div class="news-item-meta">
            ${bits.map((bit) => `<span>${escapeHtml(bit)}</span>`).join("")}
            ${external}
          </div>
          <h3><button type="button" class="emotion-post-title" data-post-id="${escapeHtml(postId)}">${title}</button></h3>
          <p>${summary}</p>
        </article>
      `;
    })
    .join("");
}

function renderEmotionReplyList(items) {
  if (!items.length) {
    return `<p class="muted">暂无评论</p>`;
  }
  return items
    .map((item) => {
      const indent = item.is_child ? ' class="emotion-reply-child"' : "";
      return `
        <article class="news-item emotion-reply-item"${indent}>
          <div class="news-item-meta">
            <time>${escapeHtml(item.published_at || "-")}</time>
            <span>${escapeHtml(item.author || item.media_name || "-")}</span>
            ${item.user_tag && String(item.user_tag).toLowerCase() !== "ordinary" ? `<span>${escapeHtml(thsIdentityLabel(item.user_tag) || "认证")}</span>` : ""}
            ${item.like_count ? `<span>赞 ${escapeHtml(item.like_count)}</span>` : ""}
          </div>
          <p>${escapeHtml(item.content || item.summary || item.title || "")}</p>
        </article>
      `;
    })
    .join("");
}

function renderEmotionScores(data) {
  if (!data) return `<p class="muted">暂无千股千评数据</p>`;
  const item = Array.isArray(data.items) && data.items.length ? data.items[0] : data;
  const metrics = [
    ["综合得分", item.total_score],
    ["关注指数", item.focus],
    ["排名", item.rank],
    ["排名变化", item.rank_up],
    ["机构参与度", item.org_participate],
    ["收盘价", item.price],
    ["涨跌幅", item.change_rate != null ? `${item.change_rate}%` : ""],
    ["换手率", item.turnover_rate != null ? `${item.turnover_rate}%` : ""],
    ["市盈率", item.pe],
    ["主力成本", item.prime_cost],
    ["看多比例", item.ratio != null ? `${item.ratio}%` : ""],
    ["3日看多", item.ratio_3d != null ? `${item.ratio_3d}%` : ""],
    ["50日看多", item.ratio_50d != null ? `${item.ratio_50d}%` : ""],
  ].filter(([, value]) => value != null && value !== "" && value !== "-");
  if (!metrics.length) {
    return `<p class="muted">${escapeHtml(data.title || data.error || "暂无千股千评数据")}</p>`;
  }
  return `
    <div class="emotion-scores-grid">
      ${metrics
        .map(
          ([label, value]) => `
            <div class="emotion-score-metric">
              <span class="emotion-score-label">${escapeHtml(label)}</span>
              <strong class="emotion-score-value">${escapeHtml(displayValue(value))}</strong>
            </div>
          `
        )
        .join("")}
    </div>
    <p class="muted emotion-score-foot">${escapeHtml(item.published_at || data.trade_date || "")}</p>
  `;
}

function renderEmotionRankList(data) {
  const items = Array.isArray(data?.items) ? data.items : [];
  const currentRank = data?.rank;
  const hero = currentRank
    ? `<div class="em-rank-now">
         <span>当前人气</span>
         <strong>${escapeHtml(String(currentRank))}</strong>
         <em>名</em>
       </div>`
    : "";
  if (!items.length) {
    return `${hero}<p class="muted">${escapeHtml(data?.error || "暂无人气排名数据")}</p>`;
  }
  const rows = [...items]
    .reverse()
    .map((item) => {
      const rnk = item.rank != null && item.rank !== "" ? String(item.rank) : "-";
      const day = String(item.published_at || "").slice(0, 10);
      const url = String(item.url || "").trim();
      const place = url
        ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(rnk)}</a>`
        : escapeHtml(rnk);
      return `
        <article class="em-rank-row">
          <time>${escapeHtml(day || "-")}</time>
          <span class="em-rank-place">${place}</span>
        </article>
      `;
    })
    .join("");
  return `${hero}<div class="em-rank-rows">${rows}</div>`;
}

function paintEmotionScores() {
  if (isXqEmotion()) return paintXqEmotionScores();
  if (isThsEmotion()) return paintThsEmotionScores();
  if (!isEmEmotion()) return;
  const st = emotionState.scores;
  if (els.emotionScoresMeta) {
    const bits = ["千股千评", st.data?.name || stockDisplayName || code, st.updatedAt || "-"].filter(Boolean);
    els.emotionScoresMeta.textContent = st.loading ? "正在加载千股千评…" : bits.join(" · ");
  }
  if (els.emotionScoresHint) {
    els.emotionScoresHint.textContent = st.loading
      ? "正在从东方财富拉取千股千评…"
      : st.error || (st.data ? st.data.title || "" : "暂无千股千评数据");
  }
  if (!els.emotionScoresContent) return;
  if (st.loading && !st.data) {
    els.emotionScoresContent.innerHTML = `<p class="muted">正在加载千股千评…</p>`;
    return;
  }
  if (st.error && !st.data) {
    els.emotionScoresContent.innerHTML = `<p class="news-error">${escapeHtml(st.error)}</p>`;
    return;
  }
  els.emotionScoresContent.innerHTML = renderEmotionScores(st.data);
}

function paintEmotionRank() {
  if (isThsEmotion()) return;
  if (isXqEmotion()) return paintXqEmotionRank();
  if (!isEmEmotion()) return;
  const st = emotionState.rank;
  const currentRank = st.data?.rank;
  if (els.emotionRankMeta) {
    const bits = [
      "股吧人气",
      currentRank ? `当前第 ${currentRank} 名` : "",
      st.count ? `${st.count} 条历史` : "",
      st.updatedAt || "-",
    ].filter(Boolean);
    els.emotionRankMeta.textContent = st.loading ? "正在加载人气排名…" : bits.join(" · ");
  }
  if (els.emotionRankHint) {
    els.emotionRankHint.textContent = st.loading
      ? "正在从东方财富拉取人气排名…"
      : st.error || (st.items.length ? "近 30 个交易日排名" : "暂无人气排名数据");
  }
  if (!els.emotionRankList) return;
  if (st.loading && !st.items.length) {
    els.emotionRankList.innerHTML = `<p class="muted">正在加载人气排名…</p>`;
    return;
  }
  if (st.error && !st.items.length) {
    els.emotionRankList.innerHTML = `<p class="news-error">${escapeHtml(st.error)}</p>`;
    return;
  }
  els.emotionRankList.innerHTML = renderEmotionRankList(st.data || { items: st.items, error: st.error });
}

function paintEmotionPosts() {
  if (!isThsEmotion()) paintThsVoteSlot("");
  if (isXqEmotion()) return paintXqEmotionPosts();
  if (isThsEmotion()) return paintThsEmotionPosts();
  if (!isEmEmotion()) return;
  const st = emotionState.posts;
  if (els.emotionPostsMeta) {
    const bits = [
      emotionKindLabel(st.kind),
      emotionSortLabel(st.sort),
      emotionDaysLabel(st.days),
      st.total && st.total !== st.count ? `${st.count}/${st.total}` : `${st.count || st.items.length}`,
      st.updatedAt || "-",
    ].filter(Boolean);
    els.emotionPostsMeta.textContent = st.loading ? "正在查询股吧帖子…" : bits.join(" · ");
  }
  if (els.emotionPostsHint) {
    if (st.loading) {
      els.emotionPostsHint.textContent = "正在从东方财富股吧拉取帖子…";
    } else if (st.error) {
      els.emotionPostsHint.textContent = st.error;
    } else if (!st.items.length) {
      els.emotionPostsHint.textContent = "暂无匹配帖子，可换分类、排序或拉长区间";
    } else if (st.total > st.count) {
      els.emotionPostsHint.textContent = `已显示 ${st.count} / 共 ${st.total} 条`;
    } else {
      els.emotionPostsHint.textContent = st.withReplies ? "已附带部分帖子评论" : "点击标题查看正文与评论";
    }
  }
  if (!els.emotionPostsList) return;
  if (st.loading && !st.items.length) {
    els.emotionPostsList.innerHTML = `<p class="muted">正在查询股吧帖子…</p>`;
    return;
  }
  if (st.error && !st.items.length) {
    els.emotionPostsList.innerHTML = `<p class="news-error">${escapeHtml(st.error)}</p>`;
    return;
  }
  els.emotionPostsList.innerHTML = renderEmotionPostList(st.items, "暂无匹配的股吧帖子");
  syncEmPostSelection();
}

function paintEmotionSearch() {
  if (isThsEmotion()) return;
  if (isXqEmotion()) return paintXqEmotionSearch();
  if (!isEmEmotion()) return;
  const st = emotionState.search;
  if (els.emotionSearchMeta) {
    const bits = [
      st.keyword ? `「${st.keyword}」` : "股吧搜索",
      emotionSortLabel(st.sort),
      emotionDaysLabel(st.days),
      st.total && st.total !== st.count ? `${st.count}/${st.total}` : `${st.count || st.items.length}`,
      st.updatedAt || "-",
    ].filter(Boolean);
    els.emotionSearchMeta.textContent = st.loading ? "正在搜索股吧帖…" : bits.join(" · ");
  }
  if (els.emotionSearchHint) {
    if (st.loading) {
      els.emotionSearchHint.textContent = "正在搜索东方财富股吧…";
    } else if (st.error) {
      els.emotionSearchHint.textContent = st.error;
    } else if (!st.keyword) {
      els.emotionSearchHint.textContent = "输入关键词搜索，留空时可用公司名";
    } else if (!st.items.length) {
      els.emotionSearchHint.textContent = "暂无匹配结果，可换关键词或拉长区间";
    } else {
      els.emotionSearchHint.textContent = `关键词「${st.keyword}」`;
    }
  }
  if (!els.emotionSearchList) return;
  if (st.loading && !st.items.length) {
    els.emotionSearchList.innerHTML = `<p class="muted">正在搜索股吧帖…</p>`;
    return;
  }
  if (st.error && !st.items.length) {
    els.emotionSearchList.innerHTML = `<p class="news-error">${escapeHtml(st.error)}</p>`;
    return;
  }
  if (!st.keyword && !st.items.length) {
    els.emotionSearchList.innerHTML = `<p class="muted">输入关键词搜索股吧帖</p>`;
    return;
  }
  els.emotionSearchList.innerHTML = renderEmotionPostList(st.items, "暂无匹配的股吧帖子");
}

function emotionPostsQueryParams() {
  if (isXqEmotion()) return xqEmotionPostsQueryParams();
  if (isThsEmotion()) return thsEmotionPostsQueryParams();
  const days = emotionDaysParam(els.emotionPostsDays?.value);
  return {
    kind: (els.emotionPostsKind?.value || "all").trim(),
    sort: (els.emotionPostsSort?.value || "time").trim(),
    days,
    withReplies: Boolean(els.emotionPostsReplies?.checked),
  };
}

function emotionSearchQueryParams() {
  if (isThsEmotion()) return { keyword: "", sort: "hot", maxPages: 3 };
  if (isXqEmotion()) return xqEmotionSearchQueryParams();
  const keyword = (els.emotionSearchKeyword?.value || "").trim();
  return {
    keyword: keyword || stockDisplayName || code,
    sort: (els.emotionSearchSort?.value || "time").trim(),
    days: emotionDaysParam(els.emotionSearchDays?.value),
  };
}

async function loadEmotionScores() {
  if (!code) return;
  if (isXqEmotion()) return loadXqEmotionScores();
  if (isThsEmotion()) return loadThsEmotionScores();
  if (emotionState.scores.loading) return;
  emotionState.scores.loading = true;
  emotionState.scores.error = "";
  paintEmotionScores();
  const qs = emotionApiQuery({ channel: "scores" });
  try {
    const json = await api(`/api/stocks/emotion?${qs.toString()}`);
    const data = json.data || {};
    emotionState.scores.data = data;
    emotionState.scores.error = data.error || "";
    emotionState.scores.updatedAt = new Date().toLocaleString("zh-CN", { hour12: false });
    if (els.emotionScoresBody) els.emotionScoresBody.scrollTop = 0;
  } catch (err) {
    emotionState.scores.data = null;
    emotionState.scores.error = err.message || String(err);
  } finally {
    emotionState.scores.loading = false;
    paintEmotionScores();
  }
}

async function loadEmotionRank() {
  if (!code) return;
  if (isThsEmotion()) return;
  if (isXqEmotion()) return loadXqEmotionRank();
  if (emotionState.rank.loading) return;
  emotionState.rank.loading = true;
  emotionState.rank.error = "";
  paintEmotionRank();
  const qs = emotionApiQuery({ channel: "rank" });
  try {
    const json = await api(`/api/stocks/emotion?${qs.toString()}`);
    const data = json.data || {};
    emotionState.rank.data = data;
    emotionState.rank.items = Array.isArray(data.items) ? data.items : [];
    emotionState.rank.count = Number(data.count) || emotionState.rank.items.length;
    emotionState.rank.total = Number(data.total) || emotionState.rank.count;
    emotionState.rank.error = data.error || "";
    emotionState.rank.updatedAt = new Date().toLocaleString("zh-CN", { hour12: false });
    if (els.emotionRankBody) els.emotionRankBody.scrollTop = 0;
  } catch (err) {
    emotionState.rank.data = null;
    emotionState.rank.items = [];
    emotionState.rank.count = 0;
    emotionState.rank.total = 0;
    emotionState.rank.error = err.message || String(err);
  } finally {
    emotionState.rank.loading = false;
    paintEmotionRank();
  }
}

async function loadEmotionPosts() {
  if (!code) return;
  if (isXqEmotion()) return loadXqEmotionPosts();
  if (isThsEmotion()) return loadThsEmotionPosts();
  if (emotionState.posts.loading) return;
  const query = emotionPostsQueryParams();
  emotionState.posts.loading = true;
  emotionState.posts.error = "";
  emotionState.posts.kind = query.kind;
  emotionState.posts.sort = query.sort;
  emotionState.posts.days = query.days;
  emotionState.posts.withReplies = query.withReplies;
  if (els.emotionPostsQueryBtn) els.emotionPostsQueryBtn.disabled = true;
  paintEmotionPosts();
  const qs = emotionApiQuery({
    channel: "posts",
    kind: query.kind,
    sort: query.sort,
    max_pages: "3",
    replies: query.withReplies ? "1" : "0",
    days: String(query.days),
  });
  try {
    const json = await api(`/api/stocks/emotion?${qs.toString()}`);
    const data = json.data || {};
    emotionState.posts.items = Array.isArray(data.items) ? data.items : [];
    emotionState.posts.count = Number(data.count) || emotionState.posts.items.length;
    emotionState.posts.total = Number(data.total) || emotionState.posts.count;
    emotionState.posts.error = data.error || "";
    emotionState.posts.updatedAt = new Date().toLocaleString("zh-CN", { hour12: false });
    if (els.emotionPostsBody) els.emotionPostsBody.scrollTop = 0;
  } catch (err) {
    emotionState.posts.items = [];
    emotionState.posts.count = 0;
    emotionState.posts.total = 0;
    emotionState.posts.error = err.message || String(err);
  } finally {
    emotionState.posts.loading = false;
    if (els.emotionPostsQueryBtn) els.emotionPostsQueryBtn.disabled = false;
    paintEmotionPosts();
  }
}

async function loadEmotionSearch() {
  if (!code) return;
  if (isThsEmotion()) return;
  if (isXqEmotion()) return loadXqEmotionSearch();
  if (emotionState.search.loading) return;
  const query = emotionSearchQueryParams();
  if (!query.keyword) {
    emotionState.search.error = "请输入搜索关键词";
    paintEmotionSearch();
    return;
  }
  emotionState.search.loading = true;
  emotionState.search.error = "";
  emotionState.search.keyword = query.keyword;
  emotionState.search.sort = query.sort;
  emotionState.search.days = query.days;
  if (els.emotionSearchQueryBtn) els.emotionSearchQueryBtn.disabled = true;
  paintEmotionSearch();
  const qs = emotionApiQuery({
    channel: "search",
    q: query.keyword,
    sort: query.sort,
    max_pages: "3",
    days: String(query.days),
  });
  try {
    const json = await api(`/api/stocks/emotion?${qs.toString()}`);
    const data = json.data || {};
    emotionState.search.items = Array.isArray(data.items) ? data.items : [];
    emotionState.search.count = Number(data.count) || emotionState.search.items.length;
    emotionState.search.total = Number(data.total) || emotionState.search.count;
    emotionState.search.error = data.error || "";
    emotionState.search.updatedAt = new Date().toLocaleString("zh-CN", { hour12: false });
    if (els.emotionSearchBody) els.emotionSearchBody.scrollTop = 0;
  } catch (err) {
    emotionState.search.items = [];
    emotionState.search.count = 0;
    emotionState.search.total = 0;
    emotionState.search.error = err.message || String(err);
  } finally {
    emotionState.search.loading = false;
    if (els.emotionSearchQueryBtn) els.emotionSearchQueryBtn.disabled = false;
    paintEmotionSearch();
  }
}

async function loadAllEmotion({ refresh = false } = {}) {
  if (!code) return;
  if (els.refreshEmotionBtn) els.refreshEmotionBtn.disabled = true;
  if (refresh) emotionBootstrapped[emotionSource] = true;
  if (isXqEmotion()) {
    await loadXqEmotionAll();
  } else if (isThsEmotion()) {
    await loadThsEmotionAll();
  } else {
    await Promise.all([loadEmotionScores(), loadEmotionRank(), loadEmotionPosts()]);
  }
  if (els.refreshEmotionBtn) els.refreshEmotionBtn.disabled = false;
}

const FUND_HOLDERS_REPORT_DATES = [
  "2025-06-30",
  "2025-03-31",
  "2024-12-31",
  "2024-09-30",
  "2024-06-30",
  "2024-03-31",
  "2023-12-31",
  "2023-09-30",
];

function syncFundHoldersDateOptions() {
  if (!els.fundHoldersDate) return;
  const current = els.fundHoldersDate.value || "";
  const dates = [...FUND_HOLDERS_REPORT_DATES];
  const loaded = fundHoldersState.reportDate;
  if (loaded && !dates.includes(loaded)) {
    dates.unshift(loaded);
  }
  const options = ['<option value="">最新</option>'];
  for (const date of dates) {
    options.push(
      `<option value="${escapeHtml(date)}"${current === date ? " selected" : ""}>${escapeHtml(date)}</option>`
    );
  }
  els.fundHoldersDate.innerHTML = options.join("");
  syncHoldingsStatsDateOptions();
}

function holdingsStatsDateCandidates() {
  const dates = [];
  const seen = new Set();
  for (const date of [
    ...FUND_HOLDERS_REPORT_DATES,
    ...(holdersState.reportDates || []),
    holdersState.reportDate,
    fundHoldersState.reportDate,
  ]) {
    const day = String(date || "").trim();
    if (!day || seen.has(day)) continue;
    seen.add(day);
    dates.push(day);
  }
  dates.sort((a, b) => b.localeCompare(a));
  return dates;
}

function syncHoldingsStatsDateOptions() {
  if (!els.holdingsStatsDate) return;
  const select = els.holdingsStatsDate;
  const current = select.value || "";
  const dates = holdingsStatsDateCandidates();
  const nextValues = ["", ...dates];
  const prevValues = [...select.options].map((opt) => opt.value);
  const same =
    prevValues.length === nextValues.length &&
    prevValues.every((value, idx) => value === nextValues[idx]);
  if (!same) {
    select.innerHTML = [
      '<option value="">最新</option>',
      ...dates.map((date) => `<option value="${escapeHtml(date)}">${escapeHtml(date)}</option>`),
    ].join("");
  }
  const holdersValue = els.holdersDate?.value || "";
  const fundsValue = els.fundHoldersDate?.value || "";
  if (holdersValue === fundsValue) {
    select.value = holdersValue;
  } else if (current && dates.includes(current)) {
    select.value = current;
  } else {
    select.value = "";
  }
}

async function loadHoldingsStatsByDate({ refresh = false } = {}) {
  if (!code) return;
  const reportDate = (els.holdingsStatsDate?.value || "").trim();
  if (els.holdersDate) els.holdersDate.value = reportDate;
  if (els.fundHoldersDate) els.fundHoldersDate.value = reportDate;
  if (els.holdingsStatsDate) {
    els.holdingsStatsDate.disabled = true;
    els.holdingsStatsDate.value = reportDate;
  }
  try {
    await Promise.all([
      loadHolders({ refresh }),
      loadFundHolders({ refresh }),
    ]);
  } finally {
    if (els.holdingsStatsDate) {
      els.holdingsStatsDate.disabled = false;
      const holdersValue = els.holdersDate?.value || "";
      const fundsValue = els.fundHoldersDate?.value || "";
      if (holdersValue === fundsValue) els.holdingsStatsDate.value = holdersValue;
      else els.holdingsStatsDate.value = reportDate;
    }
  }
}

function fundHolderSortValue(item, key = fundHoldersState.sortKey) {
  if (key === "shares") return Number(item?.shares);
  if (key === "free") return Number(item?.free_float_ratio_raw);
  if (key === "mv") return Number(item?.market_value_raw);
  return Number(item?.weight_raw);
}

function sortedFundHolders(items = fundHoldersState.items) {
  const list = Array.isArray(items) ? [...items] : [];
  const key = fundHoldersState.sortKey || "shares";
  const dir = fundHoldersState.sortDir === "asc" ? 1 : -1;
  list.sort((a, b) => {
    const av = fundHolderSortValue(a, key);
    const bv = fundHolderSortValue(b, key);
    const aOk = Number.isFinite(av);
    const bOk = Number.isFinite(bv);
    if (!aOk && !bOk) return 0;
    if (!aOk) return 1;
    if (!bOk) return -1;
    if (av === bv) return 0;
    return av > bv ? dir : -dir;
  });
  return list;
}

function syncFundHoldersSortButtons() {
  const root = els.fundHoldersBody;
  if (!root) return;
  root.querySelectorAll("[data-fund-sort]").forEach((btn) => {
    const key = btn.getAttribute("data-fund-sort") || "";
    const active = key === fundHoldersState.sortKey;
    btn.classList.toggle("is-active", active);
    btn.classList.toggle("is-asc", active && fundHoldersState.sortDir === "asc");
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

function paintFundHolders() {
  const st = fundHoldersState;
  const sortLabels = {
    shares: "持股数量",
    weight: "占净值比",
    free: "占流通股",
    mv: "持股市值",
  };
  const sortLabel = sortLabels[st.sortKey] || "持股数量";
  const sortDirLabel = st.sortDir === "asc" ? "升序" : "降序";
  if (els.fundHoldersMeta) {
    const bits = [];
    if (st.reportDate) bits.push(`报告期 ${st.reportDate}`);
    if (st.count) bits.push(`${st.count} 只基金`);
    if (st.updatedAt) bits.push(`更新 ${st.updatedAt}`);
    els.fundHoldersMeta.textContent =
      st.loading && !st.items.length
        ? "正在加载…"
        : st.loading
          ? `${bits.join(" · ") || "基金持股"} · 刷新中…`
          : bits.join(" · ");
  }
  if (els.fundHoldersHint) {
    const hint = st.loading
      ? ""
      : st.error
        ? st.error
        : `按${sortLabel}${sortDirLabel} · 点击表头切换 · 基金季报披露`;
    els.fundHoldersHint.textContent = hint;
    els.fundHoldersHint.hidden = !hint;
  }
  syncFundHoldersSortButtons();
  if (!els.fundHoldersBodyRows) return;
  if (st.loading && !st.items.length) {
    els.fundHoldersBodyRows.innerHTML = `<tr class="is-empty"><td colspan="7">正在加载…</td></tr>`;
    return;
  }
  if (st.error) {
    els.fundHoldersBodyRows.innerHTML = `<tr class="is-empty"><td colspan="7">${escapeHtml(st.error)}</td></tr>`;
    return;
  }
  if (!st.items.length) {
    els.fundHoldersBodyRows.innerHTML = `<tr class="is-empty"><td colspan="7">暂无基金持股数据</td></tr>`;
    return;
  }
  els.fundHoldersBodyRows.innerHTML = sortedFundHolders(st.items)
    .map((item, idx) => {
      const fundCode = escapeHtml(item.code || "");
      const fundName = escapeHtml(item.name || "-");
      const shares = escapeHtml(displayValue(item.shares_fmt || fmtVol(item.shares)));
      const weight = escapeHtml(displayValue(item.weight));
      const freeRatio = escapeHtml(displayValue(item.free_float_ratio));
      const marketValue = escapeHtml(displayValue(item.market_value));
      return `<tr class="is-row">
        <td>${idx + 1}</td>
        <td class="mono">${fundCode}</td>
        <td>${fundName}</td>
        <td class="num">${shares}</td>
        <td class="num">${weight}</td>
        <td class="num">${freeRatio}</td>
        <td class="num">${marketValue}</td>
      </tr>`;
    })
    .join("");
}

async function loadFundHolders({ refresh = false } = {}) {
  if (!code || fundHoldersState.loading) return;
  const reportDate = (els.fundHoldersDate?.value || "").trim();
  fundHoldersState.loading = true;
  fundHoldersState.error = "";
  paintFundHolders();
  paintHoldingsStats();
  if (els.refreshHoldersBtn) els.refreshHoldersBtn.disabled = true;
  if (els.fundHoldersDate) {
    els.fundHoldersDate.disabled = true;
    els.fundHoldersDate.value = reportDate;
  }
  try {
    const qs = new URLSearchParams({ code });
    if (reportDate) qs.set("date", reportDate);
    if (refresh) qs.set("refresh", "1");
    const json = await api(`/api/stocks/fund-holders?${qs.toString()}`);
    const data = json.data || {};
    fundHoldersState.items = Array.isArray(data.items) ? data.items : [];
    fundHoldersState.count = Number(data.count) || fundHoldersState.items.length;
    fundHoldersState.reportDate = data.report_date || reportDate || "";
    fundHoldersState.updatedAt = data.updated_at || new Date().toLocaleString("zh-CN", { hour12: false });
    syncFundHoldersDateOptions();
    if (els.fundHoldersBody) els.fundHoldersBody.scrollTop = 0;
  } catch (err) {
    fundHoldersState.items = [];
    fundHoldersState.count = 0;
    fundHoldersState.error = err.message || String(err);
  } finally {
    fundHoldersState.loading = false;
    if (els.refreshHoldersBtn) {
      els.refreshHoldersBtn.disabled = holdersState.loading || holderNumState.loading;
    }
    if (els.fundHoldersDate) {
      els.fundHoldersDate.disabled = false;
      els.fundHoldersDate.value = reportDate;
    }
    paintFundHolders();
    paintHoldingsStats();
  }
}

function setupFundHoldersBox() {
  syncFundHoldersDateOptions();
  if (els.fundHoldersDate && els.fundHoldersDate.dataset.bound !== "1") {
    els.fundHoldersDate.dataset.bound = "1";
    els.fundHoldersDate.addEventListener("change", () => {
      loadFundHolders({ refresh: false });
    });
  }
  if (els.fundHoldersBody && els.fundHoldersBody.dataset.sortBound !== "1") {
    els.fundHoldersBody.dataset.sortBound = "1";
    els.fundHoldersBody.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-fund-sort]");
      if (!btn || !els.fundHoldersBody.contains(btn)) return;
      const key = btn.getAttribute("data-fund-sort") || "shares";
      if (fundHoldersState.sortKey === key) {
        fundHoldersState.sortDir = fundHoldersState.sortDir === "desc" ? "asc" : "desc";
      } else {
        fundHoldersState.sortKey = key;
        fundHoldersState.sortDir = "desc";
      }
      paintFundHolders();
    });
  }
  setupHoldingsStatsChart();
}

function normalizeHoldingsName(value) {
  return String(value || "")
    .replace(/[\s　]+/g, "")
    .replace(/[（(].*?[）)]/g, "")
    .toLowerCase();
}

function fundRatioPct(item, totalShares) {
  const direct = Number(item?.total_share_ratio_raw);
  if (Number.isFinite(direct)) return direct;
  const shares = Number(item?.shares);
  if (Number.isFinite(shares) && Number.isFinite(totalShares) && totalShares > 0) {
    return (shares / totalShares) * 100;
  }
  return null;
}

function computeHoldingsStats() {
  const holders = Array.isArray(holdersState.items) ? holdersState.items : [];
  const funds = Array.isArray(fundHoldersState.items) ? fundHoldersState.items : [];
  const totalShares = holdersState.totalShares;
  const topKeys = new Set();
  let majorPct = 0;
  let majorShares = 0;
  let majorCount = 0;
  for (const item of holders) {
    const nameKey = normalizeHoldingsName(item?.name);
    if (nameKey) topKeys.add(nameKey);
    const code = String(item?.holder_code || "").trim();
    if (code) topKeys.add(code.toLowerCase());
    majorCount += 1;
    const ratio = Number(item?.ratio);
    if (Number.isFinite(ratio)) majorPct += ratio;
    const shares = Number(item?.shares);
    if (Number.isFinite(shares)) majorShares += shares;
  }

  let fundPct = 0;
  let fundShares = 0;
  let fundCount = 0;
  let deduped = 0;
  const seenFunds = new Set();
  for (const item of funds) {
    const code = String(item?.code || "").trim().toLowerCase();
    const nameKey = normalizeHoldingsName(item?.name);
    const dedupeKey = code || nameKey;
    if (dedupeKey && seenFunds.has(dedupeKey)) {
      deduped += 1;
      continue;
    }
    if (dedupeKey) seenFunds.add(dedupeKey);
    const inTop =
      (code && topKeys.has(code)) || (nameKey && topKeys.has(nameKey));
    if (inTop) {
      deduped += 1;
      continue;
    }
    fundCount += 1;
    const ratio = fundRatioPct(item, totalShares);
    if (Number.isFinite(ratio)) fundPct += ratio;
    const shares = Number(item?.shares);
    if (Number.isFinite(shares)) fundShares += shares;
  }

  if ((!Number.isFinite(majorPct) || majorPct <= 0) && majorShares > 0 && totalShares > 0) {
    majorPct = (majorShares / totalShares) * 100;
  }
  if ((!Number.isFinite(fundPct) || fundPct <= 0) && fundShares > 0 && totalShares > 0) {
    fundPct = (fundShares / totalShares) * 100;
  }

  majorPct = Math.max(0, Number.isFinite(majorPct) ? majorPct : 0);
  fundPct = Math.max(0, Number.isFinite(fundPct) ? fundPct : 0);
  const used = majorPct + fundPct;
  const otherPct = used > 0 ? Math.max(0, 100 - used) : 0;
  return {
    ready: holders.length > 0 || funds.length > 0,
    loading: holdersState.loading || fundHoldersState.loading,
    error: holdersState.error || fundHoldersState.error || "",
    majorPct,
    fundPct,
    otherPct,
    majorShares,
    fundShares,
    majorCount,
    fundCount,
    deduped,
    holdersDate: holdersState.reportDate || "",
    fundsDate: fundHoldersState.reportDate || "",
  };
}

function paintHoldingsStats() {
  const stats = computeHoldingsStats();
  if (els.holdingsStatsDate) {
    els.holdingsStatsDate.disabled = Boolean(stats.loading);
  }
  syncHoldingsStatsDateOptions();
  if (els.holdingsStatsMeta) {
    if (stats.loading && !stats.ready) {
      els.holdingsStatsMeta.textContent = "正在加载…";
    } else if (stats.loading) {
      els.holdingsStatsMeta.textContent = "刷新中…";
    } else if (!stats.ready) {
      els.holdingsStatsMeta.textContent = stats.error || "暂无持股统计";
    } else {
      const bits = [];
      if (stats.holdersDate || stats.fundsDate) {
        bits.push(
          stats.holdersDate && stats.fundsDate && stats.holdersDate !== stats.fundsDate
            ? `股东 ${stats.holdersDate} / 基金 ${stats.fundsDate}`
            : `报告期 ${stats.holdersDate || stats.fundsDate}`
        );
      }
      if (stats.deduped) bits.push(`去重 ${stats.deduped}`);
      els.holdingsStatsMeta.textContent = bits.join(" · ") || "持股结构";
    }
  }

  const empty = !stats.loading && !stats.ready;
  if (els.holdingsStatsChartEmpty) {
    els.holdingsStatsChartEmpty.classList.toggle("hidden", !empty);
    els.holdingsStatsChartEmpty.textContent = stats.error || "暂无持股统计";
  }
  if (els.holdingsStatsBar) {
    if (!stats.ready) {
      els.holdingsStatsBar.hidden = true;
      els.holdingsStatsBar.innerHTML = "";
      els.holdingsStatsBar.removeAttribute("aria-label");
    } else {
      const segs = [
        ["major", stats.majorPct],
        ["fund", stats.fundPct],
        ["other", stats.otherPct],
      ].filter(([, pct]) => Number.isFinite(pct) && pct > 0.0001);
      els.holdingsStatsBar.hidden = false;
      els.holdingsStatsBar.setAttribute(
        "aria-label",
        `大股东 ${stats.majorPct.toFixed(2)}%，基金 ${stats.fundPct.toFixed(2)}%，其他 ${stats.otherPct.toFixed(2)}%`
      );
      els.holdingsStatsBar.innerHTML = segs
        .map(
          ([key, pct]) =>
            `<span class="holdings-stats-seg holdings-stats-seg--${key}" style="flex:${pct.toFixed(3)} 0 0"></span>`
        )
        .join("");
    }
  }

  if (!els.holdingsStatsLegend) return;
  if (!stats.ready) {
    els.holdingsStatsLegend.innerHTML = "";
    return;
  }

  const rows = [
    {
      key: "major",
      label: "大股东",
      value: `${stats.majorPct.toFixed(2)}%`,
      detail: [
        stats.majorCount ? `${stats.majorCount} 户` : "",
        stats.majorShares > 0 ? `${fmtVol(stats.majorShares)}股` : "",
      ]
        .filter(Boolean)
        .join(" · ") || "前十大股东",
    },
    {
      key: "fund",
      label: "基金",
      value: `${stats.fundPct.toFixed(2)}%`,
      detail: stats.fundCount
        ? `${stats.fundCount} 只${stats.fundShares > 0 ? ` · ${fmtVol(stats.fundShares)}股` : ""}`
        : stats.deduped
          ? "已计入大股东"
          : "基金季报",
    },
    {
      key: "other",
      label: "其他",
      value: `${stats.otherPct.toFixed(2)}%`,
      detail: "剩余股本",
    },
  ];

  els.holdingsStatsLegend.innerHTML = rows
    .map(
      (row) => `<li class="holdings-stats-metric holdings-stats-metric--${row.key}">
        <span class="holdings-stats-metric-label">${escapeHtml(row.label)}</span>
        <span class="holdings-stats-metric-value">${escapeHtml(row.value)}</span>
        <span class="holdings-stats-metric-detail">${escapeHtml(row.detail)}</span>
      </li>`
    )
    .join("");
}

function setupHoldingsStatsChart() {
  syncHoldingsStatsDateOptions();
  if (els.holdingsStatsDate && els.holdingsStatsDate.dataset.bound !== "1") {
    els.holdingsStatsDate.dataset.bound = "1";
    els.holdingsStatsDate.addEventListener("change", () => {
      void loadHoldingsStatsByDate({ refresh: false });
    });
  }
}

function holderChangeClass(item) {
  const n = Number(item?.change);
  if (Number.isFinite(n) && n !== 0) return n > 0 ? "change-up" : "change-down";
  const text = `${item?.status || ""} ${item?.change_fmt || ""}`;
  if (/增持|新进/.test(text)) return "change-up";
  if (/减持|减仓|退出/.test(text)) return "change-down";
  return "";
}

function mergeHolderReportDates(incoming) {
  const dates = [];
  const seen = new Set();
  for (const date of [...(incoming || []), ...(holdersState.reportDates || [])]) {
    const day = String(date || "").trim();
    if (!day || seen.has(day)) continue;
    seen.add(day);
    dates.push(day);
  }
  dates.sort((a, b) => b.localeCompare(a));
  return dates;
}

function syncHoldersDateOptions() {
  if (!els.holdersDate) return;
  const select = els.holdersDate;
  const current = select.value || "";
  const dates = mergeHolderReportDates([holdersState.reportDate]);
  holdersState.reportDates = dates;
  const nextValues = ["", ...dates];
  const prevValues = [...select.options].map((opt) => opt.value);
  const same =
    prevValues.length === nextValues.length &&
    prevValues.every((value, idx) => value === nextValues[idx]);
  if (!same) {
    select.innerHTML = [
      '<option value="">最新</option>',
      ...dates.map((date) => `<option value="${escapeHtml(date)}">${escapeHtml(date)}</option>`),
    ].join("");
  }
  if (current && dates.includes(current)) select.value = current;
  else if (!current) select.value = "";
  syncHoldingsStatsDateOptions();
}

function paintHolders() {
  const st = holdersState;
  if (els.holdersMeta) {
    const bits = [];
    if (st.reportDate) bits.push(`报告期 ${st.reportDate}`);
    if (st.count) bits.push(`${st.count} 人`);
    if (st.totalSharesFmt) bits.push(`总股本 ${st.totalSharesFmt}`);
    if (st.updatedAt) bits.push(`更新 ${st.updatedAt}`);
    els.holdersMeta.textContent =
      st.loading && !st.items.length
        ? "正在加载…"
        : st.loading
          ? `${bits.join(" · ") || "前十大股东"} · 刷新中…`
          : bits.join(" · ");
  }
  if (els.holdersHint) {
    const hint = st.loading
      ? ""
      : st.error
        ? st.error
        : "按持股数量排名 · 定期报告披露";
    els.holdersHint.textContent = hint;
    els.holdersHint.hidden = !hint;
  }
  if (!els.holdersBodyRows) return;
  if (st.loading && !st.items.length) {
    els.holdersBodyRows.innerHTML = `<tr class="is-empty"><td colspan="7">正在加载…</td></tr>`;
    return;
  }
  if (st.error) {
    els.holdersBodyRows.innerHTML = `<tr class="is-empty"><td colspan="7">${escapeHtml(st.error)}</td></tr>`;
    return;
  }
  if (!st.items.length) {
    els.holdersBodyRows.innerHTML = `<tr class="is-empty"><td colspan="7">暂无十大股东数据</td></tr>`;
    return;
  }
  els.holdersBodyRows.innerHTML = st.items
    .map((item) => {
      const rank = escapeHtml(item.rank || "");
      const name = escapeHtml(item.name || "-");
      const shares = escapeHtml(displayValue(item.shares_fmt));
      const ratio = escapeHtml(displayValue(item.ratio_fmt));
      const change = escapeHtml(displayValue(item.change_fmt));
      const kind = escapeHtml(displayValue(item.shares_type || item.holder_type));
      const marketValue = escapeHtml(displayValue(item.market_value_fmt));
      const changeCls = holderChangeClass(item);
      return `<tr class="is-row">
        <td>${rank}</td>
        <td>${name}</td>
        <td class="num">${shares}</td>
        <td class="num">${ratio}</td>
        <td class="num ${changeCls}">${change}</td>
        <td>${kind}</td>
        <td class="num">${marketValue}</td>
      </tr>`;
    })
    .join("");
}

async function loadHolders({ refresh = false } = {}) {
  if (!code || holdersState.loading) return;
  const reportDate = (els.holdersDate?.value || "").trim();
  holdersState.loading = true;
  holdersState.error = "";
  paintHolders();
  paintHoldingsStats();
  if (els.refreshHoldersBtn) els.refreshHoldersBtn.disabled = true;
  if (els.holdersDate) {
    els.holdersDate.disabled = true;
    els.holdersDate.value = reportDate;
  }
  try {
    const qs = new URLSearchParams({ code });
    if (reportDate) qs.set("date", reportDate);
    if (refresh) qs.set("refresh", "1");
    const json = await api(`/api/stocks/holders?${qs.toString()}`);
    const data = json.data || {};
    holdersState.items = Array.isArray(data.items) ? data.items : [];
    holdersState.count = Number(data.count) || holdersState.items.length;
    holdersState.reportDate = data.report_date || reportDate || "";
    holdersState.reportDates = mergeHolderReportDates(data.report_dates);
    holdersState.totalShares = Number(data.total_shares);
    if (!Number.isFinite(holdersState.totalShares)) holdersState.totalShares = null;
    holdersState.totalSharesFmt = data.total_shares_fmt || "";
    holdersState.updatedAt = data.updated_at || new Date().toLocaleString("zh-CN", { hour12: false });
    syncHoldersDateOptions();
    if (els.holdersBody) els.holdersBody.scrollTop = 0;
  } catch (err) {
    holdersState.items = [];
    holdersState.count = 0;
    holdersState.totalShares = null;
    holdersState.error = err.message || String(err);
  } finally {
    holdersState.loading = false;
    if (els.refreshHoldersBtn) {
      els.refreshHoldersBtn.disabled =
        fundHoldersState.loading || holderNumState.loading;
    }
    if (els.holdersDate) {
      els.holdersDate.disabled = false;
      if (reportDate && (holdersState.reportDates || []).includes(reportDate)) {
        els.holdersDate.value = reportDate;
      } else if (!reportDate) {
        els.holdersDate.value = "";
      }
    }
    paintHolders();
    paintHoldingsStats();
  }
}

function setupHoldersBox() {
  syncHoldersDateOptions();
  if (els.holdersDate && els.holdersDate.dataset.bound !== "1") {
    els.holdersDate.dataset.bound = "1";
    els.holdersDate.addEventListener("change", () => {
      loadHolders({ refresh: false });
    });
  }
  setupHolderNumChart();
}

function setHolderNumStatus(message, { empty = false } = {}) {
  if (els.holderNumMeta) els.holderNumMeta.textContent = message || "";
  if (els.holderNumChartEmpty) {
    els.holderNumChartEmpty.textContent = empty ? message || "暂无股东户数" : "暂无股东户数";
    els.holderNumChartEmpty.classList.toggle("hidden", !empty);
  }
}

function hideHolderNumHoverCard() {
  if (!els.holderNumHoverCard) return;
  els.holderNumHoverCard.classList.add("hidden");
  els.holderNumHoverCard.setAttribute("aria-hidden", "true");
  els.holderNumHoverCard.innerHTML = "";
}

function showHolderNumHoverCard() {
  if (!els.holderNumHoverCard) return;
  els.holderNumHoverCard.classList.remove("hidden");
  els.holderNumHoverCard.setAttribute("aria-hidden", "false");
}

function paintHolderNumHover(item) {
  if (!els.holderNumHoverCard || !item) return;
  const changeTone =
    Number(item.change) > 0 ? "up" : Number(item.change) < 0 ? "down" : "";
  const rows = [
    ["户数", item.holder_num_fmt || fmtVol(item.holder_num)],
    ["变动", item.change_fmt || "—", changeTone],
    ["环比", item.change_ratio_fmt || "—", changeTone],
    ["户均持股", item.avg_hold_num_fmt || fmtVol(item.avg_hold_num)],
  ]
    .map(([label, value, tone]) => {
      const cls = tone ? ` chart-hover-card-value--${tone}` : "";
      return `<span class="chart-hover-card-row"><span class="chart-hover-card-label">${escapeHtml(label)}</span><span class="chart-hover-card-value${cls}">${escapeHtml(displayValue(value))}</span></span>`;
    })
    .join("");
  els.holderNumHoverCard.innerHTML = `<div class="chart-hover-card-rows chart-hover-card-rows--inline"><span class="chart-hover-card-time">${escapeHtml(item.time || "")}</span>${rows}</div>`;
  showHolderNumHoverCard();
}

function holderNumLayout(w, h) {
  const padL = 54;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  return {
    w,
    h,
    padL,
    padR,
    padT,
    padB,
    plotW: Math.max(1, w - padL - padR),
    plotH: Math.max(1, h - padT - padB),
  };
}

function fitHolderNumCanvas() {
  const canvas = els.holderNumChart;
  const wrap = els.holderNumChartWrap;
  if (!canvas || !wrap) return null;
  const rect = wrap.getBoundingClientRect();
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const width = Math.max(1, Math.floor(rect.width));
  const height = Math.max(1, Math.floor(rect.height || 168));
  const nextW = Math.floor(width * dpr);
  const nextH = Math.floor(height * dpr);
  const resized = canvas.width !== nextW || canvas.height !== nextH;
  if (resized) {
    canvas.width = nextW;
    canvas.height = nextH;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, width, height, layout: holderNumLayout(width, height), resized };
}

function renderHolderNumChart(hoverIndex = holderNumState.hoverIndex) {
  const pack = fitHolderNumCanvas();
  if (!pack) return;
  const { ctx, layout } = pack;
  const items = holderNumState.items || [];
  const colors = chartColors();
  ctx.clearRect(0, 0, layout.w, layout.h);

  if (!items.length) {
    hideHolderNumHoverCard();
    return;
  }

  const values = items
    .map((d) => Number(d.holder_num))
    .filter((n) => Number.isFinite(n));
  if (!values.length) {
    setHolderNumStatus("暂无股东户数", { empty: true });
    return;
  }

  let vmin = Math.min(...values);
  let vmax = Math.max(...values);
  if (vmin === vmax) {
    vmin -= Math.abs(vmin) * 0.05 || 1;
    vmax += Math.abs(vmax) * 0.05 || 1;
  }
  const pad = (vmax - vmin) * 0.08;
  vmin -= pad;
  vmax += pad;

  const n = items.length;
  const xAt = (i) => layout.padL + (n <= 1 ? layout.plotW / 2 : (i / (n - 1)) * layout.plotW);
  const yAt = (v) => layout.padT + ((vmax - v) / (vmax - vmin)) * layout.plotH;

  ctx.strokeStyle = colors.grid;
  ctx.lineWidth = 1;
  for (let i = 0; i <= 3; i += 1) {
    const y = layout.padT + (layout.plotH * i) / 3;
    ctx.beginPath();
    ctx.moveTo(layout.padL, y);
    ctx.lineTo(layout.padL + layout.plotW, y);
    ctx.stroke();
  }

  ctx.fillStyle = colors.muted;
  ctx.font = "11px ui-sans-serif, system-ui, sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let i = 0; i <= 3; i += 1) {
    const v = vmax - ((vmax - vmin) * i) / 3;
    const y = layout.padT + (layout.plotH * i) / 3;
    ctx.fillText(fmtVol(v), layout.padL - 8, y);
  }

  ctx.beginPath();
  items.forEach((d, i) => {
    const v = Number(d.holder_num);
    if (!Number.isFinite(v)) return;
    const x = xAt(i);
    const y = yAt(v);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = colors.accent;
  ctx.lineWidth = 2;
  ctx.stroke();

  const last = items[items.length - 1];
  if (last && Number.isFinite(Number(last.holder_num))) {
    const x = xAt(items.length - 1);
    const y = yAt(Number(last.holder_num));
    ctx.fillStyle = colors.accent;
    ctx.beginPath();
    ctx.arc(x, y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = colors.muted;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const labelIdx = [0, Math.floor((n - 1) / 2), n - 1].filter((v, i, arr) => arr.indexOf(v) === i);
  for (const i of labelIdx) {
    const d = items[i];
    if (!d) continue;
    ctx.fillText(String(d.time || "").slice(0, 7), xAt(i), layout.padT + layout.plotH + 8);
  }

  const hi = hoverIndex == null ? null : Math.max(0, Math.min(n - 1, hoverIndex));
  if (hi != null && items[hi]) {
    const d = items[hi];
    const v = Number(d.holder_num);
    const x = xAt(hi);
    const y = Number.isFinite(v) ? yAt(v) : layout.padT + layout.plotH / 2;
    ctx.strokeStyle = colors.cross;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, layout.padT);
    ctx.lineTo(x, layout.padT + layout.plotH);
    ctx.stroke();
    if (Number.isFinite(v)) {
      ctx.fillStyle = colors.accent;
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    paintHolderNumHover(d);
  } else {
    hideHolderNumHoverCard();
  }
}

function refreshHolderNumMeta() {
  const st = holderNumState;
  if (st.loading) {
    setHolderNumStatus(st.items.length ? "刷新中…" : "正在加载…");
    return;
  }
  if (st.error) {
    setHolderNumStatus(st.error, { empty: true });
    return;
  }
  const items = st.items || [];
  if (!items.length) {
    setHolderNumStatus("暂无股东户数", { empty: true });
    return;
  }
  const latest = st.latest || items[items.length - 1] || {};
  const bits = [];
  if (latest.time) bits.push(latest.time);
  if (latest.holder_num_fmt || latest.holder_num != null) {
    bits.push(`户数 ${latest.holder_num_fmt || fmtVol(latest.holder_num)}`);
  }
  if (latest.change_fmt) bits.push(`变动 ${latest.change_fmt}`);
  if (latest.change_ratio_fmt) bits.push(latest.change_ratio_fmt);
  if (latest.avg_hold_num_fmt) bits.push(`户均 ${latest.avg_hold_num_fmt}`);
  bits.push(`${items.length} 期`);
  setHolderNumStatus(bits.join(" · "));
}

async function loadHolderNum({ refresh = false } = {}) {
  if (!code || holderNumState.loading) return;
  holderNumState.loading = true;
  holderNumState.error = "";
  refreshHolderNumMeta();
  hideHolderNumHoverCard();
  try {
    const qs = new URLSearchParams({ code, limit: "120" });
    if (refresh) qs.set("refresh", "1");
    const json = await api(`/api/stocks/holder-num?${qs.toString()}`);
    const data = json.data || {};
    holderNumState.items = Array.isArray(data.items) ? data.items : [];
    holderNumState.latest = data.latest || holderNumState.items[holderNumState.items.length - 1] || null;
    holderNumState.source = data.source || "";
    holderNumState.updatedAt = data.updated_at || "";
    holderNumState.hoverIndex = null;
    holderNumState.loading = false;
    refreshHolderNumMeta();
    renderHolderNumChart();
  } catch (err) {
    holderNumState.items = [];
    holderNumState.latest = null;
    holderNumState.error = err.message || String(err);
    holderNumState.loading = false;
    refreshHolderNumMeta();
    renderHolderNumChart();
  } finally {
    if (els.refreshHoldersBtn) {
      els.refreshHoldersBtn.disabled = holdersState.loading || fundHoldersState.loading;
    }
  }
}

function setupHolderNumChart() {
  if (!els.holderNumChart || els.holderNumChart.dataset.bound === "1") return;
  els.holderNumChart.dataset.bound = "1";

  const indexFromEvent = (evt) => {
    const rect = els.holderNumChart.getBoundingClientRect();
    const layout = holderNumLayout(rect.width, rect.height);
    const items = holderNumState.items || [];
    if (!items.length) return null;
    const x = evt.clientX - rect.left;
    const t = (x - layout.padL) / Math.max(1, layout.plotW);
    const idx = Math.round(t * (items.length - 1));
    if (!Number.isFinite(idx)) return null;
    return Math.max(0, Math.min(items.length - 1, idx));
  };

  els.holderNumChart.addEventListener("pointermove", (evt) => {
    const idx = indexFromEvent(evt);
    if (idx == null) return;
    if (holderNumState.hoverIndex === idx) return;
    holderNumState.hoverIndex = idx;
    renderHolderNumChart(idx);
  });
  els.holderNumChart.addEventListener("pointerleave", () => {
    if (holderNumState.hoverIndex == null) return;
    holderNumState.hoverIndex = null;
    renderHolderNumChart(null);
  });

  if (typeof ResizeObserver !== "undefined" && els.holderNumChartWrap) {
    let raf = 0;
    const ro = new ResizeObserver(() => {
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        raf = 0;
        renderHolderNumChart();
      });
    });
    ro.observe(els.holderNumChartWrap);
  }
}

function lhbTone(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n === 0) return "flat";
  return n > 0 ? "up" : "down";
}

function lhbFmtPct(value) {
  if (value == null || value === "") return "—";
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return `${n > 0 ? "+" : ""}${n.toFixed(2)}%`;
}

function lhbFmtYi(value) {
  if (value == null || value === "") return "—";
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (abs >= 1e8) return `${sign}${(abs / 1e8).toFixed(2)}亿`;
  if (abs >= 1e4) return `${sign}${(abs / 1e4).toFixed(1)}万`;
  return `${sign}${abs.toFixed(0)}`;
}

function financialsPick(row, ...keys) {
  for (const key of keys) {
    if (!row || !Object.prototype.hasOwnProperty.call(row, key)) continue;
    const value = row[key];
    if (value != null && value !== "" && value !== "-" && value !== "--") return value;
  }
  return null;
}

function financialsDate(row) {
  return String(row?.REPORT_DATE || row?.REPORTDATE || "").slice(0, 10);
}

function financialsIsAnnual(row) {
  const day = financialsDate(row);
  return day.length >= 7 && day.slice(5, 7) === "12";
}

function financialsPeriodLabel(row) {
  const day = financialsDate(row);
  if (day.length < 7) {
    const name = String(row?.PERIOD_LABEL || row?.REPORT_DATE_NAME || "").trim();
    return name || day || "—";
  }
  const year = day.slice(0, 4);
  const month = day.slice(5, 7);
  if (financialsState.cadence === "annual") return year;
  const mapping = { "03": "一季", "06": "中报", "09": "三季", "12": "年报" };
  return `${year}${mapping[month] || ""}`;
}

const FINANCIALS_SHEETS = {
  income: {
    title: "利润表",
    hint: "精读藏空行，完整显示全部科目。",
    mixKeys: ["OPERATE_INCOME", "TOTAL_OPERATE_INCOME", "TOTALOPERATEREVE", "OPERATE_INCOME_PK"],
    lines: [],
  },
  balance: {
    title: "资产负债表",
    hint: "期末时点数。精读藏空行，完整显示全部科目。同比为去年同期；占比分母为资产总计。",
    mixKeys: ["TOTAL_ASSETS", "TOTAL_ASSETS_PK"],
    lines: [],
  },
  cashflow: {
    title: "现金流量表",
    hint: "直接法三段：经营 / 投资 / 筹资净额 ± 汇率 = 现金净增加。精读藏空行，补充资料默认收起。",
    mixKeys: ["SALES_SERVICES"],
    lines: [],
  },
};

function financialsNormalizeSheet(sheet) {
  const raw = String(sheet || "").trim().toLowerCase();
  if (raw === "income" || raw === "cashflow" || raw === "chart") return raw;
  return "balance";
}

function financialsIsChart(sheet = financialsState.sheet) {
  return financialsNormalizeSheet(sheet) === "chart";
}

function financialsSheetHasDensity(sheet) {
  return Boolean(financialsNormalizeSheet(sheet));
}

function financialsNormalizeCadence(value) {
  return value === "annual" ? "annual" : "quarterly";
}

function financialsNormalizeRange(value) {
  return value === "all" ? "all" : "short";
}

function financialsNormalizeRead(value) {
  if (value === "amount" || value === "mix") return value;
  return "yoy";
}

function financialsNormalizeDensity(value) {
  return value === "full" ? "full" : "focus";
}

function financialsNormalizeUnit(value) {
  return value === "wan" ? "wan" : "yi";
}

function financialsUnitLabel(unit = financialsState.unit) {
  return financialsNormalizeUnit(unit) === "wan" ? "万元" : "亿元";
}

function financialsSheetLines(sheet) {
  const key = financialsNormalizeSheet(sheet);
  const fromApi = financialsState.lines?.[key];
  if (Array.isArray(fromApi) && fromApi.length) return fromApi;
  return FINANCIALS_SHEETS[key]?.lines || [];
}

function financialsSheetRows(sheet = financialsState.sheet) {
  const key = financialsNormalizeSheet(sheet);
  if (key === "income") return financialsState.income;
  if (key === "balance") return financialsState.balance;
  if (key === "cashflow") return financialsState.cashflow;
  return financialsState.items;
}

function financialsCadenceItems(rows = financialsSheetRows()) {
  const list = Array.isArray(rows) ? rows : [];
  if (financialsState.cadence === "annual") return list.filter(financialsIsAnnual);
  return list;
}

function financialsVisibleItems(rows = financialsSheetRows()) {
  const list = financialsCadenceItems(rows);
  if (financialsState.range === "all") return list;
  const limit = financialsState.cadence === "annual" ? 5 : 8;
  return list.slice(0, limit);
}

function financialsPeriodIndex(rows) {
  const map = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const day = financialsDate(row);
    if (day.length >= 7) map.set(day.slice(0, 7), row);
  }
  return map;
}

function financialsPriorRow(row, index) {
  const day = financialsDate(row);
  if (day.length < 7) return null;
  const year = Number(day.slice(0, 4));
  if (!Number.isFinite(year)) return null;
  return index.get(`${year - 1}-${day.slice(5, 7)}`) || null;
}

function financialsIsAppendixGroup(label) {
  return /补充资料|不能重分类|能重分类/.test(String(label || ""));
}

function financialsIsSkipGroup(line) {
  return financialsIsGroupRow(line) && /审计意见/.test(String(line.label || ""));
}

function financialsIsCaptionGroup(line) {
  if (!financialsIsGroupRow(line)) return false;
  if (line.caption) return true;
  return /按经营持续性|按所有权归属/.test(String(line.label || ""));
}

function financialsIndentDepth(line) {
  const raw = line?.indent;
  if (raw === true) return 1;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function financialsLineNoise(line) {
  return /平衡项目|其他项目/.test(String(line?.label || ""));
}

function financialsEnsureCollapsed(sheet) {
  const key = financialsNormalizeSheet(sheet);
  if (!financialsState.collapsed[key]) {
    const pack = {};
    for (const line of financialsSheetLines(key)) {
      if (line.group && financialsIsAppendixGroup(line.label)) pack[line.label] = true;
    }
    financialsState.collapsed[key] = pack;
  }
  return financialsState.collapsed[key];
}

function financialsNum(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function financialsFmtMoney(n, unit = financialsState.unit) {
  if (n == null || !Number.isFinite(n)) return "—";
  const x = n / (financialsNormalizeUnit(unit) === "wan" ? 1e4 : 1e8);
  const sign = x < 0 ? "-" : "";
  const abs = Math.abs(x);
  return `${sign}${abs >= 100 ? abs.toFixed(1) : abs.toFixed(2)}`;
}

function financialsFmtLevel(n, kind = "money", unit = financialsState.unit) {
  if (n == null || !Number.isFinite(n)) return "—";
  if (kind === "pct" || kind === "ratio") return `${n.toFixed(2)}%`;
  if (kind === "x") {
    const x = n > 50 ? n / 100 : n;
    return `${x.toFixed(2)}x`;
  }
  if (kind === "eps") return n.toFixed(3);
  return financialsFmtMoney(n, unit);
}

function financialsYoyPack(curr, prev, kind = "money") {
  if (curr == null || prev == null || !Number.isFinite(curr) || !Number.isFinite(prev)) return null;
  if (kind === "pct" || kind === "ratio" || kind === "x") {
    const delta = curr - prev;
    if (!Number.isFinite(delta)) return null;
    const suffix = kind === "x" ? "x" : "";
    return { text: `${delta > 0 ? "+" : ""}${delta.toFixed(1)}${suffix}`, tone: lhbTone(delta) };
  }
  if (prev === 0) return null;
  const yoy = ((curr - prev) / Math.abs(prev)) * 100;
  return { text: `${yoy > 0 ? "+" : ""}${yoy.toFixed(1)}%`, tone: lhbTone(yoy) };
}

function syncFinancialsToolbar() {
  const st = financialsState;
  st.sheet = financialsNormalizeSheet(st.sheet);
  st.cadence = financialsNormalizeCadence(st.cadence);
  st.range = financialsNormalizeRange(st.range);
  st.read = financialsNormalizeRead(st.read);
  st.unit = financialsNormalizeUnit(st.unit);
  st.density = financialsNormalizeDensity(st.density);
  if (els.financialsSheetSeg) {
    els.financialsSheetSeg.querySelectorAll("[data-sheet]").forEach((btn) => {
      const active = btn.getAttribute("data-sheet") === st.sheet;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
  }
  if (els.financialsFilterSeg) {
    els.financialsFilterSeg.querySelectorAll("[data-cadence]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-cadence") === st.cadence);
    });
  }
  if (els.financialsRangeSeg) {
    els.financialsRangeSeg.querySelectorAll("[data-range]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-range") === st.range);
    });
  }
  if (els.financialsRangeShortBtn) {
    els.financialsRangeShortBtn.textContent = st.cadence === "annual" ? "近5年" : "近8期";
  }
  if (els.financialsReadSeg) {
    els.financialsReadSeg.querySelectorAll("[data-read]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-read") === st.read);
    });
  }
  if (els.financialsUnitSeg) {
    els.financialsUnitSeg.querySelectorAll("[data-unit]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-unit") === st.unit);
    });
  }
  if (els.financialsDensitySeg) {
    els.financialsDensitySeg.hidden = !financialsSheetHasDensity(st.sheet);
    els.financialsDensitySeg.querySelectorAll("[data-density]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-density") === st.density);
    });
  }
  if (els.financialsToggles) {
    els.financialsToggles.hidden = financialsIsChart(st.sheet);
  }
}

function financialsEmptyRow(colspan, text) {
  return `<tr class="is-empty"><td colspan="${colspan}">${escapeHtml(text)}</td></tr>`;
}

function financialsLineEmpty(line, periods) {
  const keys = line?.keys || [];
  if (!keys.length) return false;
  return periods.every((period) => {
    const value = financialsPick(period.row, ...keys);
    if (value == null) return true;
    return Boolean(line.sparse) && financialsNum(value) === 0;
  });
}

function financialsIsGroupRow(line) {
  return Boolean(line?.group) && !(line.keys || []).length;
}

function financialsLineCore(label) {
  return String(label || "")
    .replace(/^[一二三四五六七八]、\s*/, "")
    .replace(/^其中[:：]\s*/, "")
    .replace(/^[加减][:：]\s*/, "");
}

function financialsTotalKind(line) {
  if (!line || line.group) return "";
  if (line.role === "result") return "grand";
  if (line.role === "lead" || line.role === "stage") return "sub";
  const label = String(line.label || "");
  const core = financialsLineCore(label);
  if (/总计$|负债合计$|股东权益合计$|所有者权益合计$/.test(label)) return "grand";
  if (/现金及现金等价物净增加额$|期末现金及现金等价物余额$/.test(label)) return "grand";
  if (/^(营业利润|利润总额|净利润|综合收益总额)$/.test(core)) return "grand";
  if (!line.strong || financialsIndentDepth(line)) return "";
  if (/合计$|小计$|现金流量净额$/.test(label)) return "sub";
  if (line.strong) return "sub";
  return "";
}

function financialsLineRedundant(line, lines, periods) {
  const label = String(line?.label || "");
  if (line?.combined) {
    const splits = /应付/.test(label) ? ["应付票据", "应付账款"] : ["应收票据", "应收账款"];
    const splitLines = (lines || []).filter((item) => splits.includes(item.label));
    if (!splitLines.length) return false;
    return periods.some((period) =>
      splitLines.some((item) => financialsNum(financialsPick(period.row, ...(item.keys || []))) != null),
    );
  }
  if (label !== "营业收入" && label !== "其中：营业收入") return false;
  const parent = (lines || []).find((item) => item.label === "营业总收入" || item.label === "一、营业总收入");
  if (!parent) return false;
  return periods.every((period) => {
    const curr = financialsNum(financialsPick(period.row, ...(line.keys || [])));
    const base = financialsNum(financialsPick(period.row, ...(parent.keys || [])));
    return curr == null || base == null || curr === base;
  });
}

function financialsVisibleLines(lines, periods, collapsed, { keepEmpty = false } = {}) {
  const list = Array.isArray(lines) ? lines : [];
  const out = [];
  let hiding = false;
  let hideDepth = 0;
  for (let i = 0; i < list.length; i += 1) {
    const line = list[i];
    const depth = financialsIndentDepth(line);
    const isGroup = financialsIsGroupRow(line);
    if (hiding && !(isGroup && depth <= hideDepth)) continue;
    hiding = false;
    if (isGroup) {
      if (financialsIsSkipGroup(line) || financialsLineNoise(line)) continue;
      const section = Boolean(line.section);
      let hasChild = false;
      for (let j = i + 1; j < list.length; j += 1) {
        const next = list[j];
        const nextDepth = financialsIndentDepth(next);
        if (financialsIsGroupRow(next) && nextDepth <= depth) break;
        if (!section && !nextDepth && !financialsIsGroupRow(next)) break;
        if (financialsIsSkipGroup(next) || financialsIsCaptionGroup(next) || financialsIsGroupRow(next)) continue;
        if (financialsLineNoise(next) || (!keepEmpty && financialsLineRedundant(next, list, periods))) continue;
        if (keepEmpty || !financialsLineEmpty(next, periods)) {
          hasChild = true;
          break;
        }
      }
      if (!hasChild) continue;
      out.push(line);
      if (collapsed?.[line.label]) {
        hiding = true;
        hideDepth = depth;
      }
      continue;
    }
    if (financialsLineNoise(line)) continue;
    if (!keepEmpty && financialsLineRedundant(line, list, periods)) continue;
    if (line.role === "stage") {
      let hasChild = false;
      for (let j = i + 1; j < list.length; j += 1) {
        const next = list[j];
        if (!financialsIndentDepth(next)) break;
        if (financialsLineNoise(next)) continue;
        if (!keepEmpty && financialsLineEmpty(next, periods)) continue;
        hasChild = true;
        break;
      }
      if (keepEmpty || hasChild) {
        out.push(line);
      }
      continue;
    }
    if (keepEmpty || !financialsLineEmpty(line, periods)) out.push(line);
  }
  return out;
}

function financialsAmtCell({ value, kind, yoy, mix, latest, read }) {
  const latestClass = latest ? " financials-latest" : "";
  const n = financialsNum(value);
  if (n == null) {
    return `<td class="num${latestClass}">—</td>`;
  }
  const main = financialsFmtLevel(n, kind, financialsState.unit);
  let sub = "";
  if (read === "yoy") {
    sub = `<span class="financials-amt-sub"${yoy ? ` data-tone="${yoy.tone}"` : ""}">${yoy ? escapeHtml(yoy.text) : ""}</span>`;
  } else if (read === "mix" && kind === "money") {
    sub = `<span class="financials-amt-sub">${mix == null ? "" : escapeHtml(`${mix.toFixed(1)}%`)}</span>`;
  }
  return `<td class="num financials-amt${latestClass}">
    <span class="financials-amt-wrap">${sub}<span class="financials-amt-main">${escapeHtml(main)}</span></span>
  </td>`;
}

function paintFinancialsStatement(sheet, rows) {
  const spec = FINANCIALS_SHEETS[sheet] || FINANCIALS_SHEETS.income;
  const periods = rows.map((row) => ({
    label: financialsPeriodLabel(row),
    day: financialsDate(row) || "—",
    row,
  }));
  const collapsed = financialsEnsureCollapsed(sheet);
  const keepEmpty = financialsSheetHasDensity(sheet) && financialsState.density === "full";
  const lines = financialsVisibleLines(financialsSheetLines(sheet), periods, collapsed, {
    keepEmpty,
  });
  const index = financialsPeriodIndex(financialsCadenceItems(financialsSheetRows(sheet)));
  const read = financialsState.read;
  const mixKeys = spec.mixKeys || [];
  if (els.financialsHead) {
    els.financialsHead.innerHTML = `<tr>
      <th scope="col">科目</th>
      ${periods
        .map(
          (period, col) => `<th scope="col" class="num${col === 0 ? " financials-latest" : ""}" title="${escapeHtml(period.day)}">${escapeHtml(period.label)}</th>`,
        )
        .join("")}
    </tr>`;
  }
  els.financialsBodyRows.innerHTML = lines
    .map((line) => {
      const isGroup = financialsIsGroupRow(line);
      if (isGroup) {
        if (financialsIsCaptionGroup(line)) {
          const depth = financialsIndentDepth(line);
          const capClass = ["financials-line-caption"];
          if (depth >= 1) capClass.push("financials-line-indent");
          if (depth >= 2) capClass.push("is-note");
          return `<tr class="financials-caption-row">
            <td colspan="${periods.length + 1}" class="${capClass.join(" ")}">${escapeHtml(line.label)}</td>
          </tr>`;
        }
        const closed = Boolean(collapsed[line.label]);
        return `<tr class="financials-group-row" data-group="${escapeHtml(line.label)}" aria-expanded="${closed ? "false" : "true"}">
          <td colspan="${periods.length + 1}" class="financials-line-group"><span class="financials-group-toggle" aria-hidden="true">${closed ? "▸" : "▾"}</span>${escapeHtml(line.label)}</td>
        </tr>`;
      }
      const totalKind = financialsTotalKind(line);
      const depth = financialsIndentDepth(line);
      const classes = ["financials-line"];
      if (depth >= 1 && !totalKind) classes.push("financials-line-indent");
      if (depth >= 2 && !totalKind) classes.push("is-note");
      if (totalKind) classes.push("financials-line-strong");
      const kind = line.kind || "money";
      const keys = line.keys || [];
      const cells = periods
        .map((period, col) => {
          if (!keys.length) {
            return `<td class="num${col === 0 ? " financials-latest" : ""}"></td>`;
          }
          const curr = financialsPick(period.row, ...keys);
          const priorRow = financialsPriorRow(period.row, index);
          const prev = priorRow ? financialsNum(financialsPick(priorRow, ...keys)) : null;
          const yoy = financialsYoyPack(financialsNum(curr), prev, kind);
          const base = financialsNum(financialsPick(period.row, ...mixKeys));
          const n = financialsNum(curr);
          const mix = n == null || base == null || base === 0 ? null : (n / Math.abs(base)) * 100;
          return financialsAmtCell({
            value: curr,
            kind,
            yoy,
            mix,
            latest: col === 0,
            read,
          });
        })
        .join("");
      const rowKind = totalKind === "grand" ? " financials-grand-row" : totalKind === "sub" ? " financials-subtotal-row" : "";
      return `<tr class="is-row${rowKind}">
        <td class="${classes.join(" ")}" title="${escapeHtml(line.label)}">${escapeHtml(line.label)}</td>
        ${cells}
      </tr>`;
    })
    .join("");
}

const FINANCIALS_TREND_CHARTS = [
  {
    legendId: "financialsTrendLegend",
    canvasId: "financialsTrendChart",
    wrapId: "financialsTrendCanvasWrap",
    series: [{ id: "revenue", label: "营业收入", color: "#2ad4b8" }],
  },
  {
    legendId: "financialsTrendLegend2",
    canvasId: "financialsTrendChart2",
    wrapId: "financialsTrendCanvasWrap2",
    series: [{ id: "parent_profit", label: "归母净利润", color: "#f0b429" }],
  },
  {
    legendId: "financialsTrendLegend3",
    canvasId: "financialsTrendChart3",
    wrapId: "financialsTrendCanvasWrap3",
    series: [{ id: "operate_cash", label: "经营现金流", color: "#5b9dff" }],
  },
  {
    legendId: "financialsTrendLegend4",
    canvasId: "financialsTrendChart4",
    wrapId: "financialsTrendCanvasWrap4",
    series: [{ id: "invest_cash", label: "投资现金流", color: "#b57bff" }],
  },
];

/* 四张走势图共享同一窗口：count 为可见年数，start 为起始下标（相对全部年份）。 */
const financialsTrendView = { count: 12, start: 0 };
/* 四张图等大：每轮重画前按最宽卡片算一个共享高度，四张都用它 */
let _trendSharedH = 240;

const financialsTrendState = { loading: false, loaded: false, items: [], meta: null, error: "" };

async function loadFinancialsTrend() {
  const wrap = els.financialsTrendWrap || document.getElementById("financialsTrendWrap");
  if (financialsTrendState.loaded || financialsTrendState.loading) {
    if (wrap && financialsIsChart()) {
      wrap.hidden = false;
      paintFinancialsTrend();
    }
    return;
  }
  financialsTrendState.loading = true;
  setFinancialsTrendMeta("正在加载上市以来财务数据…");
  try {
    const json = await api(`/api/stocks/financial-trend?code=${encodeURIComponent(code)}`);
    const data = json.data || {};
    financialsTrendState.items = Array.isArray(data.items) ? data.items : [];
    financialsTrendState.meta = data;
    financialsTrendState.error = "";
    financialsTrendState.loaded = true;
    financialsTrendView.count = Math.min(10, financialsTrendState.items.length || 10);
    financialsTrendView.start = Math.max(0, financialsTrendState.items.length - financialsTrendView.count);
  } catch (errApi) {
    financialsTrendState.error = String((errApi && errApi.message) || errApi || "加载失败");
    financialsTrendState.items = [];
  } finally {
    financialsTrendState.loading = false;
  }
  if (financialsIsChart()) {
    if (wrap) wrap.hidden = false;
    paintFinancialsTrend();
  }
}

function setFinancialsTrendMeta(text) {
  if (els.financialsTrendMeta) els.financialsTrendMeta.textContent = text;
  else { const m = document.getElementById("financialsTrendMeta"); if (m) m.textContent = text; }
}

function financialsTrendClampView(total) {
  const view = financialsTrendView;
  view.count = Math.max(4, Math.min(Math.max(1, total), Math.round(view.count) || 10));
  view.start = Math.max(0, Math.min(Math.max(0, total - view.count), Math.round(view.start) || 0));
  return view;
}

const TREND_Q = ["Q1", "Q2", "Q3", "Q4"];
const TREND_Q_ALPHA = [0.38, 0.58, 0.78, 1];

function drawGroupedBars(canvasId, wrapId, legendId, years, flatValues, flatCum, color, label) {
  const canvas = document.getElementById(canvasId);
  const wrapEl = document.getElementById(wrapId);
  const legendEl = document.getElementById(legendId);
  if (!canvas || !wrapEl) return;
  const numOrNull = (raw) => (typeof raw === "number" && Number.isFinite(raw) ? raw : null);
  const values = (flatValues || []).map(numOrNull);
  const cums = (flatCum || []).map(numOrNull);
  if (legendEl) {
    legendEl.innerHTML = `<span class="financials-trend-item"><i style="background:${color};opacity:.18;border:1px dashed ${color};height:8px;width:8px;"></i>年</span>` + TREND_Q
      .map((q, qi) => `<span class="financials-trend-item"><i style="background:${color};opacity:${TREND_Q_ALPHA[qi]}"></i>${q}</span>`)
      .join("");
  }
  const dpr = window.devicePixelRatio || 1;
  const cssW = Math.max(280, wrapEl.clientWidth || 600);
  const cssH = _trendSharedH || 240;
  canvas.style.width = "100%";
  canvas.style.height = `${cssH}px`;
  canvas.width = Math.floor(cssW * dpr);
  canvas.height = Math.floor(cssH * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const colors = typeof chartColors === "function" ? chartColors() : { grid: "rgba(42,212,184,.08)", muted: "#8494a8" };
  ctx.clearRect(0, 0, cssW, cssH);
  const pad = { l: 46, r: 8, t: 10, b: 24 };
  const W = cssW - pad.l - pad.r;
  const H = cssH - pad.t - pad.b;
  const totalYears = (years || []).length;
  const view = financialsTrendClampView(totalYears);
  const visYears = (years || []).slice(view.start, view.start + view.count);
  // 年包裹季：每年 4 根季度柱外面包一根年柱。
  // 年值 = 该年最后一个有数的年内累计（Q4 在则为全年，无则退到 Q3/Q2/Q1）；都没有才按季度求和兜底。
  // 最新一年缺季度也照样画年柱。
  const visAnnuals = visYears.map((_, yi) => {
    const base = (view.start + yi) * 4;
    for (let q = 3; q >= 0; q -= 1) {
      const v = cums[base + q];
      if (v != null) return v;
    }
    let s = 0;
    let any = false;
    for (let q = 0; q < 4; q += 1) {
      const v = values[base + q];
      if (v != null) { s += v; any = true; }
    }
    return any ? s : null;
  });
  const visValues = [];
  const visCums = [];
  visYears.forEach((_, yi) => {
    for (let q = 0; q < 4; q += 1) {
      const gi = (view.start + yi) * 4 + q;
      visValues.push(values[gi] ?? null);
      visCums.push(cums[gi] ?? null);
    }
  });
  const allVals = [...visValues, ...visAnnuals].filter((v) => v != null);
  let lo = Math.min(...allVals);
  let hi = Math.max(...allVals);
  if (lo === hi) { lo -= Math.abs(lo) * 0.1 || 1; hi += Math.abs(hi) * 0.1 || 1; }
  const span = (hi - lo) || 1;
  lo -= span * 0.08; hi += span * 0.1;
  if (lo > 0) lo = 0;
  if (hi < 0) hi = 0;
  const band = W / Math.max(1, visValues.length);
  const barW = Math.min(Math.max(band * 0.6, 3), 26);
  const yAt = (v) => pad.t + ((hi - v) / (hi - lo)) * H;
  const yZero = yAt(0);
  ctx.strokeStyle = colors.grid; ctx.lineWidth = 1;
  ctx.fillStyle = colors.muted; ctx.font = "11px sans-serif"; ctx.textAlign = "right"; ctx.textBaseline = "middle";
  for (let g = 0; g <= 4; g += 1) {
    const v = hi - ((hi - lo) * g) / 4;
    const y = pad.t + (H * g) / 4;
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l + W, y); ctx.stroke();
    ctx.fillText(fmtVol(v), pad.l - 6, y);
  }
  canvas._trendGeom = { padL: pad.l, band, startSlot: view.start * 4, cssW: W };
  canvas._trendData = { years: visYears, startYear: view.start, values: visValues, cums: visCums, color, label };
  ctx.textAlign = "center"; ctx.textBaseline = "top";
  const step = Math.max(1, Math.ceil(visYears.length / 12));
  visYears.forEach((yr, yi) => {
    if (yi % step === 0 || yi === visYears.length - 1) {
      ctx.fillText(String(yr), pad.l + band * (yi * 4 + 2), pad.t + H + 6);
    }
  });
  ctx.save(); ctx.strokeStyle = "rgba(132,148,168,.5)"; ctx.setLineDash([4, 4]);
  ctx.beginPath(); ctx.moveTo(pad.l, yZero); ctx.lineTo(pad.l + W, yZero); ctx.stroke(); ctx.restore();
  const hoverSlot = typeof canvas._trendHover === "number" ? canvas._trendHover : -1;
  ctx.fillStyle = color;
  const roundBar = (x, y, w, h) => {
    const r = Math.min(3, w / 2, Math.max(1, h / 2));
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
    ctx.fill();
  };
  // 先画年柱（底）：每年的背景大柱，把 4 根季度柱包在里面。
  // 宽度跟着缩放走：永远是当年带宽的 0.88，不封顶，季度柱左右各留一点边距，缩再大也包得住。
  const yearBandW = band * 4;
  const yearBarW = yearBandW * 0.88;
  visAnnuals.forEach((av, yi) => {
    // 纵向也要包住：盒子从 min(年, 四季最小, 0) 到 max(年, 四季最大, 0)，正负值都不会冒出来
    const qs = [values[(view.start + yi) * 4], values[(view.start + yi) * 4 + 1], values[(view.start + yi) * 4 + 2], values[(view.start + yi) * 4 + 3]].filter((v) => v != null);
    if (av == null && !qs.length) return;
    const topV = Math.max(0, av ?? -Infinity, ...qs);
    const botV = Math.min(0, av ?? Infinity, ...qs);
    const gx = pad.l + yearBandW * yi + (yearBandW - yearBarW) / 2;
    const yTop = yAt(topV);
    const yBot = yAt(botV);
    const top = Math.min(yTop, yBot);
    const h = Math.max(2, Math.abs(yBot - yTop));
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = color;
    roundBar(gx, top, yearBarW, h);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") ctx.roundRect(gx, top, yearBarW, h, 5);
    else ctx.rect(gx, top, yearBarW, h);
    ctx.stroke();
    ctx.restore();
  });
  visValues.forEach((v, i) => {
    if (v == null) return;
    const slot = view.start * 4 + i;
    const gx = pad.l + band * (i + 0.5) - barW / 2;
    const y = yAt(v);
    const top = Math.min(y, yZero);
    const h = Math.max(1, Math.abs(y - yZero));
    ctx.save();
    ctx.globalAlpha = TREND_Q_ALPHA[i % 4];
    ctx.fillStyle = color;
    roundBar(gx, top, barW, h);
    ctx.restore();
    if (slot === hoverSlot) {
      ctx.save();
      ctx.strokeStyle = "rgba(255,255,255,.9)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(gx - 0.5, top - 0.5, barW + 1, h + 1);
      ctx.restore();
    }
  });
}

function financialsTrendTipEl(wrapEl) {
  let tip = wrapEl.querySelector(":scope > .financials-trend-tip");
  if (!tip) {
    tip = document.createElement("div");
    tip.className = "financials-trend-tip";
    tip.hidden = true;
    wrapEl.appendChild(tip);
  }
  return tip;
}

function financialsTrendShowTip(canvas, slotIdx, cssX, cssY) {
  const wrapEl = canvas.parentElement;
  if (!wrapEl) return;
  const tip = financialsTrendTipEl(wrapEl);
  const data = canvas._trendData;
  if (!data) { tip.hidden = true; return; }
  const rel = slotIdx - data.startYear * 4;
  const yi = Math.floor(rel / 4);
  const qi = rel - yi * 4;
  if (yi < 0 || yi >= data.years.length || qi < 0 || qi > 3) { tip.hidden = true; return; }
  const v = data.values[rel];
  const cum = data.cums[rel];
  if (v == null) { tip.hidden = true; return; }
  const cumTxt = cum == null ? "—" : fmtVol(cum);
  tip.innerHTML = `<div class="financials-trend-tip-year">${escapeHtml(String(data.years[yi]))} ${TREND_Q[qi]}</div>`
    + `<div class="financials-trend-tip-row"><i style="background:${data.color}"></i><span>单季${escapeHtml(data.label)}</span><b>${escapeHtml(fmtVol(v))}</b></div>`
    + `<div class="financials-trend-tip-row"><i style="background:${data.color};opacity:.45"></i><span>年内累计</span><b>${escapeHtml(cumTxt)}</b></div>`;
  tip.hidden = false;
  const wrapW = wrapEl.clientWidth || 600;
  const flip = cssX > wrapW - 210;
  tip.style.left = `${flip ? Math.max(0, cssX - 198) : cssX + 12}px`;
  const wrapH = wrapEl.clientHeight || 260;
  tip.style.top = `${Math.max(0, Math.min(cssY - 10, wrapH - tip.offsetHeight - 8))}px`;
}

function financialsTrendHideTip(canvas) {
  const wrapEl = canvas.parentElement;
  if (!wrapEl) return;
  const tip = wrapEl.querySelector(":scope > .financials-trend-tip");
  if (tip) tip.hidden = true;
}

function bindFinancialsTrendCanvas(canvasId) {
  const canvas = document.getElementById(canvasId);
  if (!canvas || canvas.dataset.trendBound === "1") return;
  canvas.dataset.trendBound = "1";
  const posOf = (event) => {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const idxAt = (x) => {
    const g = canvas._trendGeom;
    if (!g || !g.band) return -1;
    return g.startSlot + Math.floor((x - g.padL) / g.band);
  };
  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    const total = (canvas._trendFullN || financialsTrendState.items.length) | 0;
    if (total < 1) return;
    const view = financialsTrendView;
    const { x } = posOf(event);
    const g = canvas._trendGeom;
    const frac = g && g.cssW ? Math.max(0, Math.min(1, (x - g.padL) / g.cssW)) : 1;
    const anchor = view.start + frac * view.count;
    const factor = event.deltaY > 0 ? 1.2 : 0.84;
    view.count = Math.max(4, Math.min(total, Math.round(view.count * factor)));
    financialsTrendClampView(total);
    view.start = Math.max(0, Math.min(total - view.count, Math.round(anchor - frac * view.count)));
    paintFinancialsTrend();
  }, { passive: false });
  let dragX = null;
  let dragStart = 0;
  canvas.addEventListener("pointerdown", (event) => {
    dragX = event.clientX;
    dragStart = financialsTrendView.start;
    try { canvas.setPointerCapture(event.pointerId); } catch { /* ignore */ }
  });
  canvas.addEventListener("pointermove", (event) => {
    const g = canvas._trendGeom;
    if (dragX != null && g && g.band) {
      const total = (canvas._trendFullN || financialsTrendState.items.length) | 0;
      financialsTrendView.start = dragStart - Math.round((event.clientX - dragX) / g.band);
      financialsTrendClampView(total);
      paintFinancialsTrend();
      return;
    }
    const { x, y } = posOf(event);
    const idx = idxAt(x);
    FINANCIALS_TREND_CHARTS.forEach((o) => {
      if (o.canvasId === canvasId) return;
      const other = document.getElementById(o.canvasId);
      if (other && other._trendHover !== -1) {
        other._trendHover = -1;
        financialsTrendHideTip(other);
      }
    });
    canvas._trendHover = idx;
    paintFinancialsTrend();
    financialsTrendShowTip(canvas, idx, x, y);
  });
  const endDrag = () => { dragX = null; };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("pointerleave", () => {
    dragX = null;
    canvas._trendHover = -1;
    financialsTrendHideTip(canvas);
    paintFinancialsTrend();
  });
}

function paintFinancialsTrend() {
  const st = financialsTrendState;
  const wrap = els.financialsTrendWrap || document.getElementById("financialsTrendWrap");
  if (!wrap) return;
  if (st.loading) {
    setFinancialsTrendMeta("正在加载上市以来财务数据…");
    return;
  }
  if (st.error || !st.items.length) {
    setFinancialsTrendMeta(st.error ? `走势加载失败：${st.error}` : "暂无上市以来财务数据");
    FINANCIALS_TREND_CHARTS.forEach((c) => {
      const cv = document.getElementById(c.canvasId);
      const lg = document.getElementById(c.legendId);
      if (lg) lg.innerHTML = "";
      if (cv) { const cx = cv.getContext("2d"); if (cx) cx.clearRect(0, 0, cv.width || 0, cv.height || 0); }
    });
    return;
  }
  const years = st.items.map((r) => String(r.year || ""));
  financialsTrendClampView(years.length);
  // 等大占满：取四个卡片里最宽的，算一个共享高度（宽*0.62，最小 240），四张图都用它
  try {
    const ws = FINANCIALS_TREND_CHARTS.map((c) => {
      const w = document.getElementById(c.wrapId);
      return (w && w.clientWidth) || 0;
    });
    const maxW = Math.max(280, ...ws);
    _trendSharedH = Math.max(240, Math.round(maxW * 0.62));
  } catch { _trendSharedH = 240; }
  // 高度改为占满剩余空间：容器两行等分，画布用卡片实际剩余高度，四张取最大保证等高
  try {
    const hs = FINANCIALS_TREND_CHARTS.map((c) => {
      const w = document.getElementById(c.wrapId);
      return (w && w.clientHeight) || 0;
    });
    const maxH = Math.max(...hs, 0);
    if (maxH > 200) _trendSharedH = Math.round(maxH);
  } catch { /* ignore */ }
  const numOrNull = (raw) => (typeof raw === "number" && Number.isFinite(raw) ? raw : null);
  FINANCIALS_TREND_CHARTS.forEach((c) => {
    bindFinancialsTrendCanvas(c.canvasId);
    const cv = document.getElementById(c.canvasId);
    if (cv) cv._trendFullN = years.length;
    const field = c.series[0];
    const flat = [];
    const flatCum = [];
    st.items.forEach((it) => {
      const qs = Array.isArray(it.quarters) ? it.quarters : [];
      for (let q = 0; q < 4; q += 1) {
        const entry = qs[q] || {};
        flat.push(entry.has_data ? numOrNull(entry[field.id]) : null);
        flatCum.push(entry.has_data ? numOrNull(entry[`${field.id}_cum`]) : null);
      }
    });
    drawGroupedBars(c.canvasId, c.wrapId, c.legendId, years, flat, flatCum, field.color, field.label);
  });
  const meta = st.meta || {};
  const scopeTxt = meta.start_year && meta.end_year
    ? `${meta.start_year}–${meta.end_year}共${meta.count || st.items.length}年`
    : `${st.items.length}年`;
  setFinancialsTrendMeta(`单位：元（单季度值，年内累计见悬浮）· ${scopeTxt} · 数据源：东方财富 · 滚轮缩放 / 拖拽左右滚动 / 悬浮查看数值`);
}

function paintFinancials() {
  const st = financialsState;
  const sheet = financialsNormalizeSheet(st.sheet);
  st.sheet = sheet;
  const isChart = sheet === "chart";
  if (isChart) {
    if (els.financialsMeta) {
      els.financialsMeta.textContent = st.loading ? "加载中…" : "图表 · 上市以来分季度 · 东方财富";
    }
    if (els.financialsBody) els.financialsBody.style.display = "none";
    const trendWrapChart = els.financialsTrendWrap || document.getElementById("financialsTrendWrap");
    if (trendWrapChart) trendWrapChart.hidden = false;
    void loadFinancialsTrend();
    return;
  }
  const spec = FINANCIALS_SHEETS[sheet] || FINANCIALS_SHEETS.income;
  const rows = financialsVisibleItems();
  const colspan = Math.max(1, rows.length + 1);
  const cadenceLabel = st.cadence === "annual" ? "年报" : "季报";
  const readLabel = st.read === "mix" ? "占比" : st.read === "yoy" ? "同比" : "金额";
  if (els.financialsMeta) {
    const bits = [];
    if (rows.length) bits.push(`${rows.length}期`);
    bits.push(cadenceLabel);
    bits.push(financialsUnitLabel());
    bits.push(readLabel);
    if (financialsSheetHasDensity(sheet)) {
      bits.push(st.density === "full" ? "完整" : "精读");
    }
    els.financialsMeta.textContent = st.loading
      ? "加载中…"
      : st.error
        ? st.error
        : bits.join(" · ");
  }
  if (!els.financialsBodyRows) return;
  if (st.loading || st.error || !rows.length) {
    if (els.financialsBody) els.financialsBody.style.display = "";
    const trendWrap0 = els.financialsTrendWrap || document.getElementById("financialsTrendWrap");
    if (trendWrap0) trendWrap0.hidden = true;
    if (els.financialsHead) els.financialsHead.innerHTML = "";
    const text = st.loading ? "正在加载…" : st.error || `暂无${spec.title}数据`;
    els.financialsBodyRows.innerHTML = financialsEmptyRow(colspan, text);
    return;
  }
  const trendWrap = els.financialsTrendWrap || document.getElementById("financialsTrendWrap");
  if (els.financialsBody) els.financialsBody.style.display = "";
  if (trendWrap) trendWrap.hidden = true;
  paintFinancialsStatement(sheet, rows);
}

async function loadFinancials({ refresh = false } = {}) {
  if (!code || financialsState.loading) return;
  financialsState.loading = true;
  financialsState.error = "";
  paintFinancials();
  if (els.refreshFinancialsBtn) els.refreshFinancialsBtn.disabled = true;
  try {
    const qs = new URLSearchParams({ code, scope: "all", limit: "24" });
    if (refresh) qs.set("refresh", "1");
    const json = await api(`/api/stocks/financial-report?${qs.toString()}`);
    const data = json.data || {};
    const statements = data.statements || {};
    financialsState.items = Array.isArray(data.merged)
      ? data.merged
      : Array.isArray(data.items)
        ? data.items
        : [];
    financialsState.income = Array.isArray(statements.income) ? statements.income : [];
    financialsState.balance = Array.isArray(statements.balance) ? statements.balance : [];
    financialsState.cashflow = Array.isArray(statements.cashflow) ? statements.cashflow : [];
    const sheets = data.sheets || {};
    financialsState.lines = {
      income: Array.isArray(sheets.income?.lines) ? sheets.income.lines : [],
      balance: Array.isArray(sheets.balance?.lines) ? sheets.balance.lines : [],
      cashflow: Array.isArray(sheets.cashflow?.lines) ? sheets.cashflow.lines : [],
    };
    financialsState.collapsed = {};
    financialsState.count = Number(data.count) || financialsState.items.length;
    financialsState.updatedAt = data.updated_at || new Date().toLocaleString("zh-CN", { hour12: false });
    if (els.financialsBody) els.financialsBody.scrollTop = 0;
  } catch (err) {
    financialsState.items = [];
    financialsState.income = [];
    financialsState.balance = [];
    financialsState.cashflow = [];
    financialsState.lines = { income: [], balance: [], cashflow: [] };
    financialsState.collapsed = {};
    financialsState.count = 0;
    financialsState.error = err.message || String(err);
  } finally {
    financialsState.loading = false;
    if (els.refreshFinancialsBtn) els.refreshFinancialsBtn.disabled = false;
    paintFinancials();
  }
}

function financialsBindSeg(el, attr, apply) {
  if (!el || el.dataset.bound === "1") return;
  el.dataset.bound = "1";
  el.addEventListener("click", (event) => {
    const btn = event.target.closest(`[${attr}]`);
    if (!btn || !el.contains(btn)) return;
    if (!apply(btn.getAttribute(attr))) return;
    syncFinancialsToolbar();
    paintFinancials();
    if (els.financialsBody) els.financialsBody.scrollTop = 0;
  });
}

function setupFinancialsBox() {
  syncFinancialsToolbar();
  financialsBindSeg(els.financialsSheetSeg, "data-sheet", (value) => {
    const next = financialsNormalizeSheet(value);
    if (next === financialsState.sheet) return false;
    financialsState.sheet = next;
    return true;
  });
  financialsBindSeg(els.financialsFilterSeg, "data-cadence", (value) => {
    const next = financialsNormalizeCadence(value);
    if (next === financialsState.cadence) return false;
    financialsState.cadence = next;
    return true;
  });
  financialsBindSeg(els.financialsRangeSeg, "data-range", (value) => {
    const next = financialsNormalizeRange(value);
    if (next === financialsState.range) return false;
    financialsState.range = next;
    return true;
  });
  financialsBindSeg(els.financialsReadSeg, "data-read", (value) => {
    const next = financialsNormalizeRead(value);
    if (next === financialsState.read) return false;
    financialsState.read = next;
    return true;
  });
  financialsBindSeg(els.financialsUnitSeg, "data-unit", (value) => {
    const next = financialsNormalizeUnit(value);
    if (next === financialsState.unit) return false;
    financialsState.unit = next;
    return true;
  });
  financialsBindSeg(els.financialsDensitySeg, "data-density", (value) => {
    const next = financialsNormalizeDensity(value);
    if (next === financialsState.density) return false;
    financialsState.density = next;
    return true;
  });
  if (els.financialsBodyRows && els.financialsBodyRows.dataset.groupBound !== "1") {
    els.financialsBodyRows.dataset.groupBound = "1";
    els.financialsBodyRows.addEventListener("click", (event) => {
      const row = event.target.closest("[data-group]");
      if (!row || !els.financialsBodyRows.contains(row)) return;
      const label = row.getAttribute("data-group");
      if (!label) return;
      const pack = financialsEnsureCollapsed(financialsState.sheet);
      pack[label] = !pack[label];
      paintFinancials();
    });
  }
  if (!window.__financialsTrendResizeBound) {
    window.__financialsTrendResizeBound = true;
    let _t = 0;
    window.addEventListener("resize", () => {
      window.clearTimeout(_t);
      _t = window.setTimeout(() => {
        if (financialsState.items?.length && financialsIsChart() && !document.getElementById("panel-news")?.hidden) {
          try { paintFinancialsTrend(); } catch { /* ignore */ }
        }
      }, 150);
    });
  }
}

function lhbRowKey(row) {
  return `${row.code || code}:${row.date || ""}`;
}

function companyListSortedItems() {
  const rows = companyListState.items.slice();
  const sort = companyListState.sort;
  if (sort === "date") {
    rows.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
    return rows;
  }
  const field = sort === "change" ? "change_pct" : sort === "turnover" ? "turnover" : "net_amt";
  rows.sort((a, b) => {
    const va = Number(a[field]);
    const vb = Number(b[field]);
    const aOk = Number.isFinite(va);
    const bOk = Number.isFinite(vb);
    if (!aOk && !bOk) return 0;
    if (!aOk) return 1;
    if (!bOk) return -1;
    return vb - va;
  });
  return rows;
}

function companyListSelectedRow(rows = companyListSortedItems()) {
  return rows.find((row) => lhbRowKey(row) === companyListState.selected) || null;
}

function paintCompanyListSeats(title, seats) {
  const rows = Array.isArray(seats) ? seats : [];
  if (!rows.length) {
    return `<div class="lhb-seats"><h4>${escapeHtml(title)}</h4><p class="muted">无席位数据</p></div>`;
  }
  const body = rows
    .map((seat) => {
      return `<tr>
        <td class="num">${seat.rank ?? ""}</td>
        <td><span class="lhb-dept-type" data-type="${escapeHtml(seat.dept_type)}">${escapeHtml(seat.dept_type)}</span>${escapeHtml(seat.dept)}</td>
        <td class="num" data-tone="${lhbTone(seat.buy)}">${lhbFmtYi(seat.buy)}</td>
        <td class="num" data-tone="${lhbTone(seat.sell)}">${lhbFmtYi(seat.sell)}</td>
        <td class="num" data-tone="${lhbTone(seat.net)}">${lhbFmtYi(seat.net)}</td>
        <td class="num">${seat.buy_ratio == null ? "—" : `${Number(seat.buy_ratio).toFixed(2)}%`}</td>
      </tr>`;
    })
    .join("");
  return `
    <div class="lhb-seats">
      <h4>${escapeHtml(title)}</h4>
      <table class="market-table lhb-seat-table">
        <thead>
          <tr>
            <th class="num">#</th>
            <th>席位</th>
            <th class="num">买入</th>
            <th class="num">卖出</th>
            <th class="num">净额</th>
            <th class="num">买入占比</th>
          </tr>
        </thead>
        <tbody>${body}</tbody>
      </table>
    </div>`;
}

function paintCompanyListDetail(row) {
  const head = els.companyListDetailHead;
  const body = els.companyListDetailBody;
  if (!head || !body) return;
  if (!row) {
    head.innerHTML = `<h2>买卖席位</h2><p class="muted">点左侧一行查看买入 / 卖出营业部</p>`;
    body.innerHTML = `<div class="lhb-detail-empty muted">${
      companyListState.loading
        ? "正在加载…"
        : companyListState.error
          ? escapeHtml(companyListState.error)
          : "暂无选中记录"
    }</div>`;
    return;
  }
  const sw = [row.l1_name, row.l2_name, row.l3_name].filter(Boolean).join(" / ");
  head.innerHTML = `
    <div class="lhb-detail-identity">
      <h2>${escapeHtml(row.date || "买卖席位")}</h2>
      <p class="muted">${escapeHtml(row.name || companyListState.name || code)}${
        sw ? ` · ${escapeHtml(sw)}` : ""
      }</p>
    </div>`;
  const metrics = `
    <div class="lhb-metrics">
      <span>收盘 <b>${row.close == null ? "—" : Number(row.close).toFixed(2)}</b></span>
      <span data-tone="${lhbTone(row.change_pct)}">涨跌 <b>${lhbFmtPct(row.change_pct)}</b></span>
      <span>换手 <b>${row.turnover == null ? "—" : `${Number(row.turnover).toFixed(2)}%`}</b></span>
      <span data-tone="${lhbTone(row.net_amt)}">净买 <b>${lhbFmtYi(row.net_amt)}</b></span>
      <span>买入 <b>${lhbFmtYi(row.buy_amt)}</b></span>
      <span>卖出 <b>${lhbFmtYi(row.sell_amt)}</b></span>
    </div>`;
  const listings = (row.listings || [])
    .map((listing) => {
      return `
        <article class="lhb-listing">
          <div class="lhb-reason-head">
            <strong>${escapeHtml(listing.reason || "上榜")}</strong>
            <span class="muted">${escapeHtml(listing.explain || "")}</span>
            <span class="muted">成交占比 ${
              listing.deal_ratio == null ? "—" : `${Number(listing.deal_ratio).toFixed(2)}%`
            }</span>
          </div>
          <div class="lhb-seat-grid">
            ${paintCompanyListSeats("买入前五", listing.buyers || [])}
            ${paintCompanyListSeats("卖出前五", listing.sellers || [])}
          </div>
        </article>`;
    })
    .join("");
  body.innerHTML = `${metrics}${listings || '<p class="muted">暂无席位</p>'}`;
}

function paintCompanyList() {
  const st = companyListState;
  const rows = companyListSortedItems();
  if (els.companyListTitle) {
    els.companyListTitle.textContent = "历史上榜";
  }
  if (els.companyListMeta) {
    els.companyListMeta.textContent = st.loading
      ? "正在加载历史上榜…"
      : st.error
        ? st.error
        : st.count
          ? `${st.name || code} · ${st.count} 次`
          : "暂无上榜记录";
  }
  if (els.companyListSortSeg) {
    els.companyListSortSeg.querySelectorAll("button[data-sort]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.sort === st.sort);
    });
  }
  if (!els.companyListBody) return;
  if (st.loading) {
    els.companyListBody.innerHTML = `<tr class="is-empty"><td colspan="3">正在加载…</td></tr>`;
    paintCompanyListDetail(null);
    return;
  }
  if (st.error) {
    els.companyListBody.innerHTML = `<tr class="is-empty"><td colspan="3">${escapeHtml(st.error)}</td></tr>`;
    paintCompanyListDetail(null);
    return;
  }
  if (!rows.length) {
    els.companyListBody.innerHTML = `<tr class="is-empty"><td colspan="3">该公司暂无龙虎榜记录</td></tr>`;
    paintCompanyListDetail(null);
    return;
  }
  if (!rows.some((row) => lhbRowKey(row) === st.selected)) {
    st.selected = lhbRowKey(rows[0]);
  }
  els.companyListBody.innerHTML = rows
    .map((row) => {
      const key = lhbRowKey(row);
      const reasons = (row.reasons || []).filter(Boolean).join(" / ");
      return `<tr class="is-row${st.selected === key ? " is-active" : ""}" data-key="${escapeHtml(key)}">
        <td>
          <span class="lhb-date">${escapeHtml(row.date || "")}</span>
          ${reasons ? `<span class="lhb-reason-line" title="${escapeHtml(reasons)}">${escapeHtml(reasons)}</span>` : ""}
        </td>
        <td class="num" data-tone="${lhbTone(row.change_pct)}">${lhbFmtPct(row.change_pct)}</td>
        <td class="num" data-tone="${lhbTone(row.net_amt)}">${lhbFmtYi(row.net_amt)}</td>
      </tr>`;
    })
    .join("");
  paintCompanyListDetail(companyListSelectedRow(rows));
}

async function loadCompanyList({ refresh = false } = {}) {
  if (!code || companyListState.loading) return;
  companyListState.loading = true;
  companyListState.error = "";
  paintCompanyList();
  if (els.refreshListBtn) els.refreshListBtn.disabled = true;
  try {
    const qs = new URLSearchParams({ code });
    if (refresh) qs.set("refresh", "1");
    const json = await api(`/api/list/stock?${qs.toString()}`);
    const data = json.data || {};
    companyListState.items = Array.isArray(data.items) ? data.items : [];
    companyListState.count = Number(data.count) || companyListState.items.length;
    companyListState.name = data.name || nameHint || "";
    companyListState.updatedAt = data.updated_at || "";
    companyListState.selected = "";
  } catch (err) {
    companyListState.items = [];
    companyListState.count = 0;
    companyListState.error = err.message || String(err);
  } finally {
    companyListState.loading = false;
    if (els.refreshListBtn) els.refreshListBtn.disabled = false;
    paintCompanyList();
  }
}

function setupCompanyListBox() {
  if (els.companyListSortSeg && els.companyListSortSeg.dataset.bound !== "1") {
    els.companyListSortSeg.dataset.bound = "1";
    els.companyListSortSeg.addEventListener("click", (event) => {
      const btn = event.target.closest("button[data-sort]");
      if (!btn || !els.companyListSortSeg.contains(btn)) return;
      companyListState.sort = btn.dataset.sort || "date";
      paintCompanyList();
    });
  }
  if (els.companyListBody && els.companyListBody.dataset.bound !== "1") {
    els.companyListBody.dataset.bound = "1";
    els.companyListBody.addEventListener("click", (event) => {
      const tr = event.target.closest("tr.is-row");
      if (!tr || !els.companyListBody.contains(tr)) return;
      companyListState.selected = tr.dataset.key || "";
      paintCompanyList();
    });
  }
}

function syncEmPostSelection() {
  const pid = String(emotionState.detail.postId || "").trim();
  els.emotionPostsList?.querySelectorAll(".emotion-post-item[data-post-id]").forEach((el) => {
    el.classList.toggle("is-active", Boolean(pid) && el.getAttribute("data-post-id") === pid);
  });
}

function paintEmotionDetail() {
  if (isXqEmotion()) return paintXqEmotionDetail();
  if (isThsEmotion()) return paintThsEmotionDetail();
  if (!isEmEmotion()) return;
  const st = emotionState.detail;
  const pack = st.pack || {};
  if (!els.emotionDetail) return;
  const empty = !st.postId && !st.loading;
  els.emotionDetail.classList.toggle("is-empty", empty);
  if (empty) {
    if (els.emotionDetailTitle) els.emotionDetailTitle.textContent = "帖子详情";
    if (els.emotionDetailMeta) els.emotionDetailMeta.textContent = "点击股吧帖子查看正文和评论";
    if (els.emotionDetailLink) els.emotionDetailLink.hidden = true;
    if (els.emotionDetailContent) {
      els.emotionDetailContent.innerHTML = `<p class="muted">从中间点开一条帖子，这里会显示全文和评论。</p>`;
    }
    if (els.emotionDetailReplies) els.emotionDetailReplies.hidden = true;
    if (els.emotionDetailRepliesList) els.emotionDetailRepliesList.innerHTML = "";
    syncEmPostSelection();
    return;
  }
  if (els.emotionDetailTitle) {
    els.emotionDetailTitle.textContent = pack.title || "帖子详情";
  }
  if (els.emotionDetailMeta) {
    const bits = [
      pack.published_at || "",
      pack.author || pack.media_name || "",
      pack.comment_count ? `评 ${pack.comment_count}` : "",
      pack.like_count ? `赞 ${pack.like_count}` : "",
      pack.ip || "",
    ].filter(Boolean);
    els.emotionDetailMeta.textContent = bits.join(" · ");
  }
  if (els.emotionDetailLink) {
    const url = String(pack.url || "").trim();
    if (url) {
      els.emotionDetailLink.href = url;
      els.emotionDetailLink.hidden = false;
    } else {
      els.emotionDetailLink.hidden = true;
    }
  }
  if (els.emotionDetailContent) {
    if (st.loading) {
      els.emotionDetailContent.innerHTML = `<p class="muted">正在加载正文…</p>`;
    } else if (st.error) {
      els.emotionDetailContent.innerHTML = `<p class="news-error">${escapeHtml(st.error)}</p>`;
    } else {
      const text = String(pack.content || pack.summary || "").trim();
      els.emotionDetailContent.innerHTML = text
        ? `<div class="emotion-detail-text">${escapeHtml(text).replaceAll("\n", "<br>")}</div>`
        : `<p class="muted">暂无正文</p>`;
    }
  }
  const replies = Array.isArray(pack.replies) ? pack.replies : [];
  if (els.emotionDetailReplies) {
    els.emotionDetailReplies.hidden = !replies.length && !pack.replies_error;
  }
  if (els.emotionDetailRepliesTitle) {
    const total = Number(pack.reply_total || pack.reply_count || replies.length || 0);
    els.emotionDetailRepliesTitle.textContent = total ? `评论 (${replies.length}/${total})` : "评论";
  }
  if (els.emotionDetailRepliesList) {
    if (pack.replies_error) {
      els.emotionDetailRepliesList.innerHTML = `<p class="news-error">${escapeHtml(pack.replies_error)}</p>`;
    } else {
      els.emotionDetailRepliesList.innerHTML = renderEmotionReplyList(replies);
    }
  }
  syncEmPostSelection();
}

function setEmotionDetailOpen(open) {
  if (!els.emotionDetail) return;
  if (isThsEmotion() || isEmEmotion() || isXqEmotion()) {
    els.emotionDetail.classList.remove("hidden");
    els.emotionDetail.classList.toggle("is-empty", !open);
    els.emotionDetail.setAttribute("aria-hidden", "false");
    document.body.classList.remove("emotion-detail-open");
    if (isThsEmotion()) syncThsPostSelection();
    else if (isEmEmotion()) syncEmPostSelection();
    else syncXqPostSelection();
    return;
  }
  els.emotionDetail.classList.remove("is-empty");
  els.emotionDetail.classList.toggle("hidden", !open);
  els.emotionDetail.setAttribute("aria-hidden", open ? "false" : "true");
  document.body.classList.toggle("emotion-detail-open", open);
}

async function openEmotionDetail(postId) {
  if (isXqEmotion()) return openXqEmotionDetail(postId);
  if (isThsEmotion()) return openThsEmotionDetail(postId);
  const pid = String(postId || "").trim();
  if (!pid || !code) return;
  emotionState.detail.loading = true;
  emotionState.detail.postId = pid;
  emotionState.detail.pack = null;
  emotionState.detail.error = "";
  setEmotionDetailOpen(true);
  paintEmotionDetail();
  const qs = emotionApiQuery({
    channel: "article",
    post_id: pid,
    replies: "1",
    max_pages: "5",
  });
  try {
    const json = await api(`/api/stocks/emotion?${qs.toString()}`);
    const data = json.data || {};
    emotionState.detail.pack = data;
    emotionState.detail.error = data.error || "";
  } catch (err) {
    emotionState.detail.pack = null;
    emotionState.detail.error = err.message || String(err);
  } finally {
    emotionState.detail.loading = false;
    paintEmotionDetail();
  }
}

function closeEmotionDetail() {
  if (isXqEmotion()) return closeXqEmotionDetail();
  if (isThsEmotion()) return closeThsEmotionDetail();
  emotionState.detail.loading = false;
  emotionState.detail.postId = "";
  emotionState.detail.pack = null;
  emotionState.detail.error = "";
  setEmotionDetailOpen(false);
  paintEmotionDetail();
}

function emotionOpenEls() {
  return document.querySelector('.company-panel[data-panel="emotion"] .emotion-open');
}

function syncEmotionHubLayout() {
  const open = emotionOpenEls();
  if (!open) return;
  const allHubs = [...open.querySelectorAll(":scope > .cninfo-hub")];
  allHubs.forEach((hub) => {
    hub.style.gridColumn = "";
    hub.style.gridRow = "";
  });
  if (els.emotionDetail) {
    els.emotionDetail.style.gridColumn = "";
    els.emotionDetail.style.gridRow = "";
  }
  const hubs = allHubs.filter((hub) => window.getComputedStyle(hub).display !== "none");
  const n = hubs.length;
  if (!n) {
    open.style.gridTemplateRows = "";
    open.style.gridTemplateColumns = "";
    return;
  }
  if (isEmEmotion() && n === 2) {
    const stacked = window.matchMedia("(max-width: 1100px)").matches;
    const rank = hubs.find((hub) => hub.getAttribute("data-emotion") === "rank") || hubs[0];
    const posts = hubs.find((hub) => hub.getAttribute("data-emotion") === "posts") || hubs[1];
    if (stacked) {
      open.style.gridTemplateColumns = "minmax(0, 1fr)";
      open.style.gridTemplateRows = "minmax(220px, 0.42fr) minmax(280px, 1fr) minmax(280px, 1fr)";
      if (rank) {
        rank.style.gridColumn = "1";
        rank.style.gridRow = "1";
      }
      if (posts) {
        posts.style.gridColumn = "1";
        posts.style.gridRow = "2";
      }
      if (els.emotionDetail) {
        els.emotionDetail.style.gridColumn = "1";
        els.emotionDetail.style.gridRow = "3";
      }
    } else {
      open.style.gridTemplateColumns = "minmax(220px, 280px) minmax(0, 1.2fr) minmax(320px, 1fr)";
      open.style.gridTemplateRows = "minmax(0, 1fr)";
      if (rank) {
        rank.style.gridColumn = "1";
        rank.style.gridRow = "1";
      }
      if (posts) {
        posts.style.gridColumn = "2";
        posts.style.gridRow = "1";
      }
      if (els.emotionDetail) {
        els.emotionDetail.style.gridColumn = "3";
        els.emotionDetail.style.gridRow = "1";
      }
    }
    return;
  }
  if (isThsEmotion() && n === 2) {
    const stacked = window.matchMedia("(max-width: 1100px)").matches;
    const scores = hubs[0];
    const posts = hubs[1];
    if (stacked) {
      open.style.gridTemplateColumns = "minmax(0, 1fr)";
      open.style.gridTemplateRows = "auto minmax(240px, 1fr) minmax(280px, 1fr)";
      if (scores) {
        scores.style.gridColumn = "1";
        scores.style.gridRow = "1";
      }
      if (posts) {
        posts.style.gridColumn = "1";
        posts.style.gridRow = "2";
      }
      if (els.emotionDetail) {
        els.emotionDetail.style.gridColumn = "1";
        els.emotionDetail.style.gridRow = "3";
      }
    } else {
      open.style.gridTemplateColumns = "minmax(0, 1.05fr) minmax(360px, 1fr)";
      open.style.gridTemplateRows = "auto minmax(0, 1fr)";
      if (scores) {
        scores.style.gridColumn = "1 / -1";
        scores.style.gridRow = "1";
      }
      if (posts) {
        posts.style.gridColumn = "1";
        posts.style.gridRow = "2";
      }
      if (els.emotionDetail) {
        els.emotionDetail.style.gridColumn = "2";
        els.emotionDetail.style.gridRow = "2";
      }
    }
    return;
  }
  if (isXqEmotion() && n === 2) {
    const stacked = window.matchMedia("(max-width: 1100px)").matches;
    const scores = hubs.find((hub) => hub.getAttribute("data-emotion") === "scores") || hubs[0];
    const posts = hubs.find((hub) => hub.getAttribute("data-emotion") === "posts") || hubs[1];
    if (stacked) {
      open.style.gridTemplateColumns = "minmax(0, 1fr)";
      open.style.gridTemplateRows = "minmax(220px, 0.42fr) minmax(280px, 1fr) minmax(280px, 1fr)";
      if (scores) {
        scores.style.gridColumn = "1";
        scores.style.gridRow = "1";
      }
      if (posts) {
        posts.style.gridColumn = "1";
        posts.style.gridRow = "2";
      }
      if (els.emotionDetail) {
        els.emotionDetail.style.gridColumn = "1";
        els.emotionDetail.style.gridRow = "3";
      }
    } else {
      open.style.gridTemplateColumns = "minmax(240px, 300px) minmax(0, 1.15fr) minmax(340px, 1fr)";
      open.style.gridTemplateRows = "minmax(0, 1fr)";
      if (scores) {
        scores.style.gridColumn = "1";
        scores.style.gridRow = "1";
      }
      if (posts) {
        posts.style.gridColumn = "2";
        posts.style.gridRow = "1";
      }
      if (els.emotionDetail) {
        els.emotionDetail.style.gridColumn = "3";
        els.emotionDetail.style.gridRow = "1";
      }
    }
    return;
  }
  const cols = preferredNewsCols(n);
  const rows = Math.max(1, Math.ceil(n / cols));
  const units = 6;
  open.style.gridTemplateColumns = `repeat(${units}, minmax(0, 1fr))`;
  open.style.gridTemplateRows = `repeat(${rows}, minmax(0, 1fr))`;
  hubs.forEach((hub, i) => {
    const lastRowCount = n - cols * (rows - 1);
    const inLastRow = i >= cols * (rows - 1);
    const span = inLastRow && lastRowCount < cols ? units / lastRowCount : units / cols;
    hub.style.gridColumn = `span ${span}`;
  });
}

function setupEmotionBox() {
  if (!els.emotionPostsForm || els.emotionPostsForm.dataset.bound === "1") return;
  els.emotionPostsForm.dataset.bound = "1";

  els.emotionPostsForm.addEventListener("submit", (event) => {
    event.preventDefault();
    loadEmotionPosts();
  });

  els.emotionSearchForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    loadEmotionSearch();
  });

  const openDetailFromEvent = (event) => {
    const btn = event.target.closest("[data-post-id]");
    if (!btn) return;
    if (event.target.closest("a.emotion-post-link")) return;
    event.preventDefault();
    openEmotionDetail(btn.getAttribute("data-post-id") || "");
  };

  els.emotionPostsList?.addEventListener("click", openDetailFromEvent);
  els.emotionSearchList?.addEventListener("click", openDetailFromEvent);
  els.emotionPostsBody?.addEventListener(
    "scroll",
    () => {
      if (isThsEmotion()) maybeLoadThsEmotionMore();
      if (isXqEmotion()) maybeLoadXqEmotionMore();
    },
    { passive: true }
  );
  els.emotionPostsList?.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const item = event.target.closest(".emotion-post-item[data-post-id], .ths-emotion-post-item[data-post-id], .xq-emotion-post-item[data-post-id]");
    if (!item) return;
    event.preventDefault();
    openEmotionDetail(item.getAttribute("data-post-id") || "");
  });
  els.emotionSearchList?.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const item = event.target.closest(".emotion-post-item[data-post-id], .ths-emotion-post-item[data-post-id], .xq-emotion-post-item[data-post-id]");
    if (!item) return;
    event.preventDefault();
    openEmotionDetail(item.getAttribute("data-post-id") || "");
  });

  els.emotionDetailClose?.addEventListener("click", closeEmotionDetail);
  els.emotionSourceBar?.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-source]");
    if (!btn || !els.emotionSourceBar.contains(btn)) return;
    setEmotionSource(btn.getAttribute("data-source") || "eastmoney");
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !els.emotionDetail?.classList.contains("hidden")) {
      closeEmotionDetail();
    }
  });
}

function thsEmotionApiQuery(extra = {}) {
  return emotionApiQuery(extra);
}

function thsEmotionSortLabel(sort) {
  const map = { hot: "推荐", time: "最新发布", reply: "最新回复" };
  return map[sort] || sort || "";
}

function thsEmotionPagesParam(value, fallback = 3) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.min(20, Math.floor(n)) : fallback;
}

function renderThsEmotionScores(data) {
  if (!data) return `<p class="muted">暂无讨论热度数据</p>`;
  const item = Array.isArray(data.items) && data.items.length ? data.items[0] : data;
  const rank = item.rank ?? data.rank;
  const heat = item.heat ?? item.rank_amount ?? data.heat ?? data.rank_amount;
  const change = item.rank_change ?? data.rank_change;
  const fid = item.fid ?? data.fid;
  const present = (value) => value != null && value !== "" && value !== "-";
  const hasRank = present(rank);
  const hasHeat = present(heat);
  const hasChange = present(change);
  const hasFid = present(fid);
  if (!hasRank && !hasHeat && !hasChange && !hasFid) {
    return `<p class="muted">${escapeHtml(data.title || data.error || "暂无讨论热度数据")}</p>`;
  }
  const rankNum = Number(rank);
  const heatNum = Number(heat);
  const barPct =
    Number.isFinite(rankNum) && Number.isFinite(heatNum) && heatNum > 0
      ? Math.max(2, Math.min(100, Math.round((1 - (Math.max(1, rankNum) - 1) / heatNum) * 100)))
      : 0;
  const changeText = hasChange ? (Number(change) > 0 ? `+${change}` : String(change)) : "";
  const sideMetrics = [
    hasHeat ? ["参与股票", `${heat} 只`] : null,
    hasFid ? ["板块 ID", fid] : null,
  ].filter(Boolean);
  return `
    <div class="ths-heat-board">
      ${
        hasRank || hasChange
          ? `<div class="ths-heat-hero">
              <span class="ths-heat-kicker">讨论排名</span>
              <div class="ths-heat-hero-row">
                <strong class="ths-heat-rank">${hasRank ? escapeHtml(`第 ${rank} 名`) : "—"}</strong>
                ${hasChange ? `<span class="ths-heat-change ${changeClass(change)}">${escapeHtml(changeText)}</span>` : ""}
              </div>
              ${barPct ? `<div class="ths-heat-bar" aria-hidden="true"><i style="width:${barPct}%"></i></div>` : ""}
            </div>`
          : ""
      }
      ${
        sideMetrics.length
          ? `<div class="ths-heat-metrics">
              ${sideMetrics
                .map(
                  ([label, value]) => `
                    <div class="emotion-score-metric">
                      <span class="emotion-score-label">${escapeHtml(label)}</span>
                      <strong class="emotion-score-value">${escapeHtml(displayValue(value))}</strong>
                    </div>`
                )
                .join("")}
            </div>`
          : ""
      }
      <p class="muted emotion-score-foot">${escapeHtml(item.title || data.title || "")}</p>
    </div>
  `;
}

function thsIdentityLabel(tag) {
  const key = String(tag || "").trim().toLowerCase();
  if (!key) return "";
  const map = { bluev: "蓝V", yellowv: "黄V", orangev: "橙V" };
  return map[key] || "认证";
}

function thsIdentityClass(tag) {
  const key = String(tag || "").trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
  return key ? `ths-id-tag ths-id-tag--${key}` : "ths-id-tag";
}

function paintThsVoteSlot(html) {
  if (!els.emotionThsVote) return;
  const content = String(html || "").trim();
  els.emotionThsVote.innerHTML = content;
  els.emotionThsVote.hidden = !content;
}

function renderThsVoteCard(vote) {
  if (!vote || !vote.title) return "";
  const total = Number(vote.total) || 0;
  const options = (Array.isArray(vote.options) ? vote.options : []).map((opt) => {
    const count = Number(opt.count) || 0;
    const pct = total > 0 ? Math.round((count / total) * 100) : 0;
    return `
      <div class="ths-vote-option">
        <span>${escapeHtml(opt.text || "")}</span>
        <div class="ths-vote-sub"><em>${count}票</em><b>${pct}%</b></div>
        <i style="width:${pct}%"></i>
      </div>`;
  }).join("");
  return `
    <article class="news-item ths-vote-card">
      <div class="ths-vote-head"><span class="ths-vote-badge">投票</span><h3>${escapeHtml(vote.title)}</h3><span class="ths-vote-total">${total}人参与</span></div>
      <div class="ths-vote-options">${options}</div>
    </article>`;
}

function renderThsEmotionPostList(items, emptyText) {
  if (!items.length) {
    return `<p class="muted">${escapeHtml(emptyText)}</p>`;
  }
  return items
    .map((item) => {
      const postId = String(item.post_id || item.article_id || "").trim();
      const title = escapeHtml(item.title || "无标题");
      const url = String(item.url || "").trim();
      const identity = thsIdentityLabel(item.identity_tag);
      const summary = escapeHtml(truncateText(item.summary || item.content || "", 180));
      const external = url
        ? `<a class="emotion-post-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" title="打开原文">↗</a>`
        : "";
      const metaBits = [
        item.published_at ? `<time>${escapeHtml(item.published_at)}</time>` : "",
        item.author || item.media_name
          ? `<span>${escapeHtml(item.author || item.media_name)}</span>`
          : "",
        identity ? `<span class="${thsIdentityClass(item.identity_tag)}">${escapeHtml(identity)}</span>` : "",
        item.comment_count ? `<span>评 ${escapeHtml(item.comment_count)}</span>` : "",
        item.like_count ? `<span>赞 ${escapeHtml(item.like_count)}</span>` : "",
        item.forward_count ? `<span>转 ${escapeHtml(item.forward_count)}</span>` : "",
        Array.isArray(item.replies) && item.replies.length
          ? `<span>预览 ${escapeHtml(item.replies.length)} 评</span>`
          : "",
      ].filter(Boolean);
      const selected = String(thsEmotionState.detail.postId || "").trim() === postId;
      return `
        <article class="news-item emotion-post-item ths-emotion-post-item${selected ? " is-active" : ""}" data-post-id="${escapeHtml(postId)}" role="button" tabindex="0">
          <div class="ths-post-head">
            <h3><button type="button" class="emotion-post-title" data-post-id="${escapeHtml(postId)}">${title}</button></h3>
            ${external}
          </div>
          ${summary ? `<p class="ths-post-summary">${summary}</p>` : ""}
          <div class="news-item-meta ths-post-meta">
            ${metaBits.join("")}
          </div>
        </article>
      `;
    })
    .join("");
}

function findThsEmotionPost(postId) {
  const pid = String(postId || "").trim();
  if (!pid) return null;
  return thsEmotionState.posts.items.find((row) => String(row.post_id || row.article_id || "").trim() === pid) || null;
}

function paintThsEmotionScores() {
  if (!isThsEmotion()) return;
  const st = thsEmotionState.scores;
  if (els.emotionScoresMeta) {
    const bits = ["讨论热度", st.data?.name || stockDisplayName || code, st.updatedAt || "-"].filter(Boolean);
    els.emotionScoresMeta.textContent = st.loading ? "正在加载讨论热度…" : bits.join(" · ");
  }
  if (els.emotionScoresHint) {
    els.emotionScoresHint.textContent = st.loading
      ? "正在从同花顺圈子拉取讨论热度…"
      : st.error || (st.data ? st.data.title || "" : "暂无讨论热度数据");
  }
  if (!els.emotionScoresContent) return;
  if (st.loading && !st.data) {
    els.emotionScoresContent.innerHTML = `<p class="muted">正在加载讨论热度…</p>`;
    return;
  }
  if (st.error && !st.data) {
    els.emotionScoresContent.innerHTML = `<p class="news-error">${escapeHtml(st.error)}</p>`;
    return;
  }
  els.emotionScoresContent.innerHTML = renderThsEmotionScores(st.data);
}

function paintThsEmotionPosts() {
  if (!isThsEmotion()) return;
  const st = thsEmotionState.posts;
  if (els.emotionPostsMeta) {
    const bits = [
      thsEmotionSortLabel(st.sort),
      emotionDaysLabel(st.days),
      `${st.count || st.items.length} 条`,
      st.hasMore ? "滚动加载" : st.items.length ? "已全部加载" : "",
      st.updatedAt || "-",
    ].filter(Boolean);
    els.emotionPostsMeta.textContent = st.loading && !st.items.length ? "正在查询讨论帖…" : bits.join(" · ");
  }
  if (els.emotionPostsHint) {
    if (st.loading && !st.items.length) {
      els.emotionPostsHint.textContent = "正在从同花顺圈子拉取讨论帖…";
    } else if (st.error && !st.items.length) {
      els.emotionPostsHint.textContent = st.error;
    } else if (!st.items.length) {
      els.emotionPostsHint.textContent = "暂无讨论帖，可换排序后再试";
    } else if (st.loadingMore) {
      els.emotionPostsHint.textContent = "正在加载更多讨论帖…";
    } else if (st.hasMore) {
      els.emotionPostsHint.textContent = "向下滚动自动加载更多；点击左侧查看详情和评论";
    } else {
      els.emotionPostsHint.textContent = `已加载 ${st.count || st.items.length} 条，点击左侧查看详情和评论`;
    }
  }
  if (!els.emotionPostsList) return;
  if (st.loading && !st.items.length) {
    els.emotionPostsList.innerHTML = `<p class="muted">正在查询讨论帖…</p>`;
    paintThsVoteSlot("");
    return;
  }
  if (st.error && !st.items.length) {
    els.emotionPostsList.innerHTML = `<p class="news-error">${escapeHtml(st.error)}</p>`;
    paintThsVoteSlot("");
    return;
  }
  const vote = st.sort === "hot" ? null : st.vote;
  paintThsVoteSlot(renderThsVoteCard(vote));
  const foot = st.loadingMore
    ? `<p class="muted ths-load-more">正在加载更多…</p>`
    : st.hasMore
      ? `<p class="muted ths-load-more">滚动加载更多</p>`
      : st.items.length
        ? `<p class="muted ths-load-more">已加载全部</p>`
        : "";
  els.emotionPostsList.innerHTML = `${renderThsEmotionPostList(st.items, "暂无匹配的讨论帖")}${foot}`;
  syncThsPostSelection();
}

function thsEmotionPostsQueryParams() {
  return {
    sort: (els.emotionPostsSortThs?.value || "hot").trim(),
    days: emotionDaysParam(els.emotionPostsDaysThs?.value),
    maxPages: thsEmotionState.posts.maxPages || 1,
    withReplies: true,
  };
}

function applyThsEmotionPack(pack = {}) {
  const posts = pack.posts && typeof pack.posts === "object" ? pack.posts : pack;
  const scores = pack.scores && typeof pack.scores === "object" ? pack.scores : {};
  const updatedAt = new Date().toLocaleString("zh-CN", { hour12: false });

  thsEmotionState.scores.data = scores;
  thsEmotionState.scores.error = scores.error || pack.error || "";
  thsEmotionState.scores.updatedAt = updatedAt;

  thsEmotionState.posts.items = Array.isArray(posts.items) ? posts.items : [];
  thsEmotionState.posts.count = Number(posts.count) || thsEmotionState.posts.items.length;
  thsEmotionState.posts.total = Number(posts.total) || thsEmotionState.posts.count;
  thsEmotionState.posts.error = posts.error || "";
  thsEmotionState.posts.vote = posts.vote && typeof posts.vote === "object" ? posts.vote : null;
  thsEmotionState.posts.updatedAt = updatedAt;
  thsEmotionState.posts.hasMore = thsEmotionState.posts.items.length > 0 && thsEmotionState.posts.maxPages < 20;
  if (posts.sort) thsEmotionState.posts.sort = posts.sort;
}

async function loadThsEmotionScores() {
  if (!code || thsEmotionState.scores.loading) return;
  thsEmotionState.scores.loading = true;
  thsEmotionState.scores.error = "";
  paintThsEmotionScores();
  const qs = thsEmotionApiQuery({ channel: "scores" });
  try {
    const json = await api(`/api/stocks/emotion?${qs.toString()}`);
    const data = json.data || {};
    thsEmotionState.scores.data = data;
    thsEmotionState.scores.error = data.error || "";
    thsEmotionState.scores.updatedAt = new Date().toLocaleString("zh-CN", { hour12: false });
    if (els.emotionScoresBody) els.emotionScoresBody.scrollTop = 0;
  } catch (err) {
    thsEmotionState.scores.data = null;
    thsEmotionState.scores.error = err.message || String(err);
  } finally {
    thsEmotionState.scores.loading = false;
    paintThsEmotionScores();
  }
}

async function loadThsEmotionPosts({ more = false } = {}) {
  if (!code) return;
  const st = thsEmotionState.posts;
  if (more) {
    if (st.loading || st.loadingMore || !st.hasMore) return;
  } else if (st.loading) {
    return;
  }
  if (!more) {
    st.maxPages = 1;
    st.hasMore = true;
  } else {
    st.maxPages = Math.min(20, (Number(st.maxPages) || 1) + 1);
  }
  const query = thsEmotionPostsQueryParams();
  query.maxPages = st.maxPages;
  if (more) st.loadingMore = true;
  else st.loading = true;
  st.error = "";
  st.sort = query.sort;
  st.days = query.days;
  st.withReplies = true;
  if (!more && els.emotionPostsQueryBtn) els.emotionPostsQueryBtn.disabled = true;
  paintThsEmotionPosts();
  const prevCount = more ? st.items.length : 0;
  const prevTop = els.emotionPostsBody?.scrollTop || 0;
  const qs = thsEmotionApiQuery({
    channel: "posts",
    sort: query.sort,
    days: String(query.days || 0),
    max_pages: String(query.maxPages),
    replies: "1",
    kind: "user",
  });
  try {
    const json = await api(`/api/stocks/emotion?${qs.toString()}`);
    const data = json.data || {};
    const items = Array.isArray(data.items) ? data.items : [];
    st.items = items;
    st.count = Number(data.count) || items.length;
    st.total = Number(data.total) || st.count;
    st.error = data.error || "";
    st.vote = data.vote && typeof data.vote === "object" ? data.vote : null;
    st.updatedAt = new Date().toLocaleString("zh-CN", { hour12: false });
    st.hasMore = items.length > prevCount && st.maxPages < 20;
    if (els.emotionPostsBody) els.emotionPostsBody.scrollTop = more ? prevTop : 0;
  } catch (err) {
    if (!more) {
      st.items = [];
      st.count = 0;
      st.total = 0;
      st.vote = null;
    }
    st.hasMore = false;
    st.error = err.message || String(err);
  } finally {
    st.loading = false;
    st.loadingMore = false;
    if (els.emotionPostsQueryBtn) els.emotionPostsQueryBtn.disabled = false;
    paintThsEmotionPosts();
    if (more && els.emotionPostsBody) els.emotionPostsBody.scrollTop = prevTop;
    window.requestAnimationFrame(() => maybeLoadThsEmotionMore());
  }
}

function maybeLoadThsEmotionMore() {
  if (!isThsEmotion()) return;
  const st = thsEmotionState.posts;
  const body = els.emotionPostsBody;
  if (!body || st.loading || st.loadingMore || !st.hasMore || !st.items.length) return;
  if (!body.clientHeight) return;
  const remain = body.scrollHeight - body.scrollTop - body.clientHeight;
  if (remain > 160) return;
  loadThsEmotionPosts({ more: true });
}

async function loadThsEmotionAll() {
  if (!code) return;
  thsEmotionState.posts.maxPages = 1;
  thsEmotionState.posts.hasMore = true;
  await Promise.all([loadThsEmotionScores(), loadThsEmotionPosts()]);
}

function syncThsPostSelection() {
  const pid = String(thsEmotionState.detail.postId || "").trim();
  els.emotionPostsList?.querySelectorAll(".ths-emotion-post-item[data-post-id]").forEach((el) => {
    el.classList.toggle("is-active", Boolean(pid) && el.getAttribute("data-post-id") === pid);
  });
}

function paintThsEmotionDetail() {
  if (!isThsEmotion()) return;
  const st = thsEmotionState.detail;
  const pack = st.pack || {};
  if (!els.emotionDetail) return;
  const empty = !st.postId && !st.loading;
  els.emotionDetail.classList.toggle("is-empty", empty);
  if (empty) {
    if (els.emotionDetailTitle) els.emotionDetailTitle.textContent = "帖子详情";
    if (els.emotionDetailMeta) els.emotionDetailMeta.textContent = "点击左侧讨论帖查看正文和评论";
    if (els.emotionDetailLink) els.emotionDetailLink.hidden = true;
    if (els.emotionDetailContent) {
      els.emotionDetailContent.innerHTML = `<p class="muted">从左侧点开一条讨论帖，这里会显示全文和评论。</p>`;
    }
    if (els.emotionDetailReplies) els.emotionDetailReplies.hidden = true;
    if (els.emotionDetailRepliesList) els.emotionDetailRepliesList.innerHTML = "";
    syncThsPostSelection();
    return;
  }
  if (els.emotionDetailTitle) {
    els.emotionDetailTitle.textContent = pack.title || (st.loading ? "正在加载详情…" : "讨论帖详情");
  }
  if (els.emotionDetailMeta) {
    const bits = [
      pack.published_at || "",
      pack.author || pack.media_name || "",
      thsIdentityLabel(pack.identity_tag),
      pack.comment_count ? `评 ${pack.comment_count}` : "",
      pack.like_count ? `赞 ${pack.like_count}` : "",
      pack.forward_count ? `转 ${pack.forward_count}` : "",
    ].filter(Boolean);
    els.emotionDetailMeta.textContent = bits.join(" · ");
  }
  if (els.emotionDetailLink) {
    const url = String(pack.url || "").trim();
    if (url) {
      els.emotionDetailLink.href = url;
      els.emotionDetailLink.hidden = false;
    } else {
      els.emotionDetailLink.hidden = true;
    }
  }
  if (els.emotionDetailContent) {
    if (st.loading && !pack.title) {
      els.emotionDetailContent.innerHTML = `<p class="muted">正在加载详情…</p>`;
    } else if (st.error && !pack.title) {
      els.emotionDetailContent.innerHTML = `<p class="news-error">${escapeHtml(st.error)}</p>`;
    } else {
      const text = String(pack.content || pack.summary || "").trim();
      els.emotionDetailContent.innerHTML = text
        ? `<div class="emotion-detail-text">${escapeHtml(text).replaceAll("\n", "<br>")}</div>`
        : `<p class="muted">暂无正文</p>`;
    }
  }
  const replies = Array.isArray(pack.replies) ? pack.replies : [];
  if (els.emotionDetailReplies) {
    els.emotionDetailReplies.hidden = !replies.length;
  }
  if (els.emotionDetailRepliesTitle) {
    els.emotionDetailRepliesTitle.textContent = replies.length ? `评论预览 (${replies.length})` : "评论预览";
  }
  if (els.emotionDetailRepliesList) {
    els.emotionDetailRepliesList.innerHTML = renderEmotionReplyList(replies);
  }
  if (els.emotionDetailContent) els.emotionDetailContent.scrollTop = 0;
  if (els.emotionDetailRepliesList) els.emotionDetailRepliesList.scrollTop = 0;
  syncThsPostSelection();
}

async function openThsEmotionDetail(postId) {
  const pid = String(postId || "").trim();
  if (!pid || !code) return;
  thsEmotionState.detail.loading = true;
  thsEmotionState.detail.postId = pid;
  thsEmotionState.detail.pack = null;
  thsEmotionState.detail.error = "";
  setEmotionDetailOpen(true);
  paintThsEmotionDetail();

  const cached = findThsEmotionPost(pid);
  if (cached) {
    thsEmotionState.detail.pack = cached;
    thsEmotionState.detail.loading = false;
    paintThsEmotionDetail();
    return;
  }
  thsEmotionState.detail.loading = false;
  thsEmotionState.detail.error = "未找到该讨论帖";
  paintThsEmotionDetail();
}

function closeThsEmotionDetail() {
  thsEmotionState.detail.loading = false;
  thsEmotionState.detail.postId = "";
  thsEmotionState.detail.pack = null;
  thsEmotionState.detail.error = "";
  setEmotionDetailOpen(false);
  paintThsEmotionDetail();
}

function xqEmotionSortLabel(sort) {
  const map = { time: "最新", alpha: "热门", reply: "评论" };
  return map[sort] || sort || "";
}

function xqEmotionKindLabel(kind) {
  const map = { user: "讨论", trans: "交易", all: "全部" };
  return map[kind] || kind || "";
}

function xqEmotionMarketLabel(market) {
  const map = { cn: "沪深", hk: "港股", us: "美股", global: "全球", follow: "关注" };
  return map[market] || market || "";
}

function xqEmotionPagesParam(value, fallback = 3) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.min(20, Math.floor(n)) : fallback;
}

function renderXqEmotionScores(data) {
  if (!data) return `<p class="muted">暂无社区快照</p>`;
  const item = Array.isArray(data.items) && data.items.length ? data.items[0] : data;
  const followers = item.follower_count != null ? item.follower_count : data.follower_count;
  const followerText = followers != null && followers !== "" ? displayValue(followers) : "";
  const hotUsers = Array.isArray(data.hot_users) ? data.hot_users : [];
  const pageUrl = String(item.url || data.page || "").trim();
  const stockName = escapeHtml(data.name || item.name || stockDisplayName || code || "");
  let html = `<div class="xq-snap">`;
  if (followerText) {
    html += `
      <div class="xq-snap-hero">
        <span class="xq-snap-kicker">关注人数</span>
        <strong class="xq-snap-count">${escapeHtml(followerText)}</strong>
        <p class="xq-snap-name">${stockName}</p>
        ${
          pageUrl
            ? `<a class="xq-snap-link" href="${escapeHtml(pageUrl)}" target="_blank" rel="noopener noreferrer">打开雪球</a>`
            : ""
        }
      </div>`;
  }
  if (hotUsers.length) {
    html += `<div class="xq-snap-users"><h4 class="xq-snap-subtitle">热门讨论用户</h4><ul class="xq-snap-user-list">`;
    html += hotUsers
      .map((user) => {
        const name = escapeHtml(user.author || user.media_name || user.title || "-");
        const url = String(user.url || "").trim();
        const fans = user.followers_count != null && user.followers_count !== ""
          ? `粉丝 ${displayValue(user.followers_count)}`
          : "";
        const intro = escapeHtml(truncateText(user.summary || user.content || "", 72));
        const verified = user.verified
          ? `<span class="xq-snap-verified" title="认证">V</span>`
          : "";
        const inner = `
          <span class="xq-snap-user-head">
            <span class="xq-snap-user-name">${name}${verified}</span>
            ${fans ? `<span class="xq-snap-user-fans">${escapeHtml(fans)}</span>` : ""}
          </span>
          ${intro ? `<p class="xq-snap-user-intro">${intro}</p>` : ""}`;
        return url
          ? `<li><a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${inner}</a></li>`
          : `<li>${inner}</li>`;
      })
      .join("");
    html += `</ul></div>`;
  }
  html += `</div>`;
  if (!followerText && !hotUsers.length) {
    return `<p class="muted">${escapeHtml(data.title || data.error || "暂无社区快照")}</p>`;
  }
  return html;
}

function renderXqEmotionRankList(data) {
  const items = Array.isArray(data?.items) ? data.items : [];
  if (!items.length) {
    const title = data?.title || data?.error || "暂无热股排名数据";
    return `<p class="muted">${escapeHtml(title)}</p>`;
  }
  return items
    .map((item) => {
      const title = escapeHtml(item.title || `排名 ${item.rank || "-"}`);
      const url = String(item.url || "").trim();
      const titleHtml = url
        ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${title}</a>`
        : `<span>${title}</span>`;
      const bits = [
        item.rank != null ? `第 ${item.rank} 名` : "",
        item.value != null ? `热度 ${item.value}` : "",
        item.rank_change != null ? `变动 ${Number(item.rank_change) > 0 ? "+" : ""}${item.rank_change}` : "",
        item.change_pct != null ? `${Number(item.change_pct) > 0 ? "+" : ""}${item.change_pct}%` : "",
      ].filter(Boolean);
      return `
        <article class="news-item">
          <div class="news-item-meta">
            ${bits.map((bit) => `<span>${escapeHtml(bit)}</span>`).join("")}
          </div>
          <h3>${titleHtml}</h3>
        </article>
      `;
    })
    .join("");
}

function renderXqEmotionPostList(items, emptyText) {
  if (!items.length) {
    return `<p class="muted">${escapeHtml(emptyText)}</p>`;
  }
  return items
    .map((item) => {
      const postId = String(item.post_id || item.article_id || "").trim();
      const title = escapeHtml(item.title || "无标题");
      const url = String(item.url || "").trim();
      const bits = [
        item.published_at || "",
        item.author || item.media_name || "",
        item.comment_count ? `评 ${item.comment_count}` : "",
        item.like_count ? `赞 ${item.like_count}` : "",
        item.retweet_count ? `转 ${item.retweet_count}` : "",
        Array.isArray(item.replies) && item.replies.length ? `预览 ${item.replies.length} 评` : "",
      ].filter(Boolean);
      const summary = escapeHtml(truncateText(item.summary || item.content || "", 180));
      const external = url
        ? `<a class="emotion-post-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" title="打开原文">↗</a>`
        : "";
      return `
        <article class="news-item emotion-post-item xq-emotion-post-item" data-post-id="${escapeHtml(postId)}" role="button" tabindex="0">
          <div class="news-item-meta">
            ${bits.map((bit) => `<span>${escapeHtml(bit)}</span>`).join("")}
            ${external}
          </div>
          <h3><button type="button" class="emotion-post-title" data-post-id="${escapeHtml(postId)}">${title}</button></h3>
          <p>${summary}</p>
        </article>
      `;
    })
    .join("");
}

function xqEmotionPostsQueryParams() {
  return {
    kind: (document.getElementById("emotionPostsKindXq")?.value || "user").trim(),
    sort: (document.getElementById("emotionPostsSortXq")?.value || "time").trim(),
    days: emotionDaysParam(document.getElementById("emotionPostsDaysXq")?.value),
    maxPages: xqEmotionState.posts.maxPages || 1,
    market: (document.getElementById("emotionPostsMarketXq")?.value || "cn").trim(),
    withReplies: Boolean(els.emotionPostsReplies?.checked),
  };
}

function xqEmotionSearchQueryParams() {
  const keyword = (els.emotionSearchKeyword?.value || "").trim();
  return {
    keyword: keyword || stockDisplayName || code,
    sort: (document.getElementById("emotionSearchSortXq")?.value || "time").trim(),
    days: emotionDaysParam(document.getElementById("emotionSearchDaysXq")?.value),
    maxPages: xqEmotionPagesParam(document.getElementById("emotionSearchPagesXq")?.value, 3),
  };
}

function applyXqEmotionPack(pack = {}) {
  const posts = pack.posts && typeof pack.posts === "object" ? pack.posts : pack;
  const scores = pack.scores && typeof pack.scores === "object" ? pack.scores : {};
  const rank = pack.rank && typeof pack.rank === "object" ? pack.rank : {};
  const updatedAt = new Date().toLocaleString("zh-CN", { hour12: false });

  xqEmotionState.scores.data = scores;
  xqEmotionState.scores.error = scores.error || pack.error || "";
  xqEmotionState.scores.updatedAt = updatedAt;

  xqEmotionState.rank.data = rank;
  xqEmotionState.rank.items = Array.isArray(rank.items) ? rank.items : rank.current ? [rank.current] : [];
  xqEmotionState.rank.count = Number(rank.count) || xqEmotionState.rank.items.length;
  xqEmotionState.rank.total = Number(rank.total) || xqEmotionState.rank.count;
  xqEmotionState.rank.error = rank.error || "";
  xqEmotionState.rank.market = rank.market || xqEmotionState.rank.market;
  xqEmotionState.rank.updatedAt = updatedAt;

  xqEmotionState.posts.items = Array.isArray(posts.items) ? posts.items : [];
  xqEmotionState.posts.count = Number(posts.count) || xqEmotionState.posts.items.length;
  xqEmotionState.posts.total = Number(posts.total) || xqEmotionState.posts.count;
  xqEmotionState.posts.error = posts.error || "";
  xqEmotionState.posts.updatedAt = updatedAt;
  xqEmotionState.posts.hasMore = xqEmotionState.posts.items.length > 0 && xqEmotionState.posts.maxPages < 20;
  if (posts.kind) xqEmotionState.posts.kind = posts.kind;
  if (posts.sort) xqEmotionState.posts.sort = posts.sort;
}

function paintXqEmotionScores() {
  if (!isXqEmotion()) return;
  const st = xqEmotionState.scores;
  if (els.emotionScoresMeta) {
    const bits = [st.data?.name || stockDisplayName || code, st.updatedAt || "-"].filter(Boolean);
    els.emotionScoresMeta.textContent = st.loading ? "正在加载…" : bits.join(" · ");
  }
  if (els.emotionScoresHint) {
    els.emotionScoresHint.textContent = st.loading ? "正在从雪球拉取社区快照…" : st.error || "";
  }
  if (!els.emotionScoresContent) return;
  if (st.loading && !st.data) {
    els.emotionScoresContent.innerHTML = `<p class="muted">正在加载社区快照…</p>`;
    return;
  }
  if (st.error && !st.data) {
    els.emotionScoresContent.innerHTML = `<p class="news-error">${escapeHtml(st.error)}</p>`;
    return;
  }
  els.emotionScoresContent.innerHTML = renderXqEmotionScores(st.data);
}

function paintXqEmotionRank() {
  if (!isXqEmotion()) return;
  const st = xqEmotionState.rank;
  const currentRank = st.data?.rank;
  const marketLabel = xqEmotionMarketLabel(st.data?.market_label || st.market);
  if (els.emotionRankMeta) {
    const bits = [
      "雪球热股",
      marketLabel,
      currentRank ? `当前第 ${currentRank} 名` : "",
      st.updatedAt || "-",
    ].filter(Boolean);
    els.emotionRankMeta.textContent = st.loading ? "正在加载热股排名…" : bits.join(" · ");
  }
  if (els.emotionRankHint) {
    els.emotionRankHint.textContent = st.loading
      ? "正在从雪球拉取热股排名…"
      : st.error || (st.data?.title || (st.items.length ? "个股热股榜名次" : "暂无热股排名数据"));
  }
  if (!els.emotionRankList) return;
  if (st.loading && !st.items.length) {
    els.emotionRankList.innerHTML = `<p class="muted">正在加载热股排名…</p>`;
    return;
  }
  if (st.error && !st.items.length) {
    els.emotionRankList.innerHTML = `<p class="news-error">${escapeHtml(st.error)}</p>`;
    return;
  }
  els.emotionRankList.innerHTML = renderXqEmotionRankList(st.data || { items: st.items, error: st.error });
}

function paintXqEmotionPosts() {
  if (!isXqEmotion()) return;
  const st = xqEmotionState.posts;
  if (els.emotionPostsMeta) {
    const bits = [
      xqEmotionKindLabel(st.kind),
      xqEmotionSortLabel(st.sort),
      emotionDaysLabel(st.days),
      `${st.count || st.items.length} 条`,
      st.hasMore ? "滚动加载" : st.items.length ? "已全部加载" : "",
      st.updatedAt || "-",
    ].filter(Boolean);
    els.emotionPostsMeta.textContent = st.loading && !st.items.length ? "正在查询讨论帖…" : bits.join(" · ");
  }
  if (els.emotionPostsHint) {
    if (st.loading && !st.items.length) {
      els.emotionPostsHint.textContent = "正在从雪球拉取讨论帖…";
    } else if (st.error && !st.items.length) {
      els.emotionPostsHint.textContent = st.error;
    } else if (!st.items.length) {
      els.emotionPostsHint.textContent = "暂无讨论帖，可换来源、排序或拉长区间";
    } else if (st.loadingMore) {
      els.emotionPostsHint.textContent = "正在加载更多讨论帖…";
    } else if (st.hasMore) {
      els.emotionPostsHint.textContent = "向下滚动自动加载更多；点击标题查看正文与评论";
    } else {
      els.emotionPostsHint.textContent = `已加载 ${st.count || st.items.length} 条，点击标题查看正文与评论`;
    }
  }
  if (!els.emotionPostsList) return;
  if (st.loading && !st.items.length) {
    els.emotionPostsList.innerHTML = `<p class="muted">正在查询讨论帖…</p>`;
    return;
  }
  if (st.error && !st.items.length) {
    els.emotionPostsList.innerHTML = `<p class="news-error">${escapeHtml(st.error)}</p>`;
    return;
  }
  const foot = st.loadingMore
    ? `<p class="muted xq-load-more">正在加载更多…</p>`
    : st.hasMore
      ? `<p class="muted xq-load-more">滚动加载更多</p>`
      : st.items.length
        ? `<p class="muted xq-load-more">已加载全部</p>`
        : "";
  els.emotionPostsList.innerHTML = `${renderXqEmotionPostList(st.items, "暂无匹配的雪球讨论帖")}${foot}`;
  syncXqPostSelection();
}

function paintXqEmotionSearch() {
  if (!isXqEmotion()) return;
  const st = xqEmotionState.search;
  if (els.emotionSearchMeta) {
    const bits = [
      st.keyword ? `「${st.keyword}」` : "搜帖",
      xqEmotionSortLabel(st.sort),
      emotionDaysLabel(st.days),
      `${st.maxPages} 页`,
      st.total && st.total !== st.count ? `${st.count}/${st.total}` : `${st.count || st.items.length}`,
      st.updatedAt || "-",
    ].filter(Boolean);
    els.emotionSearchMeta.textContent = st.loading ? "正在搜索帖子…" : bits.join(" · ");
  }
  if (els.emotionSearchHint) {
    if (st.loading) {
      els.emotionSearchHint.textContent = "正在搜索雪球帖子…";
    } else if (st.error) {
      els.emotionSearchHint.textContent = st.error;
    } else if (!st.keyword) {
      els.emotionSearchHint.textContent = "输入关键词搜索，留空时可用公司名";
    } else if (!st.items.length) {
      els.emotionSearchHint.textContent = "暂无匹配结果，可换关键词或拉长区间";
    } else {
      els.emotionSearchHint.textContent = `关键词「${st.keyword}」`;
    }
  }
  if (!els.emotionSearchList) return;
  if (st.loading && !st.items.length) {
    els.emotionSearchList.innerHTML = `<p class="muted">正在搜索帖子…</p>`;
    return;
  }
  if (st.error && !st.items.length) {
    els.emotionSearchList.innerHTML = `<p class="news-error">${escapeHtml(st.error)}</p>`;
    return;
  }
  if (!st.keyword && !st.items.length) {
    els.emotionSearchList.innerHTML = `<p class="muted">输入关键词搜索雪球帖</p>`;
    return;
  }
  els.emotionSearchList.innerHTML = renderXqEmotionPostList(st.items, "暂无匹配的雪球帖子");
}

async function loadXqEmotionScores() {
  if (!code || xqEmotionState.scores.loading) return;
  xqEmotionState.scores.loading = true;
  xqEmotionState.scores.error = "";
  paintXqEmotionScores();
  const qs = emotionApiQuery({ channel: "scores" });
  try {
    const json = await api(`/api/stocks/emotion?${qs.toString()}`);
    const data = json.data || {};
    xqEmotionState.scores.data = data;
    xqEmotionState.scores.error = data.error || "";
    xqEmotionState.scores.updatedAt = new Date().toLocaleString("zh-CN", { hour12: false });
    if (els.emotionScoresBody) els.emotionScoresBody.scrollTop = 0;
  } catch (err) {
    xqEmotionState.scores.data = null;
    xqEmotionState.scores.error = err.message || String(err);
  } finally {
    xqEmotionState.scores.loading = false;
    paintXqEmotionScores();
  }
}

async function loadXqEmotionRank() {
  if (!code || xqEmotionState.rank.loading) return;
  const query = xqEmotionPostsQueryParams();
  xqEmotionState.rank.loading = true;
  xqEmotionState.rank.error = "";
  xqEmotionState.rank.market = query.market;
  paintXqEmotionRank();
  const qs = emotionApiQuery({ channel: "rank", market: query.market });
  try {
    const json = await api(`/api/stocks/emotion?${qs.toString()}`);
    const data = json.data || {};
    xqEmotionState.rank.data = data;
    xqEmotionState.rank.items = Array.isArray(data.items) ? data.items : data.current ? [data.current] : [];
    xqEmotionState.rank.count = Number(data.count) || xqEmotionState.rank.items.length;
    xqEmotionState.rank.total = Number(data.total) || xqEmotionState.rank.count;
    xqEmotionState.rank.error = data.error || "";
    xqEmotionState.rank.updatedAt = new Date().toLocaleString("zh-CN", { hour12: false });
    if (els.emotionRankBody) els.emotionRankBody.scrollTop = 0;
  } catch (err) {
    xqEmotionState.rank.data = null;
    xqEmotionState.rank.items = [];
    xqEmotionState.rank.count = 0;
    xqEmotionState.rank.total = 0;
    xqEmotionState.rank.error = err.message || String(err);
  } finally {
    xqEmotionState.rank.loading = false;
    paintXqEmotionRank();
  }
}

async function loadXqEmotionPosts({ more = false } = {}) {
  if (!code) return;
  const st = xqEmotionState.posts;
  if (more) {
    if (st.loading || st.loadingMore || !st.hasMore) return;
  } else if (st.loading) {
    return;
  }
  if (!more) {
    st.maxPages = 1;
    st.hasMore = true;
  } else {
    st.maxPages = Math.min(20, (Number(st.maxPages) || 1) + 1);
  }
  const query = xqEmotionPostsQueryParams();
  query.maxPages = st.maxPages;
  if (more) st.loadingMore = true;
  else st.loading = true;
  st.error = "";
  st.kind = query.kind;
  st.sort = query.sort;
  st.days = query.days;
  st.market = query.market;
  st.withReplies = query.withReplies;
  if (!more && els.emotionPostsQueryBtn) els.emotionPostsQueryBtn.disabled = true;
  paintXqEmotionPosts();
  const prevCount = more ? st.items.length : 0;
  const prevTop = els.emotionPostsBody?.scrollTop || 0;
  const qs = emotionApiQuery({
    channel: "posts",
    kind: query.kind,
    sort: query.sort,
    max_pages: String(query.maxPages),
    replies: query.withReplies ? "1" : "0",
    days: String(query.days),
    market: query.market,
  });
  try {
    const json = await api(`/api/stocks/emotion?${qs.toString()}`);
    const data = json.data || {};
    const items = Array.isArray(data.items) ? data.items : [];
    st.items = items;
    st.count = Number(data.count) || items.length;
    st.total = Number(data.total) || st.count;
    st.error = data.error || "";
    st.updatedAt = new Date().toLocaleString("zh-CN", { hour12: false });
    st.hasMore = items.length > prevCount && st.maxPages < 20;
    if (els.emotionPostsBody) els.emotionPostsBody.scrollTop = more ? prevTop : 0;
  } catch (err) {
    if (!more) {
      st.items = [];
      st.count = 0;
      st.total = 0;
    }
    st.hasMore = false;
    st.error = err.message || String(err);
  } finally {
    st.loading = false;
    st.loadingMore = false;
    if (els.emotionPostsQueryBtn) els.emotionPostsQueryBtn.disabled = false;
    paintXqEmotionPosts();
    if (more && els.emotionPostsBody) els.emotionPostsBody.scrollTop = prevTop;
    window.requestAnimationFrame(() => maybeLoadXqEmotionMore());
  }
}

function maybeLoadXqEmotionMore() {
  if (!isXqEmotion()) return;
  const st = xqEmotionState.posts;
  const body = els.emotionPostsBody;
  if (!body || st.loading || st.loadingMore || !st.hasMore || !st.items.length) return;
  if (!body.clientHeight) return;
  const remain = body.scrollHeight - body.scrollTop - body.clientHeight;
  if (remain > 160) return;
  loadXqEmotionPosts({ more: true });
}

async function loadXqEmotionSearch() {
  if (!code || xqEmotionState.search.loading) return;
  const query = xqEmotionSearchQueryParams();
  if (!query.keyword) {
    xqEmotionState.search.error = "请输入搜索关键词";
    paintXqEmotionSearch();
    return;
  }
  xqEmotionState.search.loading = true;
  xqEmotionState.search.error = "";
  xqEmotionState.search.keyword = query.keyword;
  xqEmotionState.search.sort = query.sort;
  xqEmotionState.search.days = query.days;
  xqEmotionState.search.maxPages = query.maxPages;
  if (els.emotionSearchQueryBtn) els.emotionSearchQueryBtn.disabled = true;
  paintXqEmotionSearch();
  const qs = emotionApiQuery({
    channel: "search",
    q: query.keyword,
    sort: query.sort,
    max_pages: String(query.maxPages),
    days: String(query.days),
  });
  try {
    const json = await api(`/api/stocks/emotion?${qs.toString()}`);
    const data = json.data || {};
    xqEmotionState.search.items = Array.isArray(data.items) ? data.items : [];
    xqEmotionState.search.count = Number(data.count) || xqEmotionState.search.items.length;
    xqEmotionState.search.total = Number(data.total) || xqEmotionState.search.count;
    xqEmotionState.search.error = data.error || "";
    xqEmotionState.search.updatedAt = new Date().toLocaleString("zh-CN", { hour12: false });
    if (els.emotionSearchBody) els.emotionSearchBody.scrollTop = 0;
  } catch (err) {
    xqEmotionState.search.items = [];
    xqEmotionState.search.count = 0;
    xqEmotionState.search.total = 0;
    xqEmotionState.search.error = err.message || String(err);
  } finally {
    xqEmotionState.search.loading = false;
    if (els.emotionSearchQueryBtn) els.emotionSearchQueryBtn.disabled = false;
    paintXqEmotionSearch();
  }
}

async function loadXqEmotionAll() {
  if (!code) return;
  xqEmotionState.posts.maxPages = 1;
  xqEmotionState.posts.hasMore = true;
  const query = xqEmotionPostsQueryParams();
  xqEmotionState.scores.loading = true;
  xqEmotionState.rank.loading = true;
  xqEmotionState.posts.loading = true;
  xqEmotionState.scores.error = "";
  xqEmotionState.rank.error = "";
  xqEmotionState.posts.error = "";
  xqEmotionState.posts.kind = query.kind;
  xqEmotionState.posts.sort = query.sort;
  xqEmotionState.posts.days = query.days;
  xqEmotionState.posts.maxPages = query.maxPages;
  xqEmotionState.posts.market = query.market;
  xqEmotionState.posts.withReplies = query.withReplies;
  xqEmotionState.rank.market = query.market;
  paintXqEmotionScores();
  paintXqEmotionRank();
  paintXqEmotionPosts();
  const qs = emotionApiQuery({
    channel: "all",
    kind: query.kind,
    sort: query.sort,
    max_pages: String(query.maxPages),
    replies: query.withReplies ? "1" : "0",
    days: String(query.days),
    market: query.market,
  });
  try {
    const json = await api(`/api/stocks/emotion?${qs.toString()}`);
    applyXqEmotionPack(json.data || {});
    if (els.emotionScoresBody) els.emotionScoresBody.scrollTop = 0;
    if (els.emotionRankBody) els.emotionRankBody.scrollTop = 0;
    if (els.emotionPostsBody) els.emotionPostsBody.scrollTop = 0;
  } catch (err) {
    const message = err.message || String(err);
    xqEmotionState.scores.data = null;
    xqEmotionState.rank.data = null;
    xqEmotionState.posts.items = [];
    xqEmotionState.scores.error = message;
    xqEmotionState.rank.error = message;
    xqEmotionState.posts.error = message;
  } finally {
    xqEmotionState.scores.loading = false;
    xqEmotionState.rank.loading = false;
    xqEmotionState.posts.loading = false;
    paintXqEmotionScores();
    paintXqEmotionRank();
    paintXqEmotionPosts();
    window.requestAnimationFrame(() => maybeLoadXqEmotionMore());
  }
}

function syncXqPostSelection() {
  const pid = String(xqEmotionState.detail.postId || "").trim();
  els.emotionPostsList?.querySelectorAll(".xq-emotion-post-item[data-post-id]").forEach((el) => {
    el.classList.toggle("is-active", Boolean(pid) && el.getAttribute("data-post-id") === pid);
  });
}

function paintXqEmotionDetail() {
  if (!isXqEmotion()) return;
  const st = xqEmotionState.detail;
  const pack = st.pack || {};
  if (!els.emotionDetail) return;
  const empty = !st.postId && !st.loading;
  els.emotionDetail.classList.toggle("is-empty", empty);
  if (empty) {
    if (els.emotionDetailTitle) els.emotionDetailTitle.textContent = "帖子详情";
    if (els.emotionDetailMeta) els.emotionDetailMeta.textContent = "点击讨论帖查看正文和评论";
    if (els.emotionDetailLink) els.emotionDetailLink.hidden = true;
    if (els.emotionDetailContent) {
      els.emotionDetailContent.innerHTML = `<p class="muted">从中间点开一条讨论帖，这里会显示全文和评论。</p>`;
    }
    if (els.emotionDetailReplies) els.emotionDetailReplies.hidden = true;
    if (els.emotionDetailRepliesList) els.emotionDetailRepliesList.innerHTML = "";
    syncXqPostSelection();
    return;
  }
  if (els.emotionDetailTitle) {
    els.emotionDetailTitle.textContent = pack.title || "帖子详情";
  }
  if (els.emotionDetailMeta) {
    const bits = [
      pack.published_at || "",
      pack.author || pack.media_name || "",
      pack.comment_count ? `评 ${pack.comment_count}` : "",
      pack.like_count ? `赞 ${pack.like_count}` : "",
      pack.retweet_count ? `转 ${pack.retweet_count}` : "",
      pack.ip || "",
    ].filter(Boolean);
    els.emotionDetailMeta.textContent = bits.join(" · ");
  }
  if (els.emotionDetailLink) {
    const url = String(pack.url || "").trim();
    if (url) {
      els.emotionDetailLink.href = url;
      els.emotionDetailLink.hidden = false;
    } else {
      els.emotionDetailLink.hidden = true;
    }
  }
  if (els.emotionDetailContent) {
    if (st.loading) {
      els.emotionDetailContent.innerHTML = `<p class="muted">正在加载正文…</p>`;
    } else if (st.error) {
      els.emotionDetailContent.innerHTML = `<p class="news-error">${escapeHtml(st.error)}</p>`;
    } else {
      const text = String(pack.content || pack.summary || "").trim();
      els.emotionDetailContent.innerHTML = text
        ? `<div class="emotion-detail-text">${escapeHtml(text).replaceAll("\n", "<br>")}</div>`
        : `<p class="muted">暂无正文</p>`;
    }
  }
  const replies = Array.isArray(pack.replies) ? pack.replies : [];
  if (els.emotionDetailReplies) {
    els.emotionDetailReplies.hidden = !replies.length && !pack.replies_error;
  }
  if (els.emotionDetailRepliesTitle) {
    const total = Number(pack.reply_total || pack.reply_count || replies.length || 0);
    els.emotionDetailRepliesTitle.textContent = total ? `评论 (${replies.length}/${total})` : "评论";
  }
  if (els.emotionDetailRepliesList) {
    if (pack.replies_error) {
      els.emotionDetailRepliesList.innerHTML = `<p class="news-error">${escapeHtml(pack.replies_error)}</p>`;
    } else {
      els.emotionDetailRepliesList.innerHTML = renderEmotionReplyList(replies);
    }
  }
  syncXqPostSelection();
}

async function openXqEmotionDetail(postId) {
  const pid = String(postId || "").trim();
  if (!pid || !code) return;
  xqEmotionState.detail.loading = true;
  xqEmotionState.detail.postId = pid;
  xqEmotionState.detail.pack = null;
  xqEmotionState.detail.error = "";
  setEmotionDetailOpen(true);
  paintXqEmotionDetail();
  const qs = emotionApiQuery({
    channel: "article",
    post_id: pid,
    replies: "1",
    max_pages: "5",
  });
  try {
    const json = await api(`/api/stocks/emotion?${qs.toString()}`);
    const data = json.data || {};
    xqEmotionState.detail.pack = data;
    xqEmotionState.detail.error = data.error || "";
  } catch (err) {
    xqEmotionState.detail.pack = null;
    xqEmotionState.detail.error = err.message || String(err);
  } finally {
    xqEmotionState.detail.loading = false;
    paintXqEmotionDetail();
  }
}

function closeXqEmotionDetail() {
  xqEmotionState.detail.loading = false;
  xqEmotionState.detail.postId = "";
  xqEmotionState.detail.pack = null;
  xqEmotionState.detail.error = "";
  setEmotionDetailOpen(false);
}

function cninfoDaysMode() {
  return (els.cninfoDays?.value || String(CNINFO_DEFAULT_DAYS)).trim();
}

function isCninfoCustomRange() {
  return cninfoDaysMode() === "custom";
}

function isoDay(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function fillCustomDateInputs(startEl, endEl, days) {
  if (!startEl || !endEl) return;
  const today = new Date();
  if (!String(endEl.value || "").trim()) endEl.value = isoDay(today);
  if (!String(startEl.value || "").trim()) {
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    start.setDate(start.getDate() - Math.max(1, Number(days) || 365));
    startEl.value = isoDay(start);
  }
}

function syncCninfoDateFields() {
  const custom = isCninfoCustomRange();
  els.cninfoStartWrap?.classList.toggle("hidden", !custom);
  els.cninfoEndWrap?.classList.toggle("hidden", !custom);
  if (custom) fillCustomDateInputs(els.cninfoStart, els.cninfoEnd, CNINFO_DEFAULT_DAYS);
}

function syncCninfoCategoryEnabled() {
  const wrap = els.cninfoCategory?.closest(".cninfo-field");
  const locked = cninfoTab !== "fulltext";
  if (els.cninfoCategory) els.cninfoCategory.disabled = locked;
  wrap?.classList.toggle("is-disabled", locked);
}

function cninfoQueryParams() {
  const custom = isCninfoCustomRange();
  const daysRaw = Number(cninfoDaysMode());
  const days = custom ? CNINFO_DEFAULT_DAYS : daysRaw || CNINFO_DEFAULT_DAYS;
  const start = custom ? (els.cninfoStart?.value || "").trim() : "";
  const end = custom ? (els.cninfoEnd?.value || "").trim() : "";
  const category = cninfoTab === "fulltext" ? (els.cninfoCategory?.value || "").trim() : "";
  return {
    tab: cninfoTab || "fulltext",
    category,
    keyword: (els.cninfoKeyword?.value || "").trim(),
    days,
    start,
    end,
  };
}

function cninfoCategoryLabel(value) {
  const raw = String(value || "").trim();
  if (!raw) return "全部分类";
  const opt = els.cninfoCategory
    ? Array.from(els.cninfoCategory.options).find((item) => item.value === raw)
    : null;
  return opt?.textContent?.trim() || raw;
}

function cninfoRangeLabel(query, seDate) {
  if (query.start || query.end) {
    return seDate || `${query.start || "?"} ~ ${query.end || "今天"}`;
  }
  return daysLabel(query.days);
}

function paintCninfo() {
  if (!els.cninfoList) return;
  const st = cninfoState;
  const query = cninfoQueryParams();
  const tabLabel = CNINFO_TAB_LABELS[st.tab] || CNINFO_TAB_LABELS[query.tab] || "公告";
  const showCategory = (st.tab || query.tab) === "fulltext";
  const catLabel = showCategory ? cninfoCategoryLabel(st.category || query.category) : "";
  const range = cninfoRangeLabel(query, st.seDate);
  const totalBit =
    st.total && st.total !== st.count ? `${st.count}/${st.total}` : String(st.count || st.items.length);
  if (els.cninfoMeta) {
    const bits = [tabLabel, catLabel || null, range, `${totalBit} 条`, st.updatedAt || "-"].filter(Boolean);
    els.cninfoMeta.textContent = st.loading ? `正在查询${tabLabel}…` : bits.join(" · ");
  }
  if (els.cninfoHint) {
    if (st.loading) {
      els.cninfoHint.textContent = "正在从巨潮拉取公告…";
    } else if (st.error) {
      els.cninfoHint.textContent = st.error;
    } else if (!st.items.length) {
      els.cninfoHint.textContent = "暂无匹配公告，可换分类、关键词或拉长区间";
    } else if (st.total > st.count) {
      els.cninfoHint.textContent = `已显示 ${st.count} / 共 ${st.total} 条，可缩小分类或缩短区间`;
    } else {
      els.cninfoHint.textContent = query.keyword ? `标题含「${query.keyword}」` : "";
    }
  }
  if (st.loading && !st.items.length) {
    els.cninfoList.innerHTML = `<p class="muted">正在查询巨潮${escapeHtml(tabLabel)}…</p>`;
    return;
  }
  if (st.error && !st.items.length) {
    els.cninfoList.innerHTML = `<p class="news-error">${escapeHtml(st.error)}</p>`;
    return;
  }
  els.cninfoList.innerHTML = renderCninfoList(st.items);
}

async function loadCninfo() {
  if (!code || !els.cninfoList || cninfoState.loading) return;
  const query = cninfoQueryParams();
  if (isCninfoCustomRange() && !query.start && !query.end) {
    cninfoState.error = "自定义区间请填写开始或结束日期";
    paintCninfo();
    return;
  }

  cninfoState.loading = true;
  cninfoState.error = "";
  cninfoState.tab = query.tab;
  cninfoState.category = query.category;
  cninfoState.keyword = query.keyword;
  if (els.cninfoQueryBtn) els.cninfoQueryBtn.disabled = true;
  paintCninfo();

  const qs = new URLSearchParams({
    code,
    tab: query.tab,
    days: String(query.days),
  });
  if (query.category) qs.set("category", query.category);
  if (query.keyword) qs.set("keyword", query.keyword);
  if (query.start) qs.set("start", query.start);
  if (query.end) qs.set("end", query.end);

  try {
    const json = await api(`/api/stocks/cninfo?${qs.toString()}`);
    const data = json.data || {};
    cninfoState.items = Array.isArray(data.items) ? data.items : [];
    cninfoState.count = Number(data.count) || cninfoState.items.length;
    cninfoState.total = Number(data.total) || cninfoState.count;
    cninfoState.seDate = data.se_date || "";
    cninfoState.category = query.category;
    cninfoState.keyword = data.keyword || query.keyword;
    cninfoState.tab = data.tab || query.tab;
    cninfoState.error = data.error || "";
    cninfoState.updatedAt = new Date().toLocaleString("zh-CN", { hour12: false });
    if (els.cninfoBody) els.cninfoBody.scrollTop = 0;
    paintCninfo();
  } catch (err) {
    cninfoState.items = [];
    cninfoState.count = 0;
    cninfoState.total = 0;
    cninfoState.error = err.message || String(err);
    paintCninfo();
  } finally {
    cninfoState.loading = false;
    if (els.cninfoQueryBtn) els.cninfoQueryBtn.disabled = false;
    paintCninfo();
  }
}

function setCninfoTab(tab) {
  const next = CNINFO_TAB_LABELS[tab] ? tab : "fulltext";
  if (next === cninfoTab && els.cninfoTabs?.dataset.ready === "1") {
    return;
  }
  cninfoTab = next;
  if (els.cninfoTabs) {
    els.cninfoTabs.querySelectorAll("[data-tab]").forEach((btn) => {
      const active = btn.getAttribute("data-tab") === cninfoTab;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
  }
  syncCninfoCategoryEnabled();
}

function setupCninfoBox() {
  if (!els.cninfoForm || els.cninfoForm.dataset.bound === "1") return;
  els.cninfoForm.dataset.bound = "1";
  syncCninfoDateFields();
  syncCninfoCategoryEnabled();

  els.cninfoTabs?.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-tab]");
    if (!btn || !els.cninfoTabs.contains(btn)) return;
    setCninfoTab(btn.getAttribute("data-tab") || "fulltext");
    loadCninfo();
  });
  els.cninfoTabs && (els.cninfoTabs.dataset.ready = "1");

  els.cninfoDays?.addEventListener("change", () => {
    syncCninfoDateFields();
    if (!isCninfoCustomRange()) loadCninfo();
  });
  els.cninfoCategory?.addEventListener("change", () => loadCninfo());
  els.cninfoForm.addEventListener("submit", (event) => {
    event.preventDefault();
    loadCninfo();
  });
}

function periodicFindItem(periodKey) {
  const key = String(periodKey || "").trim();
  const items = periodicState.items;
  if (!items.length) return null;
  if (!key) return items[0];
  return (
    items.find((row) => String(row?.period_key || "") === key)
    || items.find((row) => String(row?.period_label || "") === key)
    || items[0]
  );
}

function periodicKindShort(kind) {
  const map = { annual: "年报", semi: "中报", q1: "一季", q3: "三季" };
  return map[String(kind || "")] || "报告";
}

function periodicPdfUrl(item) {
  return String(item?.pdf_url || item?.url || "").trim();
}

function periodicPageSrc(pdfUrl, page) {
  const qs = new URLSearchParams({ url: pdfUrl, page: String(page) });
  return `/api/stocks/periodic-report/pdf/page?${qs.toString()}`;
}

function renderPeriodicList(items, currentKey) {
  if (!items.length) return `<li class="muted periodic-empty">暂无报告期</li>`;
  return items
    .map((row, index) => {
      const key = String(row.period_key || "");
      const active = key === currentKey ? " is-active" : "";
      const label = escapeHtml(row.period_label || key);
      const kind = escapeHtml(row.kind_label || periodicKindShort(row.kind));
      const day = escapeHtml(String(row.published_date || "").slice(0, 10));
      const latest = index === 0 ? `<span class="periodic-history-tag">最新</span>` : "";
      return `
        <li>
          <button type="button" class="periodic-history-item${active}" data-period="${escapeHtml(key)}">
            <span class="periodic-history-name">${label}${latest}</span>
            <span class="periodic-history-time">${kind}${day ? ` · ${day}` : ""}</span>
          </button>
        </li>
      `;
    })
    .join("");
}

function resetPeriodicToc(message = "选择报告期后显示目录") {
  periodicState.doc.outline = [];
  periodicState.doc.currentPage = 0;
  if (els.periodicTocMeta) els.periodicTocMeta.textContent = "";
  if (els.periodicTocList) {
    els.periodicTocList.innerHTML = `<li class="muted periodic-empty">${escapeHtml(message)}</li>`;
  }
}

function paintPeriodicToc() {
  const list = els.periodicTocList;
  if (!list) return;
  const doc = periodicState.doc;
  const outline = Array.isArray(doc.outline) ? doc.outline : [];
  const pages = Number(doc.pages) || 0;
  const current = Number(doc.currentPage) || 0;
  let entries = outline;
  let mode = "outline";
  if (!entries.length && pages > 0) {
    mode = "pages";
    entries = Array.from({ length: pages }, (_, i) => ({
      title: `第 ${i + 1} 页`,
      page: i + 1,
      level: 0,
    }));
  }
  if (els.periodicTocMeta) {
    if (!entries.length) els.periodicTocMeta.textContent = "";
    else if (mode === "outline") els.periodicTocMeta.textContent = `${entries.length} 节`;
    else els.periodicTocMeta.textContent = `${pages} 页`;
  }
  if (!entries.length) {
    list.innerHTML = `<li class="muted periodic-empty">${doc.url ? "暂无目录" : "选择报告期后显示目录"}</li>`;
    return;
  }
  list.innerHTML = entries
    .map((row, index) => {
      const page = Number(row.page) || 0;
      const level = Math.min(5, Math.max(0, Number(row.level) || 0));
      const title = escapeHtml(row.title || `条目 ${index + 1}`);
      const disabled = !page;
      const active = page && page === current ? " is-active" : "";
      return `
        <li>
          <button type="button" class="periodic-toc-item${active}${disabled ? " is-disabled" : ""}" data-page="${page || ""}" data-level="${level}"${disabled ? " disabled" : ""}>
            <span class="periodic-toc-title">${title}</span>
            <span class="periodic-toc-page">${page || ""}</span>
          </button>
        </li>
      `;
    })
    .join("");
  syncPeriodicTocActive(current || 1);
}

function syncPeriodicTocActive(page) {
  const list = els.periodicTocList;
  const n = Number(page) || 0;
  if (!list || !n) return;
  const buttons = [...list.querySelectorAll(".periodic-toc-item[data-page]")];
  buttons.forEach((btn) => btn.classList.remove("is-active"));
  let best = null;
  if (Array.isArray(periodicState.doc.outline) && periodicState.doc.outline.length) {
    let bestPage = 0;
    for (const btn of buttons) {
      const p = Number(btn.dataset.page) || 0;
      if (p && p <= n && p >= bestPage) {
        best = btn;
        bestPage = p;
      }
    }
  } else {
    best = list.querySelector(`.periodic-toc-item[data-page="${n}"]`);
  }
  if (!best) return;
  best.classList.add("is-active");
  best.scrollIntoView({ block: "nearest" });
}

function updatePeriodicCurrentPageFromScroll() {
  const root = els.periodicDetail;
  const article = root?.querySelector(".periodic-doc-body");
  if (!root || !article) return;
  const rootRect = root.getBoundingClientRect();
  const marker = rootRect.top + Math.min(120, rootRect.height * 0.25);
  let current = 1;
  for (const fig of article.querySelectorAll(".periodic-page[data-page]")) {
    const rect = fig.getBoundingClientRect();
    if (rect.top <= marker) current = Number(fig.dataset.page) || current;
    else break;
  }
  if (periodicState.doc.currentPage === current) return;
  periodicState.doc.currentPage = current;
  syncPeriodicTocActive(current);
}

function jumpPeriodicPage(page) {
  const n = Number(page) || 0;
  if (!n || !els.periodicDetail) return;
  const doc = periodicState.doc;
  const fig = els.periodicDetail.querySelector(`.periodic-page[data-page="${n}"]`);
  if (fig?.dataset.ready === "1") {
    fig.scrollIntoView({ block: "start", behavior: "smooth" });
    doc.currentPage = n;
    syncPeriodicTocActive(n);
    return;
  }
  // 目标页尚未就绪：优先拉取，就绪后再滚过去（避免预造整本占位）
  doc.priorityPage = n;
  doc.pendingJump = n;
  doc.currentPage = n;
  syncPeriodicTocActive(n);
  syncPeriodicLoadSentinel();
  if (!doc.pumping) pumpPeriodicPages();
}

function applyPeriodicZoom(next) {
  let zoom = Number(next);
  if (!Number.isFinite(zoom)) zoom = periodicState.zoom;
  zoom = Math.min(PERIODIC_ZOOM_MAX, Math.max(PERIODIC_ZOOM_MIN, Math.round(zoom / PERIODIC_ZOOM_STEP) * PERIODIC_ZOOM_STEP));
  periodicState.zoom = zoom;
  try {
    localStorage.setItem(PERIODIC_ZOOM_KEY, String(zoom));
  } catch {
    /* ignore */
  }
  const root = els.periodicDetail;
  const pad = 16; // .periodic-doc-body 左右 padding 合计
  const base = root ? Math.max(120, (root.clientWidth || 0) - pad) : 0;
  const width = base ? `${Math.round((base * zoom) / 100)}px` : `${zoom}%`;
  const article = root?.querySelector(".periodic-doc-body");
  if (article) article.style.setProperty("--periodic-page-width", width);
  if (els.periodicZoomVal) els.periodicZoomVal.textContent = `${zoom}%`;
  if (els.periodicZoomOut) els.periodicZoomOut.disabled = zoom <= PERIODIC_ZOOM_MIN;
  if (els.periodicZoomIn) els.periodicZoomIn.disabled = zoom >= PERIODIC_ZOOM_MAX;
}

function nudgePeriodicZoom(delta) {
  applyPeriodicZoom(periodicState.zoom + Number(delta || 0));
}

function ensurePeriodicDocShell() {
  let article = els.periodicDetail?.querySelector(".periodic-doc-body");
  if (!article) {
    els.periodicDetail.innerHTML = `
      <article class="periodic-doc-body" aria-label="报告页面"></article>
      <div class="periodic-load-sentinel" aria-hidden="true"></div>
    `;
    article = els.periodicDetail.querySelector(".periodic-doc-body");
  }
  if (!els.periodicDetail.querySelector(".periodic-load-sentinel")) {
    const tip = document.createElement("div");
    tip.className = "periodic-load-sentinel";
    tip.setAttribute("aria-hidden", "true");
    els.periodicDetail.appendChild(tip);
  }
  applyPeriodicZoom(periodicState.zoom);
  return article;
}

/** 按需插入单页槽位；不预造全书占位，避免长报告刷出大量「加载中」。 */
function ensurePeriodicPageSlot(page) {
  const article = ensurePeriodicDocShell();
  if (!article) return null;
  const n = Number(page) || 0;
  if (n < 1) return null;
  let fig = article.querySelector(`.periodic-page[data-page="${n}"]`);
  if (fig) return fig;
  fig = document.createElement("figure");
  fig.className = "periodic-page";
  fig.dataset.page = String(n);
  fig.innerHTML = `<div class="periodic-page-placeholder muted">第 ${n} 页</div>`;
  const figures = [...article.querySelectorAll(".periodic-page[data-page]")];
  let placed = false;
  for (const other of figures) {
    if ((Number(other.dataset.page) || 0) > n) {
      article.insertBefore(fig, other);
      placed = true;
      break;
    }
  }
  if (!placed) article.appendChild(fig);
  return fig;
}

function periodicPageIsPending(fig) {
  if (!fig) return true;
  const ready = fig.dataset.ready;
  return ready !== "1" && ready !== "error" && fig.dataset.fetching !== "1";
}

function syncPeriodicLoadSentinel() {
  const tip = els.periodicDetail?.querySelector(".periodic-load-sentinel");
  if (!tip) return;
  const doc = periodicState.doc;
  const done = doc.pages > 0 && !doc.pumping && (doc._processed || 0) >= doc.pages;
  if (!doc.pages || done) {
    tip.textContent = doc.pages ? `共 ${doc.pages} 页` : "";
    tip.classList.toggle("is-done", Boolean(doc.pages));
    tip.classList.remove("is-loading");
    return;
  }
  const jump = Number(doc.pendingJump) || 0;
  const loading = Boolean(doc.loading || doc.pumping);
  if (jump && loading) {
    tip.textContent = `跳转加载 ${jump} / 已完成 ${doc.loaded}/${doc.pages}`;
  } else {
    tip.textContent = `${doc.loaded}/${doc.pages} 页`;
  }
  tip.classList.toggle("is-loading", loading);
  tip.classList.remove("is-done");
}

function recountPeriodicLoaded() {
  const article = els.periodicDetail?.querySelector(".periodic-doc-body");
  const pages = periodicState.doc.pages || 0;
  if (!article || !pages) {
    periodicState.doc.loaded = 0;
    periodicState.doc._processed = 0;
    return 0;
  }
  let ok = 0;
  let settled = 0;
  for (let i = 1; i <= pages; i += 1) {
    const ready = article.querySelector(`.periodic-page[data-page="${i}"]`)?.dataset.ready;
    if (ready === "1") {
      ok += 1;
      settled += 1;
    } else if (ready === "error") {
      settled += 1;
    }
  }
  periodicState.doc.loaded = ok;
  periodicState.doc._processed = settled;
  return ok;
}

const PERIODIC_PAGE_CONCURRENCY = 3;

function pickNextPeriodicPages(limit = PERIODIC_PAGE_CONCURRENCY) {
  const doc = periodicState.doc;
  const article = els.periodicDetail?.querySelector(".periodic-doc-body");
  if (!article || !doc.pages) return [];
  const picks = [];
  const take = (page) => {
    if (picks.length >= limit) return;
    if (!page || page < 1 || page > doc.pages) return;
    if (picks.includes(page)) return;
    const fig = article.querySelector(`.periodic-page[data-page="${page}"]`);
    if (!periodicPageIsPending(fig)) {
      if (Number(doc.priorityPage) === page) doc.priorityPage = 0;
      return;
    }
    picks.push(page);
  };
  take(Number(doc.priorityPage) || 0);
  const around = Number(doc.currentPage) || 1;
  for (let d = 0; d < doc.pages && picks.length < limit; d += 1) {
    take(around + d);
    if (d > 0) take(around - d);
  }
  for (let i = 1; i <= doc.pages && picks.length < limit; i += 1) take(i);
  return picks;
}

function settlePeriodicPendingJump(page) {
  const doc = periodicState.doc;
  if (Number(doc.pendingJump) !== Number(page)) return;
  const fig = els.periodicDetail?.querySelector(`.periodic-page[data-page="${page}"]`);
  const ready = fig?.dataset.ready;
  if (ready !== "1" && ready !== "error") return;
  doc.pendingJump = 0;
  if (ready === "1" && fig) {
    fig.scrollIntoView({ block: "start", behavior: "smooth" });
    doc.currentPage = Number(page) || doc.currentPage;
    syncPeriodicTocActive(doc.currentPage);
  }
}

async function loadOnePeriodicPage(page, gen) {
  const doc = periodicState.doc;
  const pdfUrl = doc.url;
  if (!pdfUrl || periodicState.doc.gen !== gen) return false;
  const fig = ensurePeriodicPageSlot(page);
  if (!fig) return false;
  if (fig.dataset.ready === "1") return true;
  if (fig.dataset.fetching === "1") return false;
  fig.dataset.fetching = "1";
  fig.classList.add("is-loading");
  fig.innerHTML = `<div class="periodic-page-placeholder muted is-loading">加载第 ${page} 页…</div>`;
  const src = periodicPageSrc(pdfUrl, page);
  try {
    await new Promise((resolve, reject) => {
      const img = new Image();
      img.alt = `第 ${page} 页`;
      img.decoding = "async";
      img.onload = () => {
        if (periodicState.doc.gen !== gen) {
          resolve();
          return;
        }
        fig.innerHTML = "";
        fig.appendChild(img);
        fig.dataset.ready = "1";
        fig.classList.remove("is-loading");
        delete fig.dataset.fetching;
        resolve();
      };
      img.onerror = () => reject(new Error(`第 ${page} 页加载失败`));
      img.src = src;
    });
    return fig.dataset.ready === "1";
  } catch (err) {
    delete fig.dataset.fetching;
    fig.classList.remove("is-loading");
    if (fig && periodicState.doc.gen === gen) {
      fig.innerHTML = `<div class="periodic-page-placeholder news-error">${escapeHtml(err.message || "加载失败")}</div>`;
      // 标记失败也算处理过，避免死循环卡在同一页
      fig.dataset.ready = "error";
    }
    return false;
  }
}

async function pumpPeriodicPages() {
  const doc = periodicState.doc;
  const gen = doc.gen;
  if (doc.pumping) return;
  doc.pumping = true;
  doc.loading = true;
  syncPeriodicLoadSentinel();
  try {
    while (periodicState.doc.gen === gen && doc.url && doc.pages) {
      recountPeriodicLoaded();
      const batch = pickNextPeriodicPages(PERIODIC_PAGE_CONCURRENCY);
      if (!batch.length) break;
      await Promise.all(batch.map((page) => loadOnePeriodicPage(page, gen)));
      if (periodicState.doc.gen !== gen) return;
      for (const page of batch) settlePeriodicPendingJump(page);
      recountPeriodicLoaded();
      syncPeriodicLoadSentinel();
      await new Promise((r) => window.setTimeout(r, 0));
    }
    if (periodicState.doc.gen === gen) doc.error = "";
  } finally {
    if (periodicState.doc.gen === gen) {
      doc.loading = false;
      doc.pumping = false;
      doc.priorityPage = 0;
      recountPeriodicLoaded();
      syncPeriodicLoadSentinel();
    }
  }
}

async function openPeriodicDocument(item) {
  const pdfUrl = periodicPdfUrl(item);
  const doc = periodicState.doc;
  doc.gen += 1;
  const gen = doc.gen;
  doc.url = pdfUrl;
  doc.pages = 0;
  doc.loaded = 0;
  doc.loading = false;
  doc.pumping = false;
  doc.error = "";
  doc.outline = [];
  doc.currentPage = 0;
  doc.priorityPage = 0;
  doc.pendingJump = 0;
  doc._processed = 0;

  if (!els.periodicDetail) return;
  if (!pdfUrl) {
    els.periodicDetail.innerHTML = `<p class="muted periodic-empty">该期没有可阅读的 PDF</p>`;
    resetPeriodicToc("该期没有可阅读的 PDF");
    return;
  }

  els.periodicDetail.innerHTML = `<p class="muted periodic-empty">正在打开报告…</p>`;
  resetPeriodicToc("正在解析目录…");
  try {
    const qs = new URLSearchParams({ url: pdfUrl });
    const json = await api(`/api/stocks/periodic-report/pdf/meta?${qs.toString()}`);
    if (periodicState.doc.gen !== gen) return;
    const pages = Number(json.data?.pages) || 0;
    if (pages <= 0) throw new Error("报告没有页面");
    doc.pages = pages;
    doc.loaded = 0;
    doc.outline = Array.isArray(json.data?.outline) ? json.data.outline : [];
    doc.currentPage = 1;
    els.periodicDetail.innerHTML = "";
    ensurePeriodicDocShell();
    els.periodicDetail.scrollTop = 0;
    paintPeriodicToc();
    syncPeriodicLoadSentinel();
    // 按需逐页挂载，后台连续拉取；正文区不再预造全书占位
    pumpPeriodicPages();
  } catch (err) {
    if (periodicState.doc.gen !== gen) return;
    doc.error = err.message || String(err);
    els.periodicDetail.innerHTML = `<p class="news-error">${escapeHtml(doc.error)}</p>`;
    resetPeriodicToc(doc.error || "目录加载失败");
  }
}

function paintPeriodic() {
  if (!els.periodicDetail) return;
  const st = periodicState;
  if (els.periodicMeta) {
    if (st.loading && !st.items.length) {
      els.periodicMeta.textContent = "";
    } else if (st.error && !st.items.length) {
      els.periodicMeta.textContent = st.error;
    } else {
      const bits = [st.count ? `${st.count} 期` : null].filter(Boolean);
      els.periodicMeta.textContent = bits.join(" · ");
    }
  }
  if (els.periodicList) {
    if (st.loading && !st.items.length) {
      els.periodicList.innerHTML = `<li class="muted periodic-empty">正在加载报告期…</li>`;
    } else if (st.error && !st.items.length) {
      els.periodicList.innerHTML = `<li class="news-error">${escapeHtml(st.error)}</li>`;
    } else {
      els.periodicList.innerHTML = renderPeriodicList(st.items, st.periodKey);
      const active = els.periodicList.querySelector(".periodic-history-item.is-active");
      active?.scrollIntoView({ block: "nearest" });
    }
  }
  if (st.loading && !st.items.length) {
    els.periodicDetail.innerHTML = `<p class="muted periodic-empty">正在加载定期报告…</p>`;
    if (els.periodicTocList) {
      els.periodicTocList.innerHTML = "";
    }
    if (els.periodicTocMeta) els.periodicTocMeta.textContent = "";
    return;
  }
  if (st.error && !st.items.length) {
    els.periodicDetail.innerHTML = `<p class="news-error">${escapeHtml(st.error)}</p>`;
    resetPeriodicToc(st.error);
  }
}

function setPeriodicPeriod(periodKey, { paint = true, open = true } = {}) {
  const item = periodicFindItem(periodKey);
  const same =
    item
    && periodicState.selected
    && String(item.period_key || "") === String(periodicState.selected.period_key || "")
    && periodicPdfUrl(item) === periodicState.doc.url
    && periodicState.doc.pages > 0;
  periodicState.periodKey = item?.period_key || "";
  periodicState.selected = item;
  if (paint) paintPeriodic();
  if (open && item && !same) openPeriodicDocument(item);
}

async function loadPeriodic({ refresh = false } = {}) {
  if (!code || !els.periodicDetail || periodicState.loading) return;

  const keepKey = periodicState.periodKey;
  periodicState.loading = true;
  periodicState.error = "";
  paintPeriodic();

  const qs = new URLSearchParams({ code });
  if (refresh) qs.set("refresh", "1");

  try {
    const json = await api(`/api/stocks/periodic-report?${qs.toString()}`);
    const data = json.data || {};
    const items = Array.isArray(data.items) ? data.items : [];
    periodicState.items = items;
    periodicState.periods = Array.isArray(data.periods) && data.periods.length
      ? data.periods
      : items.map((row) => ({
          period_key: row.period_key,
          period_label: row.period_label,
          report_year: row.report_year,
          kind: row.kind,
          kind_label: row.kind_label,
        }));
    periodicState.count = Number(data.count) || items.length;
    periodicState.source = data.source || "";
    periodicState.latest = data.latest || items[0] || null;
    periodicState.error = data.error || "";
    periodicState.updatedAt = new Date().toLocaleString("zh-CN", { hour12: false });
    setPeriodicPeriod(
      keepKey || data.selected?.period_key || periodicState.latest?.period_key || "",
      { paint: false, open: true }
    );
  } catch (err) {
    periodicState.items = [];
    periodicState.periods = [];
    periodicState.count = 0;
    periodicState.latest = null;
    periodicState.selected = null;
    periodicState.periodKey = "";
    periodicState.error = err.message || String(err);
  } finally {
    periodicState.loading = false;
    paintPeriodic();
  }
}

function setupPeriodicBox() {
  if (!els.periodicList || els.periodicList.dataset.bound === "1") return;
  els.periodicList.dataset.bound = "1";
  els.periodicList.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-period]");
    if (!btn || !els.periodicList.contains(btn)) return;
    setPeriodicPeriod(btn.getAttribute("data-period") || "");
  });
  els.periodicTocList?.addEventListener("click", (event) => {
    const btn = event.target.closest(".periodic-toc-item[data-page]");
    if (!btn || btn.disabled || !els.periodicTocList.contains(btn)) return;
    jumpPeriodicPage(btn.getAttribute("data-page") || "");
  });
  els.periodicZoomIn?.addEventListener("click", () => nudgePeriodicZoom(PERIODIC_ZOOM_STEP));
  els.periodicZoomOut?.addEventListener("click", () => nudgePeriodicZoom(-PERIODIC_ZOOM_STEP));
  els.periodicZoomVal?.addEventListener("click", () => applyPeriodicZoom(PERIODIC_ZOOM_DEFAULT));
  applyPeriodicZoom(periodicState.zoom);
  if (els.periodicDetail && els.periodicDetail.dataset.tocScrollBound !== "1") {
    els.periodicDetail.dataset.tocScrollBound = "1";
    els.periodicDetail.addEventListener(
      "scroll",
      () => {
        if (periodicTocScrollRaf) return;
        periodicTocScrollRaf = window.requestAnimationFrame(() => {
          periodicTocScrollRaf = 0;
          updatePeriodicCurrentPageFromScroll();
        });
      },
      { passive: true }
    );
    els.periodicDetail.addEventListener(
      "wheel",
      (event) => {
        if (!(event.ctrlKey || event.metaKey)) return;
        event.preventDefault();
        nudgePeriodicZoom(event.deltaY < 0 ? PERIODIC_ZOOM_STEP : -PERIODIC_ZOOM_STEP);
      },
      { passive: false }
    );
    window.addEventListener("resize", () => {
      if (!els.periodicDetail?.querySelector(".periodic-doc-body")) return;
      applyPeriodicZoom(periodicState.zoom);
    });
  }
  if (els.periodicTocList && !els.periodicTocList.querySelector("li")) {
    resetPeriodicToc();
  }
}

function exchangeDaysMode() {
  return (els.exchangeDays?.value || String(EXCHANGE_DEFAULT_DAYS)).trim();
}

function isExchangeCustomRange() {
  return exchangeDaysMode() === "custom";
}

function syncExchangeDateFields() {
  const custom = isExchangeCustomRange();
  els.exchangeStartWrap?.classList.toggle("hidden", !custom);
  els.exchangeEndWrap?.classList.toggle("hidden", !custom);
  if (custom) fillCustomDateInputs(els.exchangeStart, els.exchangeEnd, EXCHANGE_DEFAULT_DAYS);
}

function syncExchangeCategoryEnabled() {
  const wrap = els.exchangeCategory?.closest(".cninfo-field");
  const locked = exchangeTab !== "bulletin";
  if (els.exchangeCategory) els.exchangeCategory.disabled = locked;
  wrap?.classList.toggle("is-disabled", locked);
}

function exchangeQueryParams() {
  const custom = isExchangeCustomRange();
  const daysRaw = Number(exchangeDaysMode());
  const days = custom ? EXCHANGE_DEFAULT_DAYS : daysRaw || EXCHANGE_DEFAULT_DAYS;
  const start = custom ? (els.exchangeStart?.value || "").trim() : "";
  const end = custom ? (els.exchangeEnd?.value || "").trim() : "";
  const category = exchangeTab === "bulletin" ? (els.exchangeCategory?.value || "").trim() : "";
  return {
    tab: exchangeTab || "bulletin",
    category,
    keyword: (els.exchangeKeyword?.value || "").trim(),
    days,
    start,
    end,
  };
}

function exchangeCategoryLabel(value) {
  const raw = String(value || "").trim();
  if (!raw) return "全部分类";
  const opt = els.exchangeCategory
    ? Array.from(els.exchangeCategory.options).find((item) => item.value === raw)
    : null;
  return opt?.textContent?.trim() || raw;
}

function exchangeRangeLabel(query, seDate) {
  if (query.start || query.end) {
    return seDate || `${query.start || "?"} ~ ${query.end || "今天"}`;
  }
  return daysLabel(query.days);
}

function paintExchange() {
  if (!els.exchangeList) return;
  const st = exchangeState;
  const query = exchangeQueryParams();
  const tabLabel = EXCHANGE_TAB_LABELS[st.tab] || EXCHANGE_TAB_LABELS[query.tab] || "公告";
  const showCategory = (st.tab || query.tab) === "bulletin";
  const catLabel = showCategory ? exchangeCategoryLabel(st.category || query.category) : "";
  const range = exchangeRangeLabel(query, st.seDate);
  const totalBit =
    st.total && st.total !== st.count ? `${st.count}/${st.total}` : String(st.count || st.items.length);
  const title = exchangeTitleText(st.market);
  if (els.exchangeTitle) els.exchangeTitle.textContent = title;
  if (els.exchangeMeta) {
    const bits = [tabLabel, catLabel || null, range, `${totalBit} 条`, st.updatedAt || "-"].filter(Boolean);
    els.exchangeMeta.textContent = st.loading ? `正在查询${tabLabel}…` : bits.join(" · ");
  }
  if (els.exchangeHint) {
    if (st.loading) {
      const venue = title.replace(/公告$/, "") || "交易所";
      els.exchangeHint.textContent = `正在从${venue}拉取${tabLabel}…`;
    } else if (st.error) {
      els.exchangeHint.textContent = st.error;
    } else if (!st.items.length) {
      els.exchangeHint.textContent = "暂无匹配公告，可换分类、关键词或拉长区间";
    } else if (st.total > st.count) {
      els.exchangeHint.textContent = `已显示 ${st.count} / 共 ${st.total} 条，可缩小分类或缩短区间`;
    } else {
      els.exchangeHint.textContent = query.keyword ? `标题含「${query.keyword}」` : "";
    }
  }
  if (st.loading && !st.items.length) {
    els.exchangeList.innerHTML = `<p class="muted">正在查询${escapeHtml(title)} · ${escapeHtml(tabLabel)}…</p>`;
    return;
  }
  if (st.error && !st.items.length) {
    els.exchangeList.innerHTML = `<p class="news-error">${escapeHtml(st.error)}</p>`;
    return;
  }
  els.exchangeList.innerHTML = renderExchangeList(st.items);
}

async function loadExchange() {
  if (!code || !els.exchangeList || exchangeState.loading) return;
  const query = exchangeQueryParams();
  if (isExchangeCustomRange() && !query.start && !query.end) {
    exchangeState.error = "自定义区间请填写开始或结束日期";
    paintExchange();
    return;
  }

  exchangeState.loading = true;
  exchangeState.error = "";
  exchangeState.tab = query.tab;
  exchangeState.category = query.category;
  exchangeState.keyword = query.keyword;
  exchangeState.market = detectExchangeMarket();
  if (els.exchangeQueryBtn) els.exchangeQueryBtn.disabled = true;
  paintExchange();

  const qs = new URLSearchParams({
    code,
    tab: query.tab,
    days: String(query.days),
  });
  if (query.category) qs.set("category", query.category);
  if (query.keyword) qs.set("keyword", query.keyword);
  if (query.start) qs.set("start", query.start);
  if (query.end) qs.set("end", query.end);

  try {
    const json = await api(`/api/stocks/exchange?${qs.toString()}`);
    const data = json.data || {};
    exchangeState.items = Array.isArray(data.items) ? data.items : [];
    exchangeState.count = Number(data.count) || exchangeState.items.length;
    exchangeState.total = Number(data.total) || exchangeState.count;
    exchangeState.seDate = data.se_date || "";
    exchangeState.category = query.category;
    exchangeState.keyword = data.keyword || query.keyword;
    exchangeState.tab = data.tab || query.tab;
    exchangeState.market = data.market || exchangeState.market;
    exchangeState.marketLabel = data.market_label || "";
    exchangeState.error = data.error || "";
    exchangeState.updatedAt = new Date().toLocaleString("zh-CN", { hour12: false });
    if (els.exchangeBody) els.exchangeBody.scrollTop = 0;
    paintExchange();
  } catch (err) {
    exchangeState.items = [];
    exchangeState.count = 0;
    exchangeState.total = 0;
    exchangeState.error = err.message || String(err);
    paintExchange();
  } finally {
    exchangeState.loading = false;
    if (els.exchangeQueryBtn) els.exchangeQueryBtn.disabled = false;
    paintExchange();
  }
}

function setExchangeTab(tab) {
  const next = EXCHANGE_TAB_LABELS[tab] ? tab : "bulletin";
  if (next === exchangeTab && els.exchangeTabs?.dataset.ready === "1") {
    return;
  }
  exchangeTab = next;
  if (els.exchangeTabs) {
    els.exchangeTabs.querySelectorAll("[data-tab]").forEach((btn) => {
      const active = btn.getAttribute("data-tab") === exchangeTab;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
  }
  syncExchangeCategoryEnabled();
}

function setupExchangeBox() {
  if (!els.exchangeForm || els.exchangeForm.dataset.bound === "1") return;
  els.exchangeForm.dataset.bound = "1";
  if (els.exchangeTitle) els.exchangeTitle.textContent = exchangeTitleText();
  syncExchangeDateFields();
  syncExchangeCategoryEnabled();

  els.exchangeTabs?.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-tab]");
    if (!btn || !els.exchangeTabs.contains(btn)) return;
    setExchangeTab(btn.getAttribute("data-tab") || "bulletin");
    loadExchange();
  });
  els.exchangeTabs && (els.exchangeTabs.dataset.ready = "1");

  els.exchangeDays?.addEventListener("change", () => {
    syncExchangeDateFields();
    if (!isExchangeCustomRange()) loadExchange();
  });
  els.exchangeCategory?.addEventListener("change", () => loadExchange());
  els.exchangeForm.addEventListener("submit", (event) => {
    event.preventDefault();
    loadExchange();
  });
}

function pressOutletConf(id = pressOutlet) {
  return PRESS_OUTLETS.find((item) => item.id === id) || PRESS_OUTLETS[0];
}

function pressDaysMode() {
  return (els.pressDays?.value || String(PRESS_DEFAULT_DAYS)).trim();
}

function isPressCustomRange() {
  return pressDaysMode() === "custom";
}

function syncPressDateFields() {
  const custom = isPressCustomRange();
  els.pressStartWrap?.classList.toggle("hidden", !custom);
  els.pressEndWrap?.classList.toggle("hidden", !custom);
  if (custom) fillCustomDateInputs(els.pressStart, els.pressEnd, PRESS_DEFAULT_DAYS);
}

function renderPressExtraFilters() {
  const row = els.pressExtraRow;
  if (!row) return;
  const conf = pressOutletConf();
  const filters = conf.filters || [];
  row.innerHTML = filters
    .map((filter) => {
      const options = (filter.options || [])
        .map(([value, label]) => `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`)
        .join("");
      return `<label class="cninfo-field">
        <span>${escapeHtml(filter.label)}</span>
        <select class="chart-select cninfo-select" data-press-filter="${escapeHtml(filter.key)}" aria-label="${escapeHtml(filter.label)}">${options}</select>
      </label>`;
    })
    .join("");
  row.querySelectorAll("[data-press-filter]").forEach((select) => {
    select.addEventListener("change", () => loadPress());
  });
}

function pressExtraParams() {
  const params = {};
  els.pressExtraRow?.querySelectorAll("[data-press-filter]").forEach((select) => {
    const key = select.getAttribute("data-press-filter");
    const value = String(select.value || "").trim();
    if (key && value) params[key] = value;
  });
  return params;
}

function pressQueryParams() {
  const custom = isPressCustomRange();
  const daysRaw = Number(pressDaysMode());
  const days = custom ? PRESS_DEFAULT_DAYS : daysRaw || PRESS_DEFAULT_DAYS;
  return {
    outlet: pressOutlet || "cs",
    keyword: (els.pressKeyword?.value || "").trim(),
    days,
    start: custom ? (els.pressStart?.value || "").trim() : "",
    end: custom ? (els.pressEnd?.value || "").trim() : "",
    extra: pressExtraParams(),
  };
}

function pressRangeLabel(query, seDate) {
  if (query.start || query.end) {
    return seDate || `${query.start || "?"} ~ ${query.end || "今天"}`;
  }
  return daysLabel(query.days);
}

function extraFilterLabels(extra) {
  const conf = pressOutletConf();
  return (conf.filters || [])
    .map((filter) => {
      const value = extra[filter.key];
      if (!value) return "";
      const hit = (filter.options || []).find(([id]) => id === value);
      return hit ? hit[1] : value;
    })
    .filter(Boolean);
}

function renderPressList(items) {
  if (!items.length) {
    return renderNewsList(items, "暂无匹配的指定披露媒体新闻");
  }
  return renderNewsList(
    items.map((item) => {
      const why = String(item?.why || item?.paper || item?.source || "").trim();
      const summary = String(item.summary || "").trim();
      return {
        ...item,
        why,
        summary: summary && summary !== why ? summary : "",
      };
    }),
    "暂无匹配的指定披露媒体新闻"
  );
}

function paintPress() {
  if (!els.pressList) return;
  const st = pressState;
  const query = pressQueryParams();
  const conf = pressOutletConf(st.outlet || query.outlet);
  const range = pressRangeLabel(query, st.seDate);
  const extras = extraFilterLabels(query.extra);
  const totalBit =
    st.total && st.total !== st.count ? `${st.count}/${st.total}` : String(st.count || st.items.length);
  if (els.pressTitle) els.pressTitle.textContent = conf.paper ? `${conf.name}` : "七报七网";
  if (els.pressMeta) {
    const bits = [conf.name, ...extras, range, `${totalBit} 条`, st.updatedAt || "-"].filter(Boolean);
    els.pressMeta.textContent = st.loading ? `正在查询${conf.name}…` : bits.join(" · ");
  }
  if (els.pressHint) {
    if (st.loading) {
      els.pressHint.textContent = `正在从${conf.name}拉取新闻…`;
    } else if (st.error) {
      els.pressHint.textContent = st.error;
    } else if (!st.items.length) {
      els.pressHint.textContent = "暂无匹配新闻，可换类型、关键词或拉长区间";
    } else {
      els.pressHint.textContent = query.keyword ? `标题含「${query.keyword}」` : conf.paper || "";
    }
  }
  if (st.loading && !st.items.length) {
    els.pressList.innerHTML = `<p class="muted">正在查询${escapeHtml(conf.name)}…</p>`;
    return;
  }
  if (st.error && !st.items.length) {
    els.pressList.innerHTML = `<p class="news-error">${escapeHtml(st.error)}</p>`;
    return;
  }
  els.pressList.innerHTML = renderPressList(st.items);
}

async function loadPress() {
  if (!code || !els.pressList || pressState.loading) return;
  const query = pressQueryParams();
  if (isPressCustomRange() && !query.start && !query.end) {
    pressState.error = "自定义区间请填写开始或结束日期";
    paintPress();
    return;
  }

  pressState.loading = true;
  pressState.error = "";
  pressState.outlet = query.outlet;
  pressState.keyword = query.keyword;
  if (els.pressQueryBtn) els.pressQueryBtn.disabled = true;
  paintPress();

  const qs = new URLSearchParams({
    code,
    outlet: query.outlet,
    days: String(query.days),
  });
  if (nameHint) qs.set("name", nameHint);
  if (query.keyword) qs.set("keyword", query.keyword);
  if (query.start) qs.set("start", query.start);
  if (query.end) qs.set("end", query.end);
  Object.entries(query.extra).forEach(([key, value]) => {
    if (value) qs.set(key, value);
  });

  try {
    const json = await api(`/api/stocks/press?${qs.toString()}`);
    const data = json.data || {};
    pressState.items = Array.isArray(data.items) ? data.items : [];
    pressState.count = Number(data.count) || pressState.items.length;
    pressState.total = Number(data.total) || pressState.count;
    pressState.seDate = data.se_date || "";
    pressState.outlet = data.outlet || query.outlet;
    pressState.keyword = data.keyword || query.keyword;
    pressState.error = data.error || "";
    pressState.updatedAt = new Date().toLocaleString("zh-CN", { hour12: false });
    if (els.pressBody) els.pressBody.scrollTop = 0;
    paintPress();
  } catch (err) {
    pressState.items = [];
    pressState.count = 0;
    pressState.total = 0;
    pressState.error = err.message || String(err);
    paintPress();
  } finally {
    pressState.loading = false;
    if (els.pressQueryBtn) els.pressQueryBtn.disabled = false;
    paintPress();
  }
}

function setPressOutlet(id) {
  const next = PRESS_OUTLETS.some((item) => item.id === id) ? id : "cs";
  const changed = next !== pressOutlet || els.pressTabs?.dataset.ready !== "1";
  pressOutlet = next;
  if (els.pressTabs) {
    els.pressTabs.querySelectorAll("[data-outlet]").forEach((btn) => {
      const active = btn.getAttribute("data-outlet") === pressOutlet;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
  }
  if (changed) renderPressExtraFilters();
  return changed;
}

function setupPressBox() {
  if (!els.pressForm || els.pressForm.dataset.bound === "1") return;
  els.pressForm.dataset.bound = "1";
  if (els.pressTabs && !els.pressTabs.children.length) {
    els.pressTabs.innerHTML = PRESS_OUTLETS.map(
      (item, index) =>
        `<button type="button" class="news-tab${index === 0 ? " is-active" : ""}" data-outlet="${item.id}" role="tab" aria-selected="${index === 0 ? "true" : "false"}">${item.name}</button>`
    ).join("");
  }
  setPressOutlet(pressOutlet);
  syncPressDateFields();

  els.pressTabs?.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-outlet]");
    if (!btn || !els.pressTabs.contains(btn)) return;
    const changed = setPressOutlet(btn.getAttribute("data-outlet") || "cs");
    if (changed) loadPress();
  });
  els.pressTabs && (els.pressTabs.dataset.ready = "1");

  els.pressDays?.addEventListener("change", () => {
    syncPressDateFields();
    if (!isPressCustomRange()) loadPress();
  });
  els.pressForm.addEventListener("submit", (event) => {
    event.preventDefault();
    loadPress();
  });
}

function platformConf(source) {
  return PLATFORM_HUBS.find((item) => item.id === source) || PLATFORM_HUBS[0];
}

function platformEls(source) {
  const root = document.querySelector(`.platform-hub[data-source="${source}"]`);
  if (!root) return {};
  return {
    root,
    form: root.querySelector("[data-platform-form]"),
    tabs: root.querySelector("[data-platform-tabs]"),
    extra: root.querySelector("[data-platform-extra]"),
    days: root.querySelector("[data-platform-days]"),
    start: root.querySelector("[data-platform-start]"),
    end: root.querySelector("[data-platform-end]"),
    startWrap: root.querySelector("[data-platform-start-wrap]"),
    endWrap: root.querySelector("[data-platform-end-wrap]"),
    keyword: root.querySelector("[data-platform-keyword]"),
    btn: root.querySelector("[data-platform-query]"),
    meta: root.querySelector("[data-platform-meta]"),
    hint: root.querySelector("[data-platform-hint]"),
    body: root.querySelector("[data-platform-body]"),
    list: root.querySelector("[data-platform-list]"),
  };
}

function platformTabLabel(source, tab) {
  const hit = (platformConf(source).tabs || []).find((item) => item.id === tab);
  return hit?.label || tab || "";
}

function platformDaysMode(source) {
  const ui = platformEls(source);
  return (ui.days?.value || String(PLATFORM_DEFAULT_DAYS)).trim();
}

function isPlatformCustomRange(source) {
  return platformDaysMode(source) === "custom";
}

function syncPlatformDateFields(source) {
  const ui = platformEls(source);
  const custom = isPlatformCustomRange(source);
  ui.startWrap?.classList.toggle("hidden", !custom);
  ui.endWrap?.classList.toggle("hidden", !custom);
  if (custom) fillCustomDateInputs(ui.start, ui.end, PLATFORM_DEFAULT_DAYS);
}

function renderPlatformExtraFilters(source) {
  const ui = platformEls(source);
  const row = ui.extra;
  if (!row) return;
  const tab = platformTabs[source] || "news";
  const filters = (platformConf(source).extras || {})[tab] || [];
  if (!filters.length) {
    row.innerHTML = "";
    return;
  }
  row.innerHTML = filters
    .map((filter) => {
      const options = (filter.options || [])
        .map(([id, label], index) => `<option value="${escapeHtml(id)}"${index === 0 ? " selected" : ""}>${escapeHtml(label)}</option>`)
        .join("");
      return `<label class="cninfo-field">
        <span>${escapeHtml(filter.label)}</span>
        <select class="chart-select cninfo-select" data-platform-filter="${escapeHtml(filter.key)}" aria-label="${escapeHtml(filter.label)}">${options}</select>
      </label>`;
    })
    .join("");
  row.querySelectorAll("[data-platform-filter]").forEach((select) => {
    select.addEventListener("change", () => loadPlatform(source));
  });
}

function platformExtraParams(source) {
  const ui = platformEls(source);
  const params = {};
  ui.extra?.querySelectorAll("[data-platform-filter]").forEach((select) => {
    const key = select.getAttribute("data-platform-filter");
    const value = String(select.value || "").trim();
    if (key && value) params[key] = value;
  });
  return params;
}

function extraFilterValueLabels(source, extra) {
  const tab = platformTabs[source] || "news";
  const filters = (platformConf(source).extras || {})[tab] || [];
  return filters
    .map((filter) => {
      const value = extra[filter.key];
      if (!value) return "";
      const hit = (filter.options || []).find(([id]) => id === value);
      return hit ? hit[1] : value;
    })
    .filter(Boolean);
}

function platformQueryParams(source) {
  const ui = platformEls(source);
  const custom = isPlatformCustomRange(source);
  const daysRaw = Number(platformDaysMode(source));
  const days = custom ? PLATFORM_DEFAULT_DAYS : daysRaw || PLATFORM_DEFAULT_DAYS;
  return {
    source,
    tab: platformTabs[source] || "news",
    keyword: (ui.keyword?.value || "").trim(),
    days,
    start: custom ? (ui.start?.value || "").trim() : "",
    end: custom ? (ui.end?.value || "").trim() : "",
    extra: platformExtraParams(source),
  };
}

function platformRangeLabel(query, seDate) {
  if (query.start || query.end) {
    return seDate || `${query.start || "?"} ~ ${query.end || "今天"}`;
  }
  return daysLabel(query.days);
}

function paintPlatform(source) {
  const ui = platformEls(source);
  if (!ui.list) return;
  const conf = platformConf(source);
  const st = platformState[source];
  const query = platformQueryParams(source);
  const tabLabel = platformTabLabel(source, st.tab || query.tab);
  const range = platformRangeLabel(query, st.seDate);
  const extras = extraFilterValueLabels(source, query.extra);
  const totalBit =
    st.total && st.total !== st.count ? `${st.count}/${st.total}` : String(st.count || st.items.length);
  if (ui.meta) {
    const bits = [tabLabel, ...extras, range, `${totalBit} 条`, st.updatedAt || "-"].filter(Boolean);
    ui.meta.textContent = st.loading ? `正在查询${conf.name}${tabLabel}…` : bits.join(" · ");
  }
  if (ui.hint) {
    if (st.loading) {
      ui.hint.textContent = `正在从${conf.name}拉取${tabLabel}…`;
    } else if (st.error) {
      ui.hint.textContent = st.error;
    } else if (!st.items.length) {
      ui.hint.textContent = "暂无匹配内容，可换页签、关键词或拉长区间";
    } else {
      ui.hint.textContent = query.keyword ? `标题含「${query.keyword}」` : "";
    }
  }
  if (st.loading && !st.items.length) {
    ui.list.innerHTML = `<p class="muted">正在查询${escapeHtml(conf.name)}${escapeHtml(tabLabel)}…</p>`;
    return;
  }
  if (st.error && !st.items.length) {
    ui.list.innerHTML = `<p class="news-error">${escapeHtml(st.error)}</p>`;
    return;
  }
  ui.list.innerHTML = renderNewsList(st.items, `暂无匹配的${conf.name}${tabLabel}`);
}

async function loadPlatform(source) {
  const ui = platformEls(source);
  const st = platformState[source];
  if (!code || !ui.list || !st || st.loading) return;
  const query = platformQueryParams(source);
  if (isPlatformCustomRange(source) && !query.start && !query.end) {
    st.error = "自定义区间请填写开始或结束日期";
    paintPlatform(source);
    return;
  }

  st.loading = true;
  st.error = "";
  st.tab = query.tab;
  st.keyword = query.keyword;
  if (ui.btn) ui.btn.disabled = true;
  paintPlatform(source);

  const qs = new URLSearchParams({
    code,
    source: query.source,
    tab: query.tab,
    days: String(query.days),
  });
  if (nameHint) qs.set("name", nameHint);
  if (query.keyword) qs.set("keyword", query.keyword);
  if (query.start) qs.set("start", query.start);
  if (query.end) qs.set("end", query.end);
  Object.entries(query.extra).forEach(([key, value]) => {
    if (value) qs.set(key, value);
  });

  try {
    const json = await api(`/api/stocks/platform?${qs.toString()}`);
    const data = json.data || {};
    st.items = Array.isArray(data.items) ? data.items : [];
    st.count = Number(data.count) || st.items.length;
    st.total = Number(data.total) || st.count;
    st.seDate = data.se_date || "";
    st.tab = data.tab || query.tab;
    st.keyword = data.keyword || query.keyword;
    st.error = data.error || "";
    st.updatedAt = new Date().toLocaleString("zh-CN", { hour12: false });
    if (ui.body) ui.body.scrollTop = 0;
    paintPlatform(source);
  } catch (err) {
    st.items = [];
    st.count = 0;
    st.total = 0;
    st.error = err.message || String(err);
    paintPlatform(source);
  } finally {
    st.loading = false;
    if (ui.btn) ui.btn.disabled = false;
    paintPlatform(source);
  }
}

function setPlatformTab(source, tab) {
  const conf = platformConf(source);
  const next = (conf.tabs || []).some((item) => item.id === tab) ? tab : conf.tabs?.[0]?.id || "news";
  const changed = next !== platformTabs[source];
  platformTabs[source] = next;
  const ui = platformEls(source);
  ui.tabs?.querySelectorAll("[data-tab]").forEach((btn) => {
    const active = btn.getAttribute("data-tab") === next;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
  });
  if (changed) renderPlatformExtraFilters(source);
  return changed;
}

function setupPlatformBox(source) {
  const ui = platformEls(source);
  if (!ui.form || ui.form.dataset.bound === "1") return;
  ui.form.dataset.bound = "1";
  const conf = platformConf(source);
  if (ui.tabs && !ui.tabs.children.length) {
    ui.tabs.innerHTML = (conf.tabs || [])
      .map(
        (item, index) =>
          `<button type="button" class="news-tab${index === 0 ? " is-active" : ""}" data-tab="${item.id}" role="tab" aria-selected="${index === 0 ? "true" : "false"}">${item.label}</button>`
      )
      .join("");
  }
  setPlatformTab(source, platformTabs[source]);
  renderPlatformExtraFilters(source);
  syncPlatformDateFields(source);

  ui.tabs?.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-tab]");
    if (!btn || !ui.tabs.contains(btn)) return;
    const changed = setPlatformTab(source, btn.getAttribute("data-tab") || "news");
    if (changed) loadPlatform(source);
  });

  ui.days?.addEventListener("change", () => {
    syncPlatformDateFields(source);
    if (!isPlatformCustomRange(source)) loadPlatform(source);
  });
  ui.form.addEventListener("submit", (event) => {
    event.preventDefault();
    loadPlatform(source);
  });
}

function setupPlatformBoxes() {
  PLATFORM_HUBS.forEach((hub) => setupPlatformBox(hub.id));
}

function newsFoldEls() {
  return {
    layout: document.querySelector('.company-panel[data-panel="news"] .news-layout'),
    folded: document.querySelector('.company-panel[data-panel="news"] .news-folded'),
    open: document.querySelector('.company-panel[data-panel="news"] .news-open'),
  };
}

function newsHubId(hub) {
  return hub?.dataset.fold || hub?.dataset.source || hub?.getAttribute("aria-label") || "";
}

const NEWS_HUB_ORDER = ["exchange", "cninfo", "press", "eastmoney", "ths", "xueqiu"];

function placeOpenHub(hub) {
  const { open } = newsFoldEls();
  if (!open || !hub) return;
  const rank = NEWS_HUB_ORDER.indexOf(newsHubId(hub));
  const next = [...open.querySelectorAll(":scope > .cninfo-hub")].find((item) => {
    if (item === hub) return false;
    const other = NEWS_HUB_ORDER.indexOf(newsHubId(item));
    return rank >= 0 && other > rank;
  });
  if (next) open.insertBefore(hub, next);
  else open.appendChild(hub);
}

function newsFoldStorageKey() {
  return `orbit-news-folded:${code || "default"}`;
}

function readFoldedHubs() {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(newsFoldStorageKey()) || "[]");
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function writeFoldedHubs() {
  const ids = [...document.querySelectorAll(".news-layout .cninfo-hub.is-collapsed")]
    .map(newsHubId)
    .filter(Boolean);
  try {
    sessionStorage.setItem(newsFoldStorageKey(), JSON.stringify(ids));
  } catch {
    /* ignore */
  }
}

function preferredNewsCols(n) {
  if (window.matchMedia("(max-width: 1100px)").matches) return 1;
  if (n <= 1) return 1;
  if (n === 2 || n === 4) return 2;
  return Math.min(3, Math.max(1, n));
}

function visibleNewsHubs(root) {
  return [...(root?.querySelectorAll(":scope > .cninfo-hub") || [])].filter((hub) =>
    isNewsHubInGroup(hub, newsGroup)
  );
}

function syncNewsHubLayout() {
  const { folded, open } = newsFoldEls();
  if (!open || !folded) return;
  [...open.querySelectorAll(":scope > .cninfo-hub"), ...folded.querySelectorAll(":scope > .cninfo-hub")].forEach((hub) => {
    hub.style.gridColumn = "";
    hub.style.gridRow = "";
  });
  const hubs = visibleNewsHubs(open);
  const foldedHubs = visibleNewsHubs(folded);
  folded.hidden = foldedHubs.length === 0;
  const n = hubs.length;
  if (!n) {
    open.style.gridTemplateRows = "";
    return;
  }
  const cols = preferredNewsCols(n);
  const rows = Math.max(1, Math.ceil(n / cols));
  const units = 6;
  open.style.gridTemplateColumns = `repeat(${units}, minmax(0, 1fr))`;
  open.style.gridTemplateRows = `repeat(${rows}, minmax(0, 1fr))`;
  hubs.forEach((hub, i) => {
    const lastRowCount = n - cols * (rows - 1);
    const inLastRow = i >= cols * (rows - 1);
    const span = inLastRow && lastRowCount < cols ? units / lastRowCount : units / cols;
    hub.style.gridColumn = `span ${span}`;
  });
}

function setNewsHubCollapsed(hub, collapsed) {
  const { folded, open } = newsFoldEls();
  if (!hub || !folded || !open) return;
  hub.classList.toggle("is-collapsed", collapsed);
  const btn = hub.querySelector(".news-fold-btn");
  if (btn) {
    btn.setAttribute("aria-expanded", collapsed ? "false" : "true");
    btn.setAttribute("aria-label", collapsed ? "展开" : "折叠");
    btn.title = collapsed ? "展开" : "折叠";
    btn.textContent = collapsed ? "▸" : "▾";
  }
  if (collapsed && hub.parentElement !== folded) folded.appendChild(hub);
  else if (!collapsed) placeOpenHub(hub);
}

function toggleNewsHub(hub) {
  setNewsHubCollapsed(hub, !hub.classList.contains("is-collapsed"));
  writeFoldedHubs();
  syncNewsHubLayout();
}

function setupNewsFolding() {
  const { layout, open } = newsFoldEls();
  if (!layout || !open || layout.dataset.foldBound === "1") return;
  layout.dataset.foldBound = "1";
  const saved = new Set(readFoldedHubs());
  [...layout.querySelectorAll(".cninfo-hub")].forEach((hub) => {
    // 定期报告只保留左右栏，不参与折叠
    if (hub.classList.contains("periodic-hub")) return;
    const head = hub.querySelector(".cninfo-hub-head");
    if (!head) return;
    if (!head.querySelector(".news-fold-btn")) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "news-fold-btn";
      head.appendChild(btn);
    }
    head.addEventListener("click", (event) => {
      if (event.target.closest("a, input, select, textarea, label")) return;
      event.preventDefault();
      toggleNewsHub(hub);
    });
    setNewsHubCollapsed(hub, saved.has(newsHubId(hub)));
  });
  els.newsSourceBar?.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-source]");
    if (!btn || !els.newsSourceBar.contains(btn)) return;
    setNewsGroup(btn.getAttribute("data-source") || NEWS_GROUP_OFFICIAL);
  });
  syncNewsGroupUi();
}

function setupOthersSubTabs() {
  if (!els.othersSourceBar || els.othersSourceBar.dataset.bound === "1") return;
  els.othersSourceBar.dataset.bound = "1";
  els.othersSourceBar.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-source]");
    if (!btn || !els.othersSourceBar.contains(btn)) return;
    setOthersSubTab(btn.getAttribute("data-source") || "lhb");
  });
  syncOthersSubTabUi();
}

function setupJudgmentSubTabs() {
  if (els.judgmentSourceBar && els.judgmentSourceBar.dataset.bound !== "1") {
    els.judgmentSourceBar.dataset.bound = "1";
    els.judgmentSourceBar.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-source]");
      if (!btn || !els.judgmentSourceBar.contains(btn)) return;
      const source = btn.getAttribute("data-source") || "business";
      if (source === "earnings") {
        setJudgmentSubTab(lastEarningsView || "zhang-views");
        return;
      }
      if (source === "business") {
        setJudgmentSubTab(BUSINESS_FAMILY_VIEWS.has(judgmentSubTab) ? judgmentSubTab : lastBusinessView || "bizprofile");
        return;
      }
      setJudgmentSubTab(source);
    });
  }
  if (els.bizViewBar && els.bizViewBar.dataset.bound !== "1") {
    els.bizViewBar.dataset.bound = "1";
    els.bizViewBar.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-biz-view]");
      if (!btn || !els.bizViewBar.contains(btn)) return;
      setJudgmentSubTab(btn.getAttribute("data-biz-view") || "bizprofile");
    });
  }
  const specRefresh = document.getElementById("speculationRefreshBtn");
  if (specRefresh && specRefresh.dataset.bound !== "1") {
    specRefresh.dataset.bound = "1";
    specRefresh.addEventListener("click", () => loadSpeculation({ refresh: true }));
  }
  syncJudgmentSubTabUi();
}

function syncChartsViewportClass() {
  document.documentElement.classList.add("company-charts-on");
  document.body.classList.add("company-charts-on");
}

function fitChartsToViewport() {
  const panels = document.querySelector(".company-panels");
  const tabs = els.companyTabStack || els.companyMainTabs;
  const rail = document.querySelector(".app-rail");
  if (!panels || !tabs) return;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const railBox = rail ? rail.getBoundingClientRect() : { width: 0, height: 0, top: 0, right: 0 };
  const tabsBox = tabs.getBoundingClientRect();
  const railIsSide = railBox.width > 0 && railBox.right < vw / 2;
  const railIsBottom = railBox.height > 0 && railBox.top > vh / 2;
  const left = `${railIsSide ? Math.round(railBox.right) : 0}px`;
  const top = `${Math.round(tabsBox.bottom)}px`;
  const right = "0px";
  const bottom = `${railIsBottom ? Math.max(0, Math.round(vh - railBox.top)) : 0}px`;
  if (
    panels.style.position === "fixed" &&
    panels.style.left === left &&
    panels.style.top === top &&
    panels.style.right === right &&
    panels.style.bottom === bottom
  ) {
    return;
  }
  const set = (prop, value) => panels.style.setProperty(prop, value, "important");
  set("position", "fixed");
  set("left", left);
  set("top", top);
  set("right", right);
  set("bottom", bottom);
  set("width", "auto");
  set("height", "auto");
  set("z-index", "4");
  set("overflow", "hidden");
}

function refreshChartsLayout() {
  const paint = () => {
    fitChartsToViewport();
    syncChartScrollBar();
    renderChart();
    syncTicksChartScrollBar();
    renderTicksChart();
    if (lcChartState.visible) {
      syncLcChartScrollBar();
      renderLcChart();
    }
  };
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(paint);
  });
}

function switchMainPanel(panelId) {
  const rawPanel = String(panelId || "").trim().toLowerCase();
  const next = normalizeMainPanel(panelId);
  if (!next) return;
  if (next === activeMainPanel) {
    if (
      next === "judgment"
      && (isAnalysisPanel(rawPanel) || isKlineJudgment(rawPanel) || isDealJudgment(rawPanel) || isSpeculationJudgment(rawPanel) || isTechnicalJudgment(rawPanel))
    ) {
      setJudgmentSubTab(rawPanel);
    }
    return;
  }
  activeMainPanel = next;

  document.querySelectorAll(".company-main-tab[data-panel]").forEach((tab) => {
    const active = tab.getAttribute("data-panel") === next;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-selected", active ? "true" : "false");
  });

  document.querySelectorAll(".company-panel[data-panel]").forEach((panel) => {
    const active = panel.getAttribute("data-panel") === next;
    panel.classList.toggle("is-active", active);
    panel.hidden = !active;
  });

  if (els.refreshEmotionBtn) {
    els.refreshEmotionBtn.hidden = next !== "emotion";
  }
  // 进入研判时由 syncJudgmentSubTabUi → syncDealQuotesMount 统一挂载，避免这里再挂一次
  if (next !== "judgment") syncDealQuotesMount();
  if (els.refreshQuotesBtn) {
    els.refreshQuotesBtn.hidden = !(isQuotesPanel(next) || (next === "judgment" && judgmentSubTab === "deal"));
  }
  syncAddGroupBtn();
  syncNewsRefreshButtons();
  syncOthersRefreshButtons();

  if (isQuotesPanel(next)) {
    refreshChartsLayout();
  } else if (next === "news") {
    syncNewsGroupUi();
    if (!newsBootstrapped[newsGroup]) {
      newsBootstrapped[newsGroup] = true;
      loadNewsGroup(newsGroup, { refresh: false });
    }
  } else if (next === "emotion") {
    syncEmotionHubLayout();
    if (!emotionBootstrapped[emotionSource]) {
      emotionBootstrapped[emotionSource] = true;
      loadAllEmotion({ refresh: false });
    } else {
      syncEmotionSourceUi();
    }
  } else if (next === "others") {
    syncOthersSubTabUi();
    bootstrapOthersSubTab();
  } else if (next === "judgment") {
    // 成交分析不走 refreshChartsLayout，避免顺带重绘行情 K 线造成切换卡顿
    syncJudgmentSubTabUi();
    bootstrapJudgmentSubTab();
  }
}

function setupMainTabs() {
  const stack = els.companyTabStack || els.companyMainTabs;
  if (!stack || stack.dataset.bound === "1") return;
  stack.dataset.bound = "1";

  stack.addEventListener("click", (event) => {
    const tab = event.target.closest("[data-panel]");
    if (!tab || !stack.contains(tab)) return;
    switchMainPanel(tab.getAttribute("data-panel") || "");
  });
  stack.addEventListener("pointerover", (event) => {
    const tab = event.target.closest("[data-panel]");
    if (!tab || !stack.contains(tab)) return;
    window.OrbitPrefetch?.prefetchTab(tab.getAttribute("data-panel") || "");
  });

  if (els.refreshEmotionBtn) {
    els.refreshEmotionBtn.hidden = activeMainPanel !== "emotion";
  }
  if (els.refreshQuotesBtn) {
    els.refreshQuotesBtn.hidden = !isTicksSurfaceActive();
  }
  syncAddGroupBtn();
  syncNewsRefreshButtons();
  syncOthersRefreshButtons();
}

function setupBackLink() {
  if (!els.backLink) return;
  const cname = (params.get("cname") || "").trim();
  const ccode = (params.get("ccode") || "").trim();
  const industryHref = industry
    ? `/industry?industry=${encodeURIComponent(industry)}`
    : "/industry";
  const searchQs = new URLSearchParams();
  if (cname) searchQs.set("cname", cname);
  if (ccode) searchQs.set("ccode", ccode);
  const searchSuffix = searchQs.toString();

  const sharesQs = new URLSearchParams();
  const sharesL1 = (params.get("l1") || "").trim();
  const sharesL2 = (params.get("l2") || "").trim();
  const sharesL3 = (params.get("l3") || "").trim();
  if (sharesL1) sharesQs.set("l1", sharesL1);
  if (sharesL2) sharesQs.set("l2", sharesL2);
  if (sharesL3) sharesQs.set("l3", sharesL3);
  const sharesHref = sharesQs.toString() ? `/shares?${sharesQs}` : "/shares";

  const targets = {
    market: { href: "/market", label: "返回行业行情" },
    shares: { href: sharesHref, label: "返回个股行情" },
    steep: { href: "/steep", label: "返回涨跌停" },
    industry: { href: industryHref, label: "返回行业树" },
    search: {
      href: searchSuffix ? `/industry?${searchSuffix}` : "/industry",
      label: "返回行业树",
    },
    fund: {
      href: fromCat ? `/fund?cat=${encodeURIComponent(fromCat)}` : "/fund",
      label: "返回基金",
    },
    "otc-fund": {
      href: `/fund?cat=${encodeURIComponent(fromCat || "gp")}`,
      label: "返回基金",
    },
    screen: { href: "/analysis", label: "返回研判" },
    analysis: { href: "/analysis?restore=shares", label: "返回研判" },
    "analysis-sar": { href: "/analysis?restore=sar", label: "返回研判" },
    "analysis-adx": { href: "/analysis?restore=adx", label: "返回研判" },
    "analysis-volume": { href: "/analysis?restore=volume", label: "返回研判" },
    "analysis-lowest": { href: "/analysis?restore=lowest", label: "返回研判" },
    "analysis-limit": { href: "/analysis?restore=limit", label: "返回研判" },
  };
  const fallback = industry
    ? { href: industryHref, label: "返回行业树" }
    : { href: "/market", label: "返回市场" };
  const target = targets[fromPage] || fallback;
  els.backLink.href = target.href;
  els.backLink.textContent = target.label;
}

/* ---------- 行情图表 ---------- */

function cssVar(name, fallback) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

function fmtNum(n, digits = 2) {
  if (n == null || !Number.isFinite(Number(n))) return "-";
  return Number(n).toFixed(digits);
}

function fmtWan(n) {
  const value = Number(n);
  if (!Number.isFinite(value)) return "-";
  return `${Math.round(value / 10000)}万`;
}

function fmtPct(n, digits = 2) {
  if (n == null || !Number.isFinite(Number(n))) return "-";
  return `${Number(n).toFixed(digits)}%`;
}

function fmtVol(n) {
  if (n == null || !Number.isFinite(Number(n))) return "-";
  const v = Number(n);
  if (Math.abs(v) >= 1e8) return `${(v / 1e8).toFixed(2)}亿`;
  if (Math.abs(v) >= 1e4) return `${(v / 1e4).toFixed(1)}万`;
  return String(Math.round(v));
}

function fmtVolLots(n) {
  const text = fmtVol(n);
  return text === "-" ? text : `${text}手`;
}

function downsampleTicks(items, maxN) {
  if (!Array.isArray(items) || items.length <= maxN) return items;
  const last = Math.max(2, maxN) - 1;
  const step = (items.length - 1) / last;
  const out = [];
  for (let i = 0; i < last; i += 1) {
    out.push(items[Math.round(i * step)]);
  }
  out.push(items[items.length - 1]);
  return out;
}

function shortTimeLabel(t, mode) {
  const s = String(t || "");
  if (mode === "ticks") {
    if (s.length >= 16) return s.slice(11, 16);
    if (s.length >= 8 && s.includes(":")) {
      const hm = s.match(/(\d{1,2}:\d{2})/);
      if (hm) return hm[1].padStart(5, "0");
    }
    if (s.length >= 10) return s.slice(5, 10);
    return s;
  }
  // 分钟 K：2026-08-19 15:00 → 08-19 15:00
  if (isMinuteKline(mode)) {
    if (s.length >= 16) return `${s.slice(5, 10)} ${s.slice(11, 16)}`;
    if (s.length >= 10) return s.slice(5, 10);
    return s;
  }
  if (s.length >= 10) return s.slice(0, 10);
  return s;
}

function dayBreakIndices(items) {
  const breaks = [];
  for (let i = 0; i < items.length; i += 1) {
    if (i === 0) {
      breaks.push(i);
      continue;
    }
    const a = String(items[i - 1].time || "").slice(0, 10);
    const b = String(items[i].time || "").slice(0, 10);
    if (a && b && a !== b) breaks.push(i);
  }
  return breaks;
}

function setChartSource(text) {
  if (els.chartMeta) { els.chartMeta.textContent = text || ""; els.chartMeta.title = text || ""; }
}

function setChartStatus(message, { empty = false } = {}) {
  if (els.chartEmpty) {
    els.chartEmpty.textContent = empty ? message || "暂无走势数据" : "暂无走势数据";
    els.chartEmpty.classList.toggle("hidden", !empty);
  }
}

function chartViewWindow() {
  const all = chartState.allItems || [];
  const total = all.length;
  let size = Number(chartState.viewSize) || 0;
  if (size <= 0 || size >= total) size = total;
  const maxStart = Math.max(0, total - size);
  const start = Math.min(Math.max(0, Number(chartState.viewStart) || 0), maxStart);
  return {
    all,
    total,
    size,
    maxStart,
    start,
    items: total ? all.slice(start, start + size) : [],
  };
}

function chartMinViewSize(total, { ticks = false } = {}) {
  if (total <= 1) return Math.max(1, total);
  if (ticks) return Math.min(total, 36);
  return Math.min(total, 20);
}

function refreshChartWindowStatus() {
  if (!(chartState.allItems || []).length) return;
  const first = String((chartState.allItems[0] || {}).time || "").slice(0, 10);
  const tail = chartState.historyExhausted && chartState.mode === "day" && first ? (" \u00b7 \u81ea " + first + "\u4e0a\u5e02\u8d77") : "";
  const loading = chartState.historyLoading ? " \u00b7 \u6b63\u5728\u52a0\u8f7d\u66f4\u65e9\u65e5\u7ebf\u2026" : "";
  setChartSource((chartState.source || "") + tail + loading);
}

function setChartViewStart(nextStart, { render = true, hoverIndex = null } = {}) {
  const { maxStart } = chartViewWindow();
  const start = Math.min(Math.max(0, Math.round(nextStart)), maxStart);
  if (start === chartState.viewStart && chartState.items.length) {
    syncChartScrollBar();
    if (render) renderChart(hoverIndex);
    if (start <= 15) void loadOlderKline();
    return start;
  }
  chartState.viewStart = start;
  const win = chartViewWindow();
  chartState.items = win.items;
  syncChartScrollBar();
  if (render) renderChart(hoverIndex);
  propagateLinkedAxis("kline");
  if (start <= 15) void loadOlderKline();
  return start;
}

/** 以横轴比例 anchorRatio(0~1) 为锚点缩放可视点数。factor>1 显示更多，factor<1 放大。 */
function zoomChartViewport(anchorRatio, factor, { render = true } = {}) {
  const total = (chartState.allItems || []).length;
  if (total <= 1) return false;
  const win = chartViewWindow();
  const minSize = chartMinViewSize(total, { ticks: false });
  const ratio = Math.min(1, Math.max(0, Number(anchorRatio) || 0.5));
  let nextSize = Math.round(win.size * factor);
  nextSize = Math.max(minSize, Math.min(total, nextSize));
  if (nextSize === win.size) {
    // 已经顶到本地边界但远没到上市：缩放手势也触发补历史
    if (factor > 1 && chartState.mode === "day" && kiteHistoryMore()) void loadOlderKline();
    return false;
  }

  const anchorIndex = win.start + ratio * win.size;
  let nextStart = Math.round(anchorIndex - ratio * nextSize);
  nextStart = Math.max(0, Math.min(nextStart, total - nextSize));

  chartState.viewSize = nextSize;
  chartState.viewStart = nextStart;
  chartState.items = chartViewWindow().items;
  syncChartScrollBar();
  refreshChartWindowStatus();
  if (render) renderChart();
  propagateLinkedAxis("kline");
  // 缩放也要能拉历史：放大(看更多)顶到已有边界时，后台再往前补一页
  if (factor > 1 && chartState.mode === "day" && kiteHistoryMore()) {
    const capped = nextSize >= total || nextStart <= 15 || nextStart + nextSize >= total - 5;
    if (capped) {
      const before = total;
      void loadOlderKline().then(() => {
        const nt = (chartState.allItems || []).length;
        const added = nt - before;
        if (added > 0) {
          chartState.viewSize = Math.min(nt, (Number(chartState.viewSize) || nextSize) + added);
          chartState.viewStart = Math.max(0, Math.min(chartState.viewStart + added, nt - chartState.viewSize));
          chartState.items = chartViewWindow().items;
          syncChartScrollBar();
          refreshChartWindowStatus();
          renderChart();
          propagateLinkedAxis("kline");
        }
      });
    }
  }
  return true;
}

function syncChartScrollBar() {
  const bar = els.chartScrollBar;
  const wrap = els.chartAxisScroll;
  if (!bar) return;
  const { maxStart, start, total, size } = chartViewWindow();
  const canScroll = total > size && maxStart > 0;
  if (wrap) wrap.classList.toggle("is-disabled", !canScroll && !chartState.historyLoading && !kiteHistoryMore(chartState.mode));
  bar.disabled = !canScroll;
  bar.min = "0";
  bar.max = String(Math.max(0, maxStart));
  bar.value = String(start);
  // 滑块宽度随可视比例变化（WebKit）
  const ratio = total > 0 ? Math.min(1, size / total) : 1;
  const thumbPx = Math.max(28, Math.round(48 + ratio * 72));
  bar.style.setProperty("--thumb-w", `${thumbPx}px`);
}

/** 日K可回滚到上市首日：到最左时自动向前补一段更早数据。 */
function kiteHistoryMore(mode = chartState.mode) {
  return mode === "day" && !chartState.historyExhausted;
}

async function loadOlderKline() {
  if (!code || chartState.historyLoading || chartState.historyExhausted) return;
  if (chartState.mode !== "day") return;
  const all = chartState.allItems || [];
  if (!all.length) return;
  const first = String(all[0]?.time || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(first)) {
    chartState.historyExhausted = true;
    refreshChartWindowStatus();
    return;
  }
  chartState.historyLoading = true;
  refreshChartWindowStatus();
  try {
    const endDay = shiftIsoDate(first, -1);
    const qs = new URLSearchParams({
      code,
      period: "day",
      adjust: klineAdjustFor(chartState.mode),
      limit: "2000",
      end: endDay || first,
    });
    const json = await api(`/api/stocks/line?${qs.toString()}`);
    const older = (json.data?.items || []).filter(
      (d) => String(d?.time || "").slice(0, 10) < first
    );
    if (!older.length) {
      if (json.data?.source) chartState.source = json.data.source;
      if (json.data && json.data.full_history) chartState.historyExhausted = true;
    } else {
      const seen = new Set(older.map((d) => String(d?.time || "").slice(0, 10)));
      const merged = [...older, ...all.filter((d) => !seen.has(String(d?.time || "").slice(0, 10)))];
      const keepSize = Number(chartState.viewSize) || 90;
      chartState.allItems = merged;
      chartState.viewStart = older.length;
      chartState.viewSize = keepSize;
      chartState.items = chartViewWindow().items;
      if (json.data?.source) chartState.source = json.data.source;
      if (json.data && json.data.full_history) chartState.historyExhausted = true;
    }
  } catch {
    /* 到最左加载失败就停住，不打扰当前视图 */
  } finally {
    chartState.historyLoading = false;
    syncChartScrollBar();
    if (chartState.allItems.length) {
      refreshChartWindowStatus();
      renderChart();
      propagateLinkedAxis("kline");
    }
  }
}

function resetChartViewport(allItems, modeConf) {
  chartState.allItems = Array.isArray(allItems) ? allItems : [];
  chartState.historyExhausted = chartState.mode !== "day" ? true : false;
  chartState._pendingFullHistory = null;
  chartState.historyLoading = false;
  const total = chartState.allItems.length;
  let viewSize = Number(modeConf?.viewSize);
  if (!Number.isFinite(viewSize) || viewSize <= 0) {
    viewSize = total;
  }
  chartState.viewSize = viewSize;
  chartState.viewStart = Math.max(0, total - (viewSize > 0 && viewSize < total ? viewSize : total));
  chartState.items = chartViewWindow().items;
  syncChartScrollBar();
}

let linkedAxisLock = false;

function itemAxisDate(d) {
  const s = String(d?.time || "").trim();
  if (s.length >= 10) return s.slice(0, 10);
  return s;
}

function visibleAxisRange(items) {
  if (!Array.isArray(items) || !items.length) return null;
  const start = itemAxisDate(items[0]);
  const end = itemAxisDate(items[items.length - 1]);
  if (!start || !end) return null;
  return start <= end ? { start, end } : { start: end, end: start };
}

function viewportFromAxisRange(allItems, range) {
  if (!Array.isArray(allItems) || !allItems.length || !range) return null;
  const { start, end } = range;
  let lo = 0;
  let hi = allItems.length - 1;
  while (lo < allItems.length && itemAxisDate(allItems[lo]) < start) lo += 1;
  while (hi >= lo && itemAxisDate(allItems[hi]) > end) hi -= 1;
  if (hi < lo) return null;
  return { viewStart: lo, viewSize: hi - lo + 1 };
}

function klineJoinsLinkedAxis() {
  return !isMinuteKline(chartState.mode);
}

function applyLinkedRangeToKline(range) {
  const vp = viewportFromAxisRange(chartState.allItems, range);
  if (!vp) return;
  chartState.viewStart = vp.viewStart;
  chartState.viewSize = vp.viewSize;
  chartState.items = chartViewWindow().items;
  syncChartScrollBar();
  if (chartState.allItems.length) refreshChartWindowStatus();
  renderChart();
}

function applyLinkedRangeToPe(range) {
  const vp = viewportFromAxisRange(peState.allItems, range);
  if (!vp) return;
  peState.viewStart = vp.viewStart;
  peState.viewSize = vp.viewSize;
  peState.items = peViewWindow().items;
  syncPeScrollBar();
  hidePeHoverCard();
  if (!peState.allItems.length) {
    renderPeChart();
    return;
  }
  const hasValue = hasPeSeriesData(peState.items);
  if (!hasValue) setPeStatus(peEmptyHint(), { empty: true });
  else {
    setPeStatus("");
    refreshPeWindowStatus();
  }
  renderPeChart();
}

function applyLinkedRangeToFundflow(range) {
  const vp = viewportFromAxisRange(fundflowState.allItems, range);
  if (!vp) return;
  fundflowState.viewStart = vp.viewStart;
  fundflowState.viewSize = vp.viewSize;
  fundflowState.items = fundflowViewWindow().items;
}

function applyLinkedRangeToMargin(range) {
  const vp = viewportFromAxisRange(marginState.allItems, range);
  if (!vp) return;
  marginState.viewStart = vp.viewStart;
  marginState.viewSize = vp.viewSize;
  marginState.items = marginViewWindow().items;
}

function propagateLinkedAxis(source) {
  if (linkedAxisLock) return;
  if (source === "kline" && !klineJoinsLinkedAxis()) return;
  const items =
    source === "kline"
      ? chartState.items
      : source === "pe"
        ? peState.items
        : source === "fundflow"
          ? fundflowState.items
          : marginState.items;
  const range = visibleAxisRange(items);
  if (!range) return;
  linkedAxisLock = true;
  try {
    if (source !== "kline" && klineJoinsLinkedAxis()) applyLinkedRangeToKline(range);
    if (source !== "pe") applyLinkedRangeToPe(range);
    if (source !== "fundflow") applyLinkedRangeToFundflow(range);
    if (source !== "margin") applyLinkedRangeToMargin(range);
  } finally {
    linkedAxisLock = false;
  }
}

function chartLayout(
  w,
  h,
  {
    pctAxis = false,
    compact = false,
    combo = false,
    fundflow = false,
    ticksCombo = false,
    minPriceH,
    minVolH,
    padLeft = 52,
  } = {},
) {
  const pad = {
    top: 8,
    right: pctAxis ? 52 : 8,
    bottom: compact ? 20 : 22,
    left: padLeft,
  };
  const innerW = Math.max(10, w - pad.left - pad.right);
  const innerH = Math.max(10, h - pad.top - pad.bottom);
  if (ticksCombo) {
    const gap = 8;
    const volH = Math.max(28, Math.floor(innerH * 0.12));
    const bdH = Math.max(64, Math.floor(innerH * 0.22));
    const priceH = Math.max(90, innerH - volH - bdH - gap * 2);
    let y = pad.top;
    const price = { x: pad.left, y, w: innerW, h: priceH };
    y += priceH + gap;
    const volume = { x: pad.left, y, w: innerW, h: volH };
    y += volH + gap;
    const bigDeal = { x: pad.left, y, w: innerW, h: bdH };
    return { pad, price, volume, bigDeal };
  }
  if (!combo) {
    const volFloor = Number.isFinite(minVolH) ? minVolH : 36;
    const priceFloor = Number.isFinite(minPriceH) ? minPriceH : 100;
    const volH = Math.max(volFloor, Math.floor(innerH * 0.16));
    const gap = 10;
    const priceH = Math.max(priceFloor, innerH - volH - gap);
    return {
      pad,
      price: { x: pad.left, y: pad.top, w: innerW, h: priceH },
      volume: {
        x: pad.left,
        y: pad.top + priceH + gap,
        w: innerW,
        h: volH,
      },
    };
  }
  const gap = 8;
  const volH = Math.max(32, Math.floor(innerH * 0.12));
  const peH = fundflow
    ? Math.max(80, Math.floor(innerH * 0.3))
    : Math.max(72, Math.floor(innerH * 0.24));
  const priceH = Math.max(110, innerH - volH - peH - gap * 2);
  let y = pad.top;
  const price = { x: pad.left, y, w: innerW, h: priceH };
  y += priceH + gap;
  const volume = { x: pad.left, y, w: innerW, h: volH };
  y += volH + gap;
  const pe = { x: pad.left, y, w: innerW, h: peH };
  return { pad, price, volume, pe };
}

function alignMetricsToKline(klineItems, metricItems) {
  const map = new Map();
  for (const d of metricItems || []) {
    const key = itemAxisDate(d);
    if (key) map.set(key, d);
  }
  return (klineItems || []).map((d) => {
    const hit = map.get(itemAxisDate(d));
    return hit ? { ...hit, time: d.time } : { time: d.time };
  });
}

const FUND_FLOW_AGG_FIELDS = ["main_net", "small_net", "mid_net", "big_net", "super_net"];

function parseAxisDate(str) {
  const key = itemAxisDate({ time: str });
  if (!key || key.length < 10) return null;
  const [y, m, d] = key.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

function formatAxisDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function weekStartFromEnd(endStr) {
  const end = parseAxisDate(endStr);
  if (!end) return endStr;
  const day = end.getDay();
  const monday = new Date(end);
  monday.setDate(end.getDate() - (day === 0 ? 6 : day - 1));
  return formatAxisDate(monday);
}

function sumFundflowRows(rows) {
  const out = {};
  for (const field of FUND_FLOW_AGG_FIELDS) {
    let sum = 0;
    let has = false;
    for (const row of rows) {
      const v = Number(row?.[field]);
      if (Number.isFinite(v)) {
        sum += v;
        has = true;
      }
    }
    out[field] = has ? sum : null;
  }
  return out;
}

function alignFundflowToKline(klineItems, flowItems, mode = chartState.mode) {
  const flows = Array.isArray(flowItems) ? flowItems : [];
  const items = Array.isArray(klineItems) ? klineItems : [];
  if (!items.length) return [];
  if (!flows.length) return items.map((d) => ({ time: d.time }));
  if (mode === "day") return alignMetricsToKline(items, flows);

  if (mode === "week") {
    return items.map((k) => {
      const end = itemAxisDate(k);
      if (!end) return { time: k.time };
      const start = weekStartFromEnd(end);
      const bucket = flows.filter((f) => {
        const fd = itemAxisDate(f);
        return fd && fd >= start && fd <= end;
      });
      if (!bucket.length) return { time: k.time };
      return { time: k.time, ...sumFundflowRows(bucket) };
    });
  }

  if (mode === "month") {
    return items.map((k) => {
      const ym = itemAxisDate(k)?.slice(0, 7);
      if (!ym) return { time: k.time };
      const bucket = flows.filter((f) => itemAxisDate(f)?.slice(0, 7) === ym);
      if (!bucket.length) return { time: k.time };
      return { time: k.time, ...sumFundflowRows(bucket) };
    });
  }

  return alignMetricsToKline(items, flows);
}

function metricValueAtTime(allItems, getValue, time) {
  const key = itemAxisDate({ time });
  if (!key || !Array.isArray(allItems)) return null;
  for (let i = allItems.length - 1; i >= 0; i -= 1) {
    if (itemAxisDate(allItems[i]) === key) return getValue(allItems[i]);
  }
  return null;
}

/** 取 1/2/5×10^n 漂亮步长 */
function niceNum(range, round) {
  const r = Math.abs(Number(range)) || 1;
  const exp = Math.floor(Math.log10(r));
  const frac = r / 10 ** exp;
  let nice;
  if (round) {
    if (frac < 1.5) nice = 1;
    else if (frac < 3) nice = 2;
    else if (frac < 7) nice = 5;
    else nice = 10;
  } else if (frac <= 1) nice = 1;
  else if (frac <= 2) nice = 2;
  else if (frac <= 5) nice = 5;
  else nice = 10;
  return nice * 10 ** exp;
}

function roundToStep(value, step) {
  if (!Number.isFinite(value) || !Number.isFinite(step) || step <= 0) return value;
  const decimals = Math.min(8, Math.max(0, Math.ceil(-Math.log10(step) + 1)));
  const n = Math.round(value / step) * step;
  return Number(n.toFixed(decimals));
}

function fmtAxisPrice(value, step) {
  if (!Number.isFinite(value)) return "-";
  let digits = 2;
  if (Number.isFinite(step) && step > 0) {
    if (step >= 1) digits = Math.abs(step % 1) < 1e-8 ? 0 : 2;
    else if (step >= 0.1) digits = 2;
    else if (step >= 0.01) digits = 2;
    else if (step >= 0.001) digits = 3;
    else digits = 4;
  }
  return value.toFixed(digits);
}

/**
 * 价格纵轴：视窗贴合真实高低（少留白），刻度取落在视窗内的漂亮数。
 * 避免为对齐整数价把范围撑大，否则波动会被压扁。
 * center 有值时（分时昨收）仅做上下对称，仍尽量贴合实际波幅。
 */
function buildPriceScale(
  dataMin,
  dataMax,
  { tickCount = 5, padRatio = 0.02, center = null } = {}
) {
  let lo = Number(dataMin);
  let hi = Number(dataMax);
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
    return { min: 0, max: 1, ticks: [0, 0.25, 0.5, 0.75, 1], step: 0.25 };
  }
  if (hi < lo) {
    const t = lo;
    lo = hi;
    hi = t;
  }

  if (Number.isFinite(center)) {
    // 只按实际偏离昨收的幅度对称，最小约 0.15% 防止完全横盘时高度为 0
    const raw = Math.max(hi - center, center - lo);
    const floor = Math.max(Math.abs(center) * 0.0015, 0.01);
    const span = Math.max(raw, floor);
    lo = center - span;
    hi = center + span;
  }

  if (hi <= lo) {
    const d = Math.max(Math.abs(hi) * 0.005, 0.02);
    lo -= d;
    hi += d;
  }

  // 少量边距即可，过大只会让 K 线/分时显得更「平」
  const pad = Math.max((hi - lo) * padRatio, 0.005);
  lo -= pad;
  hi += pad;

  const target = Math.max(4, Math.min(7, tickCount));
  // round=false：倾向更小步长，少把视窗撑开
  let step = niceNum((hi - lo) / Math.max(1, target - 1), false);
  if (step < 0.01) step = 0.01;

  const ticks = [];
  const startI = Math.ceil(lo / step - 1e-9);
  const endI = Math.floor(hi / step + 1e-9);
  for (let i = startI; i <= endI; i += 1) {
    const v = roundToStep(i * step, step);
    if (v >= lo - step * 1e-6 && v <= hi + step * 1e-6) ticks.push(v);
  }

  // 刻度过密则加大步长，但仍不扩张 min/max
  let guard = 0;
  while (ticks.length > 8 && guard < 6) {
    guard += 1;
    step = niceNum(step * 1.8, false);
    if (step < 0.01) step = 0.01;
    ticks.length = 0;
    const a = Math.ceil(lo / step - 1e-9);
    const b = Math.floor(hi / step + 1e-9);
    for (let i = a; i <= b; i += 1) {
      const v = roundToStep(i * step, step);
      if (v >= lo - step * 1e-6 && v <= hi + step * 1e-6) ticks.push(v);
    }
  }

  // 至少两端有可读刻度：不足时补视窗边界（按步长精度格式化）
  if (ticks.length === 0) {
    ticks.push(roundToStep(lo, step), roundToStep(hi, step));
  } else if (ticks.length === 1) {
    if (Math.abs(ticks[0] - lo) > Math.abs(ticks[0] - hi)) ticks.unshift(roundToStep(lo, step));
    else ticks.push(roundToStep(hi, step));
  }

  return {
    min: lo,
    max: hi,
    ticks,
    step,
  };
}

function priceScaleTickCount(priceH) {
  return Math.max(4, Math.min(7, Math.round(Number(priceH) / 42) || 5));
}

function drawGrid(ctx, rect, yTicks, xTicks, colors) {
  ctx.save();
  ctx.strokeStyle = colors.grid;
  ctx.lineWidth = 1;
  for (const y of yTicks) {
    ctx.beginPath();
    ctx.moveTo(rect.x, y);
    ctx.lineTo(rect.x + rect.w, y);
    ctx.stroke();
  }
  for (const x of xTicks) {
    ctx.beginPath();
    ctx.moveTo(x, rect.y);
    ctx.lineTo(x, rect.y + rect.h);
    ctx.stroke();
  }
  ctx.restore();
}

/** A 股分时横轴：开盘竞价 09:15 → 盘后 15:30，午休压缩不占宽度。 */
const SESSION_SEGMENTS = [
  { start: 9 * 60 + 15, end: 9 * 60 + 25 },
  { start: 9 * 60 + 30, end: 11 * 60 + 30 },
  { start: 13 * 60, end: 15 * 60 },
  { start: 15 * 60 + 5, end: 15 * 60 + 30 },
];

/** 竞价 | 连续交易 | 盘后 */
const SESSION_PHASE_BREAKS = [9 * 60 + 30, 15 * 60];

const SESSION_X_LABELS = [
  { label: "09:15", minutes: 9 * 60 + 15, align: "left" },
  { label: "10:30", minutes: 10 * 60 + 30, align: "center" },
  { label: "11:30", minutes: 11 * 60 + 30, align: "center" },
  { label: "14:00", minutes: 14 * 60, align: "center" },
  { label: "15:00", minutes: 15 * 60, align: "center" },
  { label: "15:30", minutes: 15 * 60 + 30, align: "right" },
];

function sessionDuration() {
  return SESSION_SEGMENTS.reduce((sum, seg) => sum + (seg.end - seg.start), 0);
}

function parseClockMinutes(value) {
  const s = String(value || "");
  const m = s.match(/(\d{1,2}):(\d{2})(?::(\d{2}(?:\.\d+)?))?/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]) + Number(m[3] || 0) / 60;
}

function sessionOffset(minutes) {
  if (!Number.isFinite(minutes)) return null;
  let acc = 0;
  for (const seg of SESSION_SEGMENTS) {
    if (minutes <= seg.start) return acc;
    if (minutes <= seg.end) return acc + (minutes - seg.start);
    acc += seg.end - seg.start;
  }
  return acc;
}

function sessionOffsetAtX(x, layout, sessionRange = null) {
  const start = sessionRange?.start ?? 0;
  const end = sessionRange?.end ?? sessionDuration();
  const span = Math.max(TICKS_SESSION_MIN_SPAN, end - start);
  const t = (x - layout.price.x) / Math.max(1e-9, layout.price.w);
  return start + Math.min(1, Math.max(0, t)) * span;
}

function snapOffsetToSecond(off, sessionRange = null) {
  const start = sessionRange?.start ?? 0;
  const end = sessionRange?.end ?? sessionDuration();
  const sec = 1 / 60;
  let snapped = Math.floor(off / sec + 1e-6) * sec;
  if (snapped < start) snapped = start;
  if (snapped > end) snapped = Math.max(start, Math.floor(end / sec + 1e-6) * sec);
  return snapped;
}

function clockSecondAtX(x, layout, sessionRange = null) {
  const off = snapOffsetToSecond(sessionOffsetAtX(x, layout, sessionRange), sessionRange);
  return formatClockMinutes(sessionOffsetToClock(off));
}

const ticksEventSecCache = { key: "", secs: [] };

function ticksOrDealEventSeconds() {
  const ticks = ticksState.allItems || [];
  const deals = bigDealChartState.items || [];
  const lastTick = ticks[ticks.length - 1];
  const lastDeal = deals[deals.length - 1];
  const key = [
    ticks.length,
    lastTick?.time || "",
    lastTick?.price ?? "",
    deals.length,
    lastDeal?.time || "",
    lastDeal?.event_id || "",
  ].join(":");
  if (key === ticksEventSecCache.key) return ticksEventSecCache.secs;
  const seen = new Set();
  const secs = [];
  const add = (time) => {
    const sec = timeToSec(time);
    if (sec == null) return;
    const stamp = Math.round(sec * 1000) / 1000;
    if (seen.has(stamp)) return;
    seen.add(stamp);
    secs.push(stamp);
  };
  for (const row of ticks) add(row.time);
  for (const row of deals) add(row.time);
  secs.sort((a, b) => a - b);
  ticksEventSecCache.key = key;
  ticksEventSecCache.secs = secs;
  return secs;
}

function nearestEventSec(targetSec, events) {
  if (!events.length) return null;
  let lo = 0;
  let hi = events.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (events[mid] < targetSec) lo = mid + 1;
    else hi = mid;
  }
  let best = lo;
  if (lo > 0 && Math.abs(events[lo - 1] - targetSec) <= Math.abs(events[lo] - targetSec)) best = lo - 1;
  return events[best];
}

function eventClockAtX(x, layout, sessionRange = null) {
  const raw = clockSecondAtX(x, layout, sessionRange);
  const events = ticksOrDealEventSeconds();
  const target = timeToSec(raw);
  if (target == null || !events.length) return raw;
  const nearest = nearestEventSec(target, events);
  if (nearest == null) return raw;
  return formatClockMinutes(nearest / 60);
}

function sessionSecondKey(clock) {
  const mins = parseClockMinutes(clock);
  if (mins == null) return null;
  return Math.round(mins * 60);
}

function sessionXAt(minutes, layout) {
  const off = sessionOffset(minutes);
  const total = sessionDuration() || 1;
  const ratio = off == null ? 0 : Math.min(1, Math.max(0, off / total));
  return layout.price.x + ratio * layout.price.w;
}

function sessionXAtInRange(minutes, layout, sessionRange = null) {
  if (!sessionRange) return sessionXAt(minutes, layout);
  const off = sessionOffset(minutes);
  if (off == null) return layout.price.x;
  return sessionXFromOffset(off, layout, sessionRange);
}

function sessionXFromOffset(off, layout, sessionRange = null) {
  const start = sessionRange?.start ?? 0;
  const end = sessionRange?.end ?? sessionDuration();
  const len = Math.max(TICKS_SESSION_MIN_SPAN, end - start);
  const ratio = (off - start) / len;
  return layout.price.x + Math.min(1, Math.max(0, ratio)) * layout.price.w;
}

function drawSessionPhaseDividers(ctx, layout, colors, sessionRange) {
  const top = layout.price.y;
  const bottom = ticksChartBottomY(layout);
  if (bottom <= top || layout.price.w <= 0) return;
  const visStart = sessionRange?.start ?? 0;
  const visEnd = sessionRange?.end ?? sessionDuration();
  ctx.save();
  ctx.strokeStyle = colors.ref || "rgba(132, 148, 168, 0.7)";
  ctx.lineWidth = 1;
  for (const minutes of SESSION_PHASE_BREAKS) {
    const off = sessionOffset(minutes);
    if (off == null || off <= visStart + 1e-6 || off >= visEnd - 1e-6) continue;
    const x = Math.round(sessionXFromOffset(off, layout, sessionRange)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
    ctx.stroke();
  }
  ctx.restore();
}

function sessionOffsetToClock(sessionOff) {
  if (!Number.isFinite(sessionOff)) return null;
  let acc = 0;
  for (const seg of SESSION_SEGMENTS) {
    const len = seg.end - seg.start;
    if (acc + len >= sessionOff - 1e-9) {
      return seg.start + (sessionOff - acc);
    }
    acc += len;
  }
  return SESSION_SEGMENTS[SESSION_SEGMENTS.length - 1].end;
}

function formatClockMinutes(minutes) {
  if (!Number.isFinite(minutes)) return "";
  const totalSec = Math.max(0, Math.round(minutes * 60));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function snapSessionAxisStep(rawMinutes) {
  const rawSec = Math.max(TICKS_SESSION_MIN_SPAN * 60, rawMinutes * 60);
  const secSteps = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600];
  for (const sec of secSteps) {
    if (sec >= rawSec - 1e-9) return sec / 60;
  }
  return rawMinutes;
}

function buildSessionAxisTicks(sessionRange, plotWidthPx) {
  const full = sessionDuration();
  const start = sessionRange?.start ?? 0;
  const end = sessionRange?.end ?? full;
  const span = Math.max(TICKS_SESSION_MIN_SPAN, end - start);
  const maxLabels = Math.max(2, Math.floor(Math.max(120, plotWidthPx) / 54));
  const step = snapSessionAxisStep(span / maxLabels);
  const ticks = [];
  let off = Math.ceil(start / step - 1e-9) * step;
  for (let guard = 0; off <= end + step * 0.001 && guard < 512; off += step, guard += 1) {
    const clock = sessionOffsetToClock(off);
    if (clock == null) continue;
    ticks.push({
      minutes: clock,
      sessionOff: off,
      label: formatClockMinutes(clock),
      align: off <= start + step * 0.51 ? "left" : off >= end - step * 0.51 ? "right" : "center",
    });
  }
  if (!ticks.length) {
    ticks.push({
      minutes: sessionOffsetToClock(start),
      sessionOff: start,
      label: formatClockMinutes(sessionOffsetToClock(start)),
      align: "left",
    });
  }
  return ticks;
}

function sessionAxisXTicks(layout, sessionRange) {
  return buildSessionAxisTicks(sessionRange, layout.price.w).map((tick) =>
    sessionXAtInRange(tick.minutes, layout, sessionRange),
  );
}

function drawSessionAxisTicks(ctx, layout, colors, sessionRange, targetPane) {
  const pane = targetPane || layout.volume;
  if (!pane) return;
  const ticks = buildSessionAxisTicks(sessionRange, layout.price.w);
  ctx.save();
  ctx.font = '11px "JetBrains Mono", Consolas, monospace';
  ctx.fillStyle = colors.muted;
  ctx.textBaseline = "top";
  for (const tick of ticks) {
    ctx.textAlign = tick.align || "center";
    ctx.fillText(
      tick.label,
      sessionXAtInRange(tick.minutes, layout, sessionRange),
      pane.y + pane.h + 6,
    );
  }
  ctx.restore();
}

function filterItemsBySessionRange(items, sessionRange) {
  if (!sessionRange) return items || [];
  return (items || []).filter((item) => {
    const off = sessionOffset(parseClockMinutes(item?.time));
    return off != null && off >= sessionRange.start - 1e-9 && off <= sessionRange.end + 1e-9;
  });
}

function ticksEffectiveSessionRange() {
  if (ticksState.sessionView) {
    const start = Math.max(0, Number(ticksState.sessionView.start) || 0);
    const end = Math.min(sessionDuration(), Number(ticksState.sessionView.end) || sessionDuration());
    if (end - start >= TICKS_SESSION_MIN_SPAN) return { start, end };
  }
  return null;
}

function ticksSessionViewWindow() {
  const full = sessionDuration();
  const range = ticksEffectiveSessionRange();
  const span = range ? Math.max(TICKS_SESSION_MIN_SPAN, range.end - range.start) : full;
  const maxStart = Math.max(0, full - span);
  const start = range ? Math.min(Math.max(0, range.start), maxStart) : 0;
  return {
    full,
    span,
    maxStart,
    start,
    end: start + span,
    zoomed: Boolean(range),
  };
}

function ticksPlotItems() {
  const all = ticksState.allItems || [];
  const range = ticksEffectiveSessionRange();
  if (!range) return all;
  return filterItemsBySessionRange(all, range);
}

function zoomTicksSessionView(anchorRatio, factor, { render = true } = {}) {
  const full = sessionDuration();
  const cur = ticksEffectiveSessionRange() || { start: 0, end: full };
  const span = Math.max(TICKS_SESSION_MIN_SPAN, cur.end - cur.start);
  const ratio = Math.min(1, Math.max(0, Number(anchorRatio) || 0.5));
  const anchor = cur.start + span * ratio;
  // 与 K 线/滚轮约定一致：factor>1 显示更多（缩小），factor<1 放大；用 span*factor，勿对 factor 做 max(1.05, …)
  const f = Math.min(6, Math.max(0.18, Number(factor) || 1));
  let nextSpan = span * f;
  nextSpan = Math.max(TICKS_SESSION_MIN_SPAN, Math.min(full, nextSpan));
  let start = anchor - ratio * nextSpan;
  let end = start + nextSpan;
  if (start < 0) {
    start = 0;
    end = nextSpan;
  }
  if (end > full) {
    end = full;
    start = Math.max(0, full - nextSpan);
  }
  const atFull = start <= 1e-6 && end >= full - 1e-6;
  if (
    !atFull &&
    Math.abs(start - cur.start) < 1e-6 &&
    Math.abs(end - cur.end) < 1e-6 &&
    Math.abs(nextSpan - span) < 1e-6
  ) {
    return false;
  }
  ticksState.sessionView = atFull ? null : { start, end };
  syncTicksChartScrollBar();
  refreshTicksChartWindowStatus();
  if (render) renderTicksChart();
  return true;
}

function panTicksSessionByPixels(dx, canvasWidth) {
  const win = ticksSessionViewWindow();
  if (win.maxStart <= 0 && !win.zoomed) return false;
  const layout = chartLayout(canvasWidth, 300, ticksLayoutOptions({ pctAxis: false }));
  const span = win.span;
  const pxPerUnit = layout.price.w / Math.max(TICKS_SESSION_MIN_SPAN, span);
  if (pxPerUnit <= 0) return false;
  const delta = -dx / pxPerUnit;
  if (!Number.isFinite(delta) || Math.abs(delta) < 1e-6) return false;
  let start = win.start + delta;
  let end = start + span;
  if (start < 0) {
    start = 0;
    end = span;
  }
  if (end > win.full) {
    end = win.full;
    start = Math.max(0, win.full - span);
  }
  ticksState.sessionView = start <= 1e-6 && end >= win.full - 1e-6 ? null : { start, end };
  syncTicksChartScrollBar();
  refreshTicksChartWindowStatus();
  renderTicksChart();
  return true;
}

function setTicksChartSessionStart(nextStart, { render = true, hoverIndex = null } = {}) {
  const win = ticksSessionViewWindow();
  const start = Math.min(Math.max(0, Number(nextStart) || 0), win.maxStart);
  const end = start + win.span;
  const prev = ticksEffectiveSessionRange() || { start: 0, end: win.full };
  if (Math.abs(start - prev.start) < 1e-6) {
    syncTicksChartScrollBar();
    if (render) renderTicksChart(hoverIndex);
    return start;
  }
  ticksState.sessionView = start <= 1e-6 && end >= win.full - 1e-6 ? null : { start, end };
  syncTicksChartScrollBar();
  refreshTicksChartWindowStatus();
  if (render) renderTicksChart(hoverIndex);
  return start;
}

function cnNowParts(date = new Date()) {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const map = {};
  for (const part of fmt.formatToParts(date)) {
    if (part.type !== "literal") map[part.type] = part.value;
  }
  const weekdayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const weekday = weekdayMap[map.weekday] ?? 0;
  const minutes = Number(map.hour) * 60 + Number(map.minute) + Number(map.second || 0) / 60;
  return {
    weekday,
    minutes,
    dateStr: `${map.year}-${map.month}-${map.day}`,
    clockStr: `${map.hour}:${map.minute}:${map.second || "00"}`,
  };
}

function cnMarketPhase() {
  const { weekday, minutes } = cnNowParts();
  if (weekday === 0 || weekday === 6) return "closed";
  if (
    (minutes >= 9 * 60 + 15 && minutes < 9 * 60 + 25) ||
    (minutes >= 9 * 60 + 30 && minutes < 11 * 60 + 30) ||
    (minutes >= 13 * 60 && minutes < 15 * 60) ||
    (minutes >= 15 * 60 + 5 && minutes < 15 * 60 + 31)
  ) {
    return "live";
  }
  if (minutes >= 11 * 60 + 30 && minutes < 13 * 60) return "lunch";
  return "closed";
}

function drawSessionTimeLabels(ctx, layout, colors, sessionRange = null, targetPane = null) {
  const pane = targetPane || layout.volume;
  if (!pane) return;
  ctx.save();
  ctx.font = '11px "JetBrains Mono", Consolas, monospace';
  ctx.fillStyle = colors.muted;
  ctx.textBaseline = "top";
  const labels = sessionRange
    ? SESSION_X_LABELS.filter((item) => {
        const off = sessionOffset(item.minutes);
        return off != null && off >= sessionRange.start && off <= sessionRange.end;
      })
    : SESSION_X_LABELS;
  for (const item of labels) {
    ctx.textAlign = item.align || "center";
    ctx.fillText(item.label, sessionXAtInRange(item.minutes, layout, sessionRange), pane.y + pane.h + 6);
  }
  ctx.restore();
}

function ticksChartBottomY(layout) {
  if (layout?.bigDeal) return layout.bigDeal.y + layout.bigDeal.h;
  return layout.volume.y + layout.volume.h;
}

function ticksLayoutOptions(extra = {}) {
  return {
    pctAxis: Number.isFinite(ticksState.preClose) && ticksState.preClose,
    compact: true,
    ticksCombo: true,
    ...extra,
  };
}

function bigDealEventType(row) {
  const side = String(row?.side || "").toLowerCase();
  let agg = String(row?.aggressor || "").toLowerCase();
  if (!agg) {
    const label = String(row?.aggressor_label || "");
    if (label.includes("主")) agg = "active";
    else if (label.includes("被")) agg = "passive";
  }
  if (agg === "active" && side === "buy") return "active_buy";
  if (agg === "active" && side === "sell") return "active_sell";
  if (agg === "passive" && side === "buy") return "passive_buy";
  if (agg === "passive" && side === "sell") return "passive_sell";
  const name = String(row?.event_name || "");
  if (name.includes("主动买")) return "active_buy";
  if (name.includes("主动卖")) return "active_sell";
  if (name.includes("被动买")) return "passive_buy";
  if (name.includes("被动卖")) return "passive_sell";
  return null;
}

function filterBigDealsInSessionRange(items, sessionRange) {
  if (!sessionRange) return items || [];
  return (items || []).filter((row) => {
    const off = sessionOffset(parseClockMinutes(row?.time));
    return off != null && off >= sessionRange.start && off <= sessionRange.end;
  });
}

function layoutBigDealBarSlots(items, layout, sessionRange) {
  const pane = layout.bigDeal;
  if (!pane) return [];
  const visible = filterBigDealsInSessionRange(items, sessionRange);
  const seconds = new Map();
  for (const row of visible) {
    const type = bigDealEventType(row);
    if (!type || !BIG_DEAL_BAR_TYPES[type]) continue;
    const amount = Number(row.amount);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    const time = String(row.time || "");
    const clock = tickClockSecond(time);
    const mins = parseClockMinutes(clock || time);
    const off = sessionOffset(mins);
    if (!clock || off == null) continue;
    let bucket = seconds.get(clock);
    if (!bucket) {
      bucket = { clock, mins, off, types: { active_buy: [], passive_buy: [], active_sell: [], passive_sell: [] } };
      seconds.set(clock, bucket);
    }
    bucket.types[type].push({
      row,
      type,
      amount,
      eventId: String(row.event_id || `${time}|${type}|${amount}|${row.volume || 0}`),
      time,
      clock,
      mins,
      off,
    });
  }
  if (!seconds.size) return [];

  const span = sessionRange
    ? Math.max(TICKS_SESSION_MIN_SPAN, sessionRange.end - sessionRange.start)
    : sessionDuration() || 1;
  const pxPerSec = pane.w / Math.max(1, span * 60);
  const clusterW = Math.max(4, Math.min(pxPerSec * 0.88, 40));
  const innerGap = clusterW >= 12 ? 1 : 0;
  const barW = Math.max(1, (clusterW - innerGap * 3) / 4);

  const slots = [];
  const buckets = [...seconds.values()].sort((a, b) => a.off - b.off || a.clock.localeCompare(b.clock));
  for (const bucket of buckets) {
    const center = sessionXAtInRange(bucket.mins, layout, sessionRange);
    const left = center - clusterW / 2;
    BIG_DEAL_COLUMNS.forEach((type, col) => {
      const rows = bucket.types[type] || [];
      if (!rows.length) return;
      rows.sort(
        (a, b) =>
          a.off - b.off ||
          String(a.time).localeCompare(String(b.time)) ||
          String(a.eventId).localeCompare(String(b.eventId)),
      );
      const x = left + col * (barW + innerGap) + barW / 2;
      const total = rows.reduce((sum, entry) => sum + entry.amount, 0);
      let acc = 0;
      for (const entry of rows) {
        slots.push({
          ...entry,
          x,
          barW,
          stackFrom: acc,
          stackTo: acc + entry.amount,
          columnTotal: total,
          stacked: rows.length > 1,
        });
        acc += entry.amount;
      }
    });
  }
  return slots;
}

function bigDealSlotIsBuy(type) {
  return type === "active_buy" || type === "passive_buy";
}

function bigDealBarRect(slot, pane, maxAmt) {
  const halfH = pane.h / 2;
  const yZero = pane.y + halfH;
  const scale = halfH / Math.max(maxAmt, 1);
  const from = Math.min(halfH, Math.max(0, (Number(slot.stackFrom) || 0) * scale));
  const to = Math.min(halfH, Math.max(from + 1, (Number(slot.stackTo) || Number(slot.amount) || 0) * scale));
  const h = Math.max(1, to - from);
  const barW = slot.barW;
  const x = slot.x - barW / 2;
  if (bigDealSlotIsBuy(slot.type)) {
    return { x, y: yZero - to, w: barW, h, yZero };
  }
  return { x, y: yZero + from, w: barW, h, yZero };
}

function bigDealColumnTotals(slots) {
  const seen = new Set();
  const totals = [];
  for (const slot of slots || []) {
    const key = `${slot.clock || ""}|${slot.type}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const total = Number(slot.columnTotal);
    if (Number.isFinite(total) && total > 0) totals.push(total);
  }
  return totals;
}

function bigDealAtPointer(x, y, layout, sessionRange) {
  const pane = layout.bigDeal;
  if (!pane || x < pane.x || x > pane.x + pane.w || y < pane.y || y > pane.y + pane.h) return null;
  const slots = bigDealChartState.barSlots || [];
  const yMax = Math.max(Number(bigDealChartState.yMax) || 1, 1);
  let best = null;
  let bestScore = Infinity;
  for (const slot of slots) {
    const rect = bigDealBarRect(slot, pane, yMax);
    const pad = 2;
    if (x < rect.x - pad || x > rect.x + rect.w + pad) continue;
    if (y < rect.y - pad || y > rect.y + rect.h + pad) continue;
    const inside =
      x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
    const cx = rect.x + rect.w / 2;
    const cy = rect.y + rect.h / 2;
    const score = (inside ? 0 : 400) + Math.hypot(x - cx, y - cy);
    if (score < bestScore) {
      bestScore = score;
      best = slot;
    }
  }
  return best;
}

function drawBigDealEventBars(ctx, layout, items, colors, opts = {}) {
  const pane = layout.bigDeal;
  if (!pane) return [];
  const sessionRange = opts.sessionRange || null;
  const hoverEventId = opts.hoverEventId || null;
  const hoverSecond = tickClockSecond(opts.hoverSecond || "");
  const hoverRange = opts.hoverRange || null;
  const slots = layoutBigDealBarSlots(items, layout, sessionRange);
  bigDealChartState.barSlots = slots;

  const xTicks = sessionAxisXTicks(layout, sessionRange);

  const halfH = pane.h / 2;
  const yZero = pane.y + halfH;
  bigDealChartState.yZero = yZero;

  drawPaneLabel(ctx, pane, "大单", colors);

  if (!slots.length) {
    ctx.save();
    ctx.font = '11px "JetBrains Mono", Consolas, monospace';
    ctx.fillStyle = colors.muted;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("暂无大单", pane.x + pane.w / 2, pane.y + pane.h / 2);
    ctx.restore();
    drawGrid(ctx, pane, [pane.y + halfH * 0.5, yZero, pane.y + pane.h], xTicks, colors);
    ctx.save();
    ctx.strokeStyle = colors.muted || "#8494a8";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(pane.x, yZero);
    ctx.lineTo(pane.x + pane.w, yZero);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    bigDealChartState.yMax = 1;
    return slots;
  }

  const totals = bigDealColumnTotals(slots);
  const sorted = totals.slice().sort((a, b) => a - b);
  const p95 = quantile(sorted, 0.95);
  const maxAmt = Math.max(p95 ?? sorted[sorted.length - 1] ?? 1, 1);
  bigDealChartState.yMax = maxAmt;

  const yBuyTop = pane.y;
  const ySellBottom = pane.y + pane.h;
  drawGrid(ctx, pane, [yBuyTop + halfH * 0.5, yZero, yZero + halfH * 0.5], xTicks, colors);

  ctx.save();
  ctx.strokeStyle = colors.muted || "#8494a8";
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(pane.x, yZero);
  ctx.lineTo(pane.x + pane.w, yZero);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  ctx.save();
  ctx.font = '10px "JetBrains Mono", Consolas, monospace';
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillStyle = colors.up;
  ctx.fillText(fmtWan(maxAmt), pane.x - 4, yBuyTop + 8);
  ctx.fillStyle = colors.muted;
  ctx.fillText("0", pane.x - 4, yZero);
  ctx.fillStyle = colors.down;
  ctx.fillText(fmtWan(maxAmt), pane.x - 4, ySellBottom - 8);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(pane.x, pane.y, pane.w, pane.h);
  ctx.clip();
  for (const slot of slots) {
    const rect = bigDealBarRect(slot, pane, maxAmt);
    const inHoverRange = hoverRange
      ? dealInHoverRange(slot.time, hoverRange)
      : Boolean(hoverSecond && (slot.clock || tickClockSecond(slot.time)) === hoverSecond);
    const dimmed = hoverRange || hoverSecond
      ? !inHoverRange
      : hoverEventId && hoverEventId !== slot.eventId;
    ctx.globalAlpha = dimmed ? 0.35 : 1;
    ctx.fillStyle = BIG_DEAL_BAR_TYPES[slot.type]?.color || colors.muted;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    if (slot.stacked) {
      ctx.strokeStyle = "rgba(4, 8, 14, 0.55)";
      ctx.lineWidth = 1;
      ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, Math.max(0, rect.w - 1), Math.max(0, rect.h - 1));
    }
    if (inHoverRange || hoverEventId === slot.eventId) {
      ctx.strokeStyle = colors.cross;
      ctx.lineWidth = 1;
      ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
    }
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  if (hoverEventId && !hoverSecond) {
    const hit = slots.find((slot) => slot.eventId === hoverEventId);
    if (hit) {
      const x = hit.x;
      ctx.save();
      ctx.strokeStyle = colors.cross;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(x, layout.price.y);
      ctx.lineTo(x, pane.y + pane.h);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  return slots;
}

function drawAxesLabels(ctx, layout, priceScale, items, mode, colors, { preClose = null, yFormat = null, skipTimeLabels = false } = {}) {
  const { price, volume } = layout;
  const range = priceScale.max - priceScale.min || 1;
  const ticks = Array.isArray(priceScale.ticks) ? priceScale.ticks : [];
  const yOf = (val) => price.y + ((priceScale.max - val) / range) * price.h;

  ctx.save();
  ctx.font = '11px "JetBrains Mono", Consolas, monospace';
  const compactLeftAxis = price.x < 30;
  ctx.textAlign = compactLeftAxis ? "left" : "right";
  ctx.textBaseline = "middle";
  const axisLabelX = compactLeftAxis ? price.x + 4 : price.x - 6;

  for (const val of ticks) {
    const y = yOf(val);
    if (y < price.y - 1 || y > price.y + price.h + 1) continue;
    if (Number.isFinite(preClose)) {
      if (val > preClose) ctx.fillStyle = colors.up;
      else if (val < preClose) ctx.fillStyle = colors.down;
      else ctx.fillStyle = colors.muted;
    } else {
      ctx.fillStyle = colors.muted;
    }
    ctx.fillText(yFormat ? yFormat(val, priceScale.step) : fmtAxisPrice(val, priceScale.step), axisLabelX, y);
  }

  // 分时：右侧涨跌幅刻度放在图外，避免挡住走势
  if (mode === "ticks" && Number.isFinite(preClose) && preClose) {
    ctx.textAlign = "left";
    for (const val of ticks) {
      const y = yOf(val);
      if (y < price.y - 1 || y > price.y + price.h + 1) continue;
      const pct = ((val - preClose) / preClose) * 100;
      if (pct > 0) ctx.fillStyle = colors.up;
      else if (pct < 0) ctx.fillStyle = colors.down;
      else ctx.fillStyle = colors.muted;
      const sign = pct > 0 ? "+" : "";
      ctx.fillText(`${sign}${pct.toFixed(2)}%`, price.x + price.w + 6, y);
    }
  }

  if (skipTimeLabels) {
    ctx.restore();
    return;
  }

  ctx.fillStyle = colors.muted;
  ctx.textBaseline = "top";
  const n = items.length;
  if (n > 0) {
    let idxs;
    if (isMinuteKline(mode)) {
      const breaks = dayBreakIndices(items);
      if (breaks.length >= 2) {
        idxs = breaks.length <= 5 ? breaks.slice() : [
          breaks[0],
          breaks[Math.floor(breaks.length / 2)],
          breaks[breaks.length - 1],
        ];
        if (idxs[idxs.length - 1] !== n - 1) idxs.push(n - 1);
      } else {
        idxs = [0, Math.floor((n - 1) / 2), n - 1];
      }
    } else {
      idxs = [0, Math.floor((n - 1) / 2), n - 1];
    }
    const seen = new Set();
    const plotLeft = price.x;
    const plotRight = price.x + price.w;
    for (const i of idxs) {
      if (seen.has(i)) continue;
      seen.add(i);
      const label = shortTimeLabel(items[i].time, mode);
      let x = plotLeft + ((i + 0.5) / n) * price.w;
      // 首尾标签贴边对齐，避免被 canvas 裁掉
      if (i === 0) {
        ctx.textAlign = "left";
        x = plotLeft;
      } else if (i === n - 1) {
        ctx.textAlign = "right";
        x = plotRight;
      } else {
        ctx.textAlign = "center";
        const approxHalf = Math.min(48, label.length * 3.4);
        x = Math.min(plotRight - approxHalf, Math.max(plotLeft + approxHalf, x));
      }
      ctx.fillText(label, x, volume.y + volume.h + 6);
    }
  }
  ctx.restore();
}

function paintChartFrame(ctx, w, h, colors) {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "rgba(4, 8, 14, 0.15)";
  ctx.fillRect(0, 0, w, h);
}

function drawRealtimeChart(ctx, layout, items, preClose, mode, colors, hoverIndex, opts = {}) {
  const sessionAxis = Boolean(opts.sessionAxis);
  const sessionRange = opts.sessionRange || null;
  const nowMinutes = Number.isFinite(opts.nowMinutes) ? opts.nowMinutes : null;
  const n = items.length;
  if (!n && !sessionAxis) return;

  const prices = items.map((d) => Number(d.price)).filter(Number.isFinite);
  let minP = prices.length ? Math.min(...prices) : Number.isFinite(preClose) ? preClose : 0;
  let maxP = prices.length ? Math.max(...prices) : Number.isFinite(preClose) ? preClose : 1;
  if (Number.isFinite(preClose)) {
    minP = Math.min(minP, preClose);
    maxP = Math.max(maxP, preClose);
  }
  const { price, volume } = layout;
  const plotBottom = ticksChartBottomY(layout);
  const priceScale = buildPriceScale(minP, maxP, {
    tickCount: priceScaleTickCount(price.h),
    padRatio: 0.015,
    center: Number.isFinite(preClose) ? preClose : null,
  });

  const sessionSpan = sessionRange ? Math.max(1, sessionRange.end - sessionRange.start) : sessionDuration() || 1;
  const xAt = (i) => {
    if (!sessionAxis) return price.x + ((i + 0.5) / Math.max(1, n)) * price.w;
    const mins = parseClockMinutes(items[i]?.time);
    return mins == null ? price.x : sessionXAtInRange(mins, layout, sessionRange);
  };
  const yAt = (p) =>
    price.y + ((priceScale.max - p) / (priceScale.max - priceScale.min || 1)) * price.h;

  const yTicks = (priceScale.ticks || []).map(yAt);
  const xTicks = sessionAxis
    ? sessionAxisXTicks(layout, sessionRange)
    : [0, 0.5, 1].map((t) => price.x + price.w * t);
  drawGrid(ctx, price, yTicks, xTicks, colors);
  drawGrid(ctx, volume, [volume.y, volume.y + volume.h], xTicks, colors);
  if (sessionAxis) drawSessionPhaseDividers(ctx, layout, colors, sessionRange);

  if (Number.isFinite(preClose)) {
    const y = yAt(preClose);
    ctx.save();
    ctx.strokeStyle = colors.ref;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(price.x, y);
    ctx.lineTo(price.x + price.w, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  if (n) {
    const vols = items.map((d) => Number(d.volume) || 0);
    const maxVol = Math.max(...vols, 1);
    const barW = sessionAxis
      ? Math.max(1, Math.min(4, price.w / sessionSpan))
      : Math.max(1, (price.w / n) * 0.7);
    for (let i = 0; i < n; i += 1) {
      const v = vols[i];
      const h = (v / maxVol) * volume.h;
      const x = xAt(i) - barW / 2;
      const prev = i > 0 ? Number(items[i - 1].price) : preClose;
      const cur = Number(items[i].price);
      const up = Number.isFinite(prev) ? cur >= prev : true;
      ctx.fillStyle = up ? colors.upSoft : colors.downSoft;
      ctx.fillRect(x, volume.y + volume.h - h, barW, h);
    }
    if (sessionAxis && maxVol > 0) {
      ctx.save();
      ctx.font = '10px "JetBrains Mono", Consolas, monospace';
      ctx.fillStyle = colors.muted;
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(fmtVolLots(maxVol), volume.x - 4, volume.y + 8);
      ctx.restore();
    }
  }

  if (n) {
    ctx.beginPath();
    let startedAvg = false;
    for (let i = 0; i < n; i += 1) {
      const avgRaw = items[i].avg_price;
      // 09:25 前均线为 null：必须显式跳过，不能用 Number(null)=0 画到图底
      if (avgRaw == null || avgRaw === "") continue;
      const avg = Number(avgRaw);
      if (!Number.isFinite(avg) || avg <= 0) continue;
      const x = xAt(i);
      const y = yAt(avg);
      if (!startedAvg) {
        ctx.moveTo(x, y);
        startedAvg = true;
      } else ctx.lineTo(x, y);
    }
    if (startedAvg) {
      ctx.strokeStyle = colors.avg;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    ctx.beginPath();
    let startedPrice = false;
    let firstX = null;
    let lastX = null;
    for (let i = 0; i < n; i += 1) {
      const p = Number(items[i].price);
      if (!Number.isFinite(p)) continue;
      const x = xAt(i);
      const y = yAt(p);
      if (!startedPrice) {
        ctx.moveTo(x, y);
        startedPrice = true;
        firstX = x;
      } else ctx.lineTo(x, y);
      lastX = x;
    }
    if (startedPrice) {
      ctx.strokeStyle = colors.accent;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.beginPath();
      startedPrice = false;
      for (let i = 0; i < n; i += 1) {
        const p = Number(items[i].price);
        if (!Number.isFinite(p)) continue;
        const x = xAt(i);
        const y = yAt(p);
        if (!startedPrice) {
          ctx.moveTo(x, y);
          startedPrice = true;
        } else ctx.lineTo(x, y);
      }
      ctx.lineTo(lastX, price.y + price.h);
      ctx.lineTo(firstX, price.y + price.h);
      ctx.closePath();
      const gradient = ctx.createLinearGradient(0, price.y, 0, price.y + price.h);
      gradient.addColorStop(0, "rgba(42, 212, 184, 0.18)");
      gradient.addColorStop(1, "rgba(42, 212, 184, 0)");
      ctx.fillStyle = gradient;
      ctx.fill();
    }
  }

  if (sessionAxis && nowMinutes != null) {
    const nowOff = sessionOffset(nowMinutes);
    if (
      sessionRange &&
      (nowOff == null || nowOff < sessionRange.start || nowOff > sessionRange.end)
    ) {
      /* 当前时间不在可视时段内时不画竖线 */
    } else {
    const x = sessionXAtInRange(nowMinutes, layout, sessionRange);
    ctx.save();
    ctx.strokeStyle = colors.cross;
    ctx.setLineDash([2, 4]);
    ctx.beginPath();
    ctx.moveTo(x, price.y);
    ctx.lineTo(x, plotBottom);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    }
  }

  const hoverMinutes = Number.isFinite(opts.hoverMinutes) ? Number(opts.hoverMinutes) : null;
  if (hoverMinutes != null) {
    const x = sessionXAtInRange(hoverMinutes, layout, sessionRange);
    const p = Number.isFinite(opts.hoverPrice) ? Number(opts.hoverPrice) : null;
    ctx.save();
    ctx.strokeStyle = colors.cross;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x, price.y);
    ctx.lineTo(x, plotBottom);
    ctx.stroke();
    if (p != null) {
      const y = yAt(p);
      ctx.beginPath();
      ctx.moveTo(price.x, y);
      ctx.lineTo(price.x + price.w, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = colors.accent;
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (hoverIndex != null && hoverIndex >= 0 && hoverIndex < n) {
    const x = xAt(hoverIndex);
    const p = Number(items[hoverIndex].price);
    ctx.save();
    ctx.strokeStyle = colors.cross;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x, price.y);
    ctx.lineTo(x, plotBottom);
    ctx.stroke();
    if (Number.isFinite(p)) {
      const y = yAt(p);
      ctx.beginPath();
      ctx.moveTo(price.x, y);
      ctx.lineTo(price.x + price.w, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = colors.accent;
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawAxesLabels(ctx, layout, priceScale, items, mode, colors, {
    preClose,
    skipTimeLabels: sessionAxis,
  });
  if (sessionAxis && !layout.bigDeal) drawSessionTimeLabels(ctx, layout, colors, sessionRange);
}

function drawMaLines(ctx, maVisible, yAt, xAt, n, lines = KLINE_MA_LINES) {
  for (const line of lines) {
    const vals = maVisible[line.key] || [];
    ctx.save();
    ctx.strokeStyle = line.color;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < n; i += 1) {
      const v = maPoint(vals, i);
      if (v == null) {
        started = false;
        continue;
      }
      const x = xAt(i);
      const y = yAt(v);
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
    ctx.restore();
  }
}

/** 日线段方向配色：涨红 / 跌绿 / 缓涨缓跌虚线同色 / 横盘琥珀（再标偏涨偏跌） */
function sectionDirStyle(direction, colors, bias) {
  const dir = String(direction || "");
  if (dir === "up") {
    return { stroke: colors.up || "#ff5d6c", label: "涨", dashed: false };
  }
  if (dir === "down") {
    return { stroke: colors.down || "#3dd68c", label: "跌", dashed: false };
  }
  if (dir === "slow_up") {
    return { stroke: colors.up || "#ff5d6c", label: "缓涨", dashed: true };
  }
  if (dir === "slow_down") {
    return { stroke: colors.down || "#3dd68c", label: "缓跌", dashed: true };
  }
  const b = String(bias || "");
  let label = "横";
  if (b === "up") label = "横偏涨";
  else if (b === "down") label = "横偏跌";
  return { stroke: "#c9a227", label, dashed: true };
}

/** 把线段起止日映射到当前可见 K 线窗口下标；无交集返回 null */
function sectionVisibleSpan(items, seg) {
  const n = items.length;
  if (!n || !seg) return null;
  const beg = String(seg.begin || "").slice(0, 10);
  const end = String(seg.end || "").slice(0, 10);
  if (!beg || !end) return null;
  const first = String(items[0]?.time || items[0]?.date || "").slice(0, 10);
  const last = String(items[n - 1]?.time || items[n - 1]?.date || "").slice(0, 10);
  if (!first || !last || end < first || beg > last) return null;

  let i0 = -1;
  let i1 = -1;
  for (let i = 0; i < n; i += 1) {
    const d = String(items[i]?.time || items[i]?.date || "").slice(0, 10);
    if (i0 < 0 && d >= beg) i0 = i;
    if (d <= end) i1 = i;
  }
  if (i0 < 0 || i1 < 0 || i1 < i0) return null;
  const exactBeg = String(items[i0]?.time || items[i0]?.date || "").slice(0, 10) === beg;
  const exactEnd = String(items[i1]?.time || items[i1]?.date || "").slice(0, 10) === end;
  const p0 = exactBeg && Number.isFinite(Number(seg.begin_price))
    ? Number(seg.begin_price)
    : Number(items[i0]?.close);
  const p1 = exactEnd && Number.isFinite(Number(seg.end_price))
    ? Number(seg.end_price)
    : Number(items[i1]?.close);
  return { i0, i1, p0, p1, exactBeg, exactEnd };
}

function drawSectionMarks(ctx, items, sections, xAt, yAt, priceRect, colors) {
  const segs = Array.isArray(sections) ? sections : [];
  if (!segs.length || !items.length) return;
  let labelIdx = 0;
  ctx.save();
  for (const seg of segs) {
    const span = sectionVisibleSpan(items, seg);
    if (!span) continue;
    const { i0, i1, p0, p1 } = span;
    if (![p0, p1].every(Number.isFinite)) continue;
    const flat = String(seg.direction) === "flat";
    let bias = String(seg.bias || "");
    if (flat && !bias) {
      const net = Number(seg.change_pct);
      if (Number.isFinite(net) && net > 0) bias = "up";
      else if (Number.isFinite(net) && net < 0) bias = "down";
    }
    const style = sectionDirStyle(seg.direction, colors, bias);
    const dashed = Boolean(style.dashed);
    const x0 = xAt(i0);
    const x1 = xAt(i1);
    const y0 = yAt(p0);
    const y1 = yAt(p1);

    ctx.strokeStyle = style.stroke;
    ctx.lineWidth = dashed ? 1.8 : 1.55;
    ctx.globalAlpha = 0.92;
    ctx.setLineDash(dashed ? [5, 3] : []);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    for (const [x, y] of [
      [x0, y0],
      [x1, y1],
    ]) {
      ctx.fillStyle = style.stroke;
      ctx.beginPath();
      ctx.arc(x, y, dashed ? 2.8 : 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    const spanPx = Math.abs(x1 - x0);
    const days = Math.max(1, i1 - i0);
    // 过窄只画连线；稍宽标方向；够宽再带涨跌幅/振幅
    if (spanPx < 16 && days < 2) continue;
    const pct =
      flat && Number.isFinite(Number(seg.amplitude_pct))
        ? Number(seg.amplitude_pct)
        : Number(seg.change_pct);
    let text = style.label;
    if (spanPx >= 30 && Number.isFinite(pct)) {
      const sign = flat ? "" : pct > 0 ? "+" : "";
      text = `${style.label}${sign}${pct.toFixed(1)}%`;
    }
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    const lift = labelIdx % 2 === 0 ? -11 : 12;
    labelIdx += 1;
    const ty = Math.min(
      Math.max(my + lift, priceRect.y + 10),
      priceRect.y + priceRect.h - 10
    );
    ctx.font = 'bold 10px "IBM Plex Sans", "Noto Sans SC", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const tw = ctx.measureText(text).width;
    ctx.fillStyle = "rgba(10, 16, 24, 0.72)";
    ctx.fillRect(mx - tw / 2 - 4, ty - 7, tw + 8, 14);
    ctx.fillStyle = style.stroke;
    ctx.fillText(text, mx, ty);
  }
  ctx.restore();
}

function drawSarDots(ctx, sarItems, xAt, yAt, colors) {
  const rows = Array.isArray(sarItems) ? sarItems : [];
  if (!rows.length) return;
  for (let i = 0; i < rows.length; i += 1) {
    const sar = Number(rows[i]?.sar);
    if (!Number.isFinite(sar)) continue;
    const trend = Number(rows[i]?.trend);
    const reversal = Boolean(rows[i]?.reversal);
    const color = trend === -1 ? colors.down : colors.up;
    const x = xAt(i);
    const y = yAt(sar);
    const r = reversal ? 3.1 : 2.15;
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    if (reversal) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(x, y, r + 1.6, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

const LC_BOLL_COLORS = {
  upper: "#e07a5f",
  mid: "#2ad4b8",
  lower: "#7aa2f7",
};

function drawBollBands(ctx, bollItems, xAt, yAt) {
  const rows = Array.isArray(bollItems) ? bollItems : [];
  if (!rows.length) return;

  const strokeSeries = (key, color, width = 1.2) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < rows.length; i += 1) {
      const v = Number(rows[i]?.[key]);
      if (!Number.isFinite(v)) {
        started = false;
        continue;
      }
      const x = xAt(i);
      const y = yAt(v);
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
    ctx.restore();
  };

  // 上轨 / 下轨之间淡色填充
  ctx.save();
  ctx.fillStyle = "rgba(42, 212, 184, 0.08)";
  let segment = [];
  const flushFill = () => {
    if (segment.length < 2) {
      segment = [];
      return;
    }
    ctx.beginPath();
    for (let i = 0; i < segment.length; i += 1) {
      const p = segment[i];
      if (i === 0) ctx.moveTo(p.x, p.yu);
      else ctx.lineTo(p.x, p.yu);
    }
    for (let i = segment.length - 1; i >= 0; i -= 1) {
      const p = segment[i];
      ctx.lineTo(p.x, p.yl);
    }
    ctx.closePath();
    ctx.fill();
    segment = [];
  };
  for (let i = 0; i < rows.length; i += 1) {
    const up = Number(rows[i]?.upper);
    const lo = Number(rows[i]?.lower);
    if (!Number.isFinite(up) || !Number.isFinite(lo)) {
      flushFill();
      continue;
    }
    segment.push({ x: xAt(i), yu: yAt(up), yl: yAt(lo) });
  }
  flushFill();
  ctx.restore();

  strokeSeries("upper", LC_BOLL_COLORS.upper, 1.15);
  strokeSeries("lower", LC_BOLL_COLORS.lower, 1.15);
  strokeSeries("mid", LC_BOLL_COLORS.mid, 1.35);
}

function drawKlineChart(
  ctx,
  layout,
  items,
  mode,
  colors,
  hoverIndex,
  maBundle = null,
  extrema = null,
  sections = null,
  sarItems = null,
  bollItems = null
) {
  const n = items.length;
  if (!n) return;

  const bundle = maBundle || getKlineMaBundle();
  const { visible: maVisible } = bundle;
  const maLines = bundle.lines || KLINE_MA_LINES;
  const highs = items.map((d) => Number(d.high)).filter(Number.isFinite);
  const lows = items.map((d) => Number(d.low)).filter(Number.isFinite);
  const maNums = [];
  for (const line of maLines) {
    const vals = maVisible[line.key] || [];
    for (let i = 0; i < vals.length; i += 1) {
      const v = maPoint(vals, i);
      if (v != null) maNums.push(v);
    }
  }
  const sarNums = [];
  if (Array.isArray(sarItems)) {
    for (const row of sarItems) {
      const v = Number(row?.sar);
      if (Number.isFinite(v)) sarNums.push(v);
    }
  }
  const bollNums = [];
  if (Array.isArray(bollItems)) {
    for (const row of bollItems) {
      for (const k of ["upper", "mid", "lower"]) {
        const v = Number(row?.[k]);
        if (Number.isFinite(v)) bollNums.push(v);
      }
    }
  }
  const extraNums =
    maNums.length || sarNums.length || bollNums.length
      ? [...maNums, ...sarNums, ...bollNums]
      : [];
  const lo = Math.min(...lows, ...(extraNums.length ? extraNums : lows));
  const hi = Math.max(...highs, ...(extraNums.length ? extraNums : highs));
  const { price, volume } = layout;
  const priceScale = buildPriceScale(lo, hi, {
    tickCount: priceScaleTickCount(price.h),
    padRatio: 0.02,
  });
  const vols = items.map((d) => Number(d.volume) || 0);
  const maxVol = Math.max(...vols, 1);
  const slot = price.w / n;
  const bodyW = Math.max(2, Math.min(14, slot * 0.62));

  const xAt = (i) => price.x + (i + 0.5) * slot;
  const yAt = (p) =>
    price.y + ((priceScale.max - p) / (priceScale.max - priceScale.min || 1)) * price.h;

  const yTicks = (priceScale.ticks || []).map(yAt);
  let xTicks = [0, 0.5, 1].map((t) => price.x + price.w * t);
  if (isMinuteKline(mode)) {
    const breaks = dayBreakIndices(items);
    if (breaks.length >= 2) {
      xTicks = breaks.map((i) => price.x + (i / Math.max(n, 1)) * price.w);
    }
  }
  drawGrid(ctx, price, yTicks, xTicks, colors);
  drawGrid(ctx, volume, [volume.y, volume.y + volume.h], xTicks, colors);

  for (let i = 0; i < n; i += 1) {
    const d = items[i];
    const o = Number(d.open);
    const c = Number(d.close);
    const h = Number(d.high);
    const l = Number(d.low);
    if (![o, c, h, l].every(Number.isFinite)) continue;
    const up = c >= o;
    const color = up ? colors.up : colors.down;
    const soft = up ? colors.upSoft : colors.downSoft;
    const x = xAt(i);

    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, yAt(h));
    ctx.lineTo(x, yAt(l));
    ctx.stroke();

    const y1 = yAt(Math.max(o, c));
    const y2 = yAt(Math.min(o, c));
    const bh = Math.max(1, y2 - y1);
    if (up) {
      ctx.strokeRect(x - bodyW / 2, y1, bodyW, bh);
    } else {
      ctx.fillRect(x - bodyW / 2, y1, bodyW, bh);
    }

    const vh = (vols[i] / maxVol) * volume.h;
    ctx.fillStyle = soft;
    ctx.fillRect(x - bodyW / 2, volume.y + volume.h - vh, bodyW, vh);
  }

  drawBollBands(ctx, bollItems, xAt, yAt);
  drawMaLines(ctx, maVisible, yAt, xAt, n, maLines);
  drawSarDots(ctx, sarItems, xAt, yAt, colors);

  // 日线段连线 + 标签（不改背景，避免色带马赛克）
  drawSectionMarks(ctx, items, sections, xAt, yAt, price, colors);

  // 局部极值点标记（波峰 / 波谷）：只由调用方显式传入才画——
  // 目前仅 K线分析主图（renderLcChart）传入；行情页日K与指数走势图不标注
  const marks = Array.isArray(extrema) ? extrema : [];
  for (const e of marks) {
    const idx = items.findIndex((d) => String(d?.time || "").slice(0, 10) === String(e?.date || "").slice(0, 10));
    if (idx < 0) continue;
    const price = Number(e.price);
    if (!Number.isFinite(price)) continue;
    const x = xAt(idx);
    const y = yAt(price);
    const isPeak = String(e.type || "") === "peak";
    const color = isPeak ? colors.up : colors.down;
    ctx.save();
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = 'bold 8px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(isPeak ? "峰" : "谷", x, y);
    ctx.restore();
  }

  if (hoverIndex != null && hoverIndex >= 0 && hoverIndex < n) {
    const x = xAt(hoverIndex);
    const crossBottom = layout.pe ? layout.pe.y + layout.pe.h : volume.y + volume.h;
    ctx.save();
    ctx.strokeStyle = colors.cross;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x, price.y);
    ctx.lineTo(x, crossBottom);
    ctx.stroke();
    ctx.restore();
  }

  drawAxesLabels(ctx, layout, priceScale, items, mode, colors, {
    skipTimeLabels: Boolean(layout.pe),
  });
}

function chartColors() {
  return {
    accent: cssVar("--accent", "#2ad4b8"),
    muted: cssVar("--muted", "#8494a8"),
    up: cssVar("--up", "#ff5d6c"),
    down: cssVar("--down", "#3dd68c"),
    upSoft: "rgba(255, 93, 108, 0.45)",
    downSoft: "rgba(61, 214, 140, 0.45)",
    avg: cssVar("--accent-hot", "#f0b429"),
    grid: "rgba(42, 212, 184, 0.08)",
    ref: "rgba(132, 148, 168, 0.55)",
    cross: "rgba(232, 238, 247, 0.35)",
  };
}

const FUND_FLOW_TIERS = [
  { key: "super", field: "super_net", pctField: "super_net_pct", label: "超大单", color: "#e63946" },
  { key: "big", field: "big_net", pctField: "big_net_pct", label: "大单", color: "#f4a261" },
  { key: "mid", field: "mid_net", pctField: "mid_net_pct", label: "中单", color: "#457b9d" },
  { key: "small", field: "small_net", pctField: "small_net_pct", label: "小单", color: "#2a9d8f" },
];

const FUND_FLOW_MAIN = { field: "main_net", pctField: "main_net_pct", label: "主力", color: "#c77dff" };

const fundflowState = {
  loading: false,
  items: [],
  allItems: [],
  viewStart: 0,
  viewSize: 90,
  source: "",
  visibleTiers: new Set(["super", "big", "mid", "small"]),
};

const MARGIN_SERIES = {
  rzye: { key: "rzye", label: "融资余额", color: "#e63946" },
  rzrqye: { key: "rzrqye", label: "两融余额", color: "#f4a261" },
  rqye: { key: "rqye", label: "融券余额", color: "#457b9d" },
};

const marginState = {
  loading: false,
  items: [],
  allItems: [],
  viewStart: 0,
  viewSize: 90,
  source: "",
  visibleSeries: new Set(["rzye", "rzrqye"]),
};

function visibleMarginSeries() {
  return Object.keys(MARGIN_SERIES)
    .filter((id) => marginState.visibleSeries.has(id))
    .map((id) => ({ id, ...MARGIN_SERIES[id] }));
}

function marginSeriesValue(d, series) {
  const n = Number(d?.[series?.key]);
  return Number.isFinite(n) ? n : null;
}

function hasMarginSeriesData(items) {
  const series = visibleMarginSeries();
  if (!series.length) return false;
  return (items || []).some((d) => series.some((s) => marginSeriesValue(d, s) != null));
}

function marginAtTime(time) {
  const hit = alignMetricsToKline([{ time }], marginState.allItems)[0];
  if (!hit) return null;
  const has =
    Number.isFinite(Number(hit.rzye)) ||
    Number.isFinite(Number(hit.rqye)) ||
    Number.isFinite(Number(hit.rzjme)) ||
    Number.isFinite(Number(hit.rqjmg));
  return has ? hit : null;
}

function marginSignedHtml(amount, fmt, fallbackFmt) {
  const n = Number(amount);
  if (!Number.isFinite(n)) return "-";
  let text = fmt || "";
  if (!text) {
    const raw = fallbackFmt(Math.abs(n));
    text = n > 0 ? `+${raw}` : n < 0 ? `-${raw}` : raw;
  }
  const cls = n > 0 ? "change-up" : n < 0 ? "change-down" : "";
  return `<span class="${cls}">${escapeHtml(text)}</span>`;
}

function marginHoverRows(m, row) {
  const rows = [];
  const rzye = Number(m.rzye);
  if (Number.isFinite(rzye)) {
    const text = m.rzye_fmt || fmtVol(rzye);
    rows.push(
      row("融资余额", `<span style="color:${MARGIN_SERIES.rzye.color}">${escapeHtml(text)}</span>`)
    );
  }
  const rqye = Number(m.rqye);
  if (Number.isFinite(rqye)) {
    const text = m.rqye_fmt || fmtVol(rqye);
    rows.push(
      row("融券余额", `<span style="color:${MARGIN_SERIES.rqye.color}">${escapeHtml(text)}</span>`)
    );
  }
  if (Number.isFinite(Number(m.rzjme))) {
    rows.push(row("融资净买", marginSignedHtml(m.rzjme, m.rzjme_fmt, fmtVol)));
  }
  if (Number.isFinite(Number(m.rqjmg))) {
    rows.push(row("融券净卖", marginSignedHtml(m.rqjmg, m.rqjmg_fmt, fmtVol)));
  }
  return rows;
}

function fundflowTierValue(d, tier) {
  const n = Number(d?.[tier.field]);
  return Number.isFinite(n) ? n : null;
}

function fundflowPctValue(d, tier) {
  const n = Number(d?.[tier.pctField]);
  return Number.isFinite(n) ? n : null;
}

function visibleFundflowTiers() {
  return FUND_FLOW_TIERS.filter((t) => fundflowState.visibleTiers.has(t.key));
}

function hasFundflowData(items) {
  const tiers = visibleFundflowTiers();
  if (!tiers.length) return false;
  return (items || []).some((d) => tiers.some((t) => fundflowTierValue(d, t) != null));
}

function fundflowAtTime(time) {
  const hit = alignFundflowToKline([{ time }], fundflowState.allItems, chartState.mode)[0];
  if (!hit) return null;
  const tiers = visibleFundflowTiers();
  if (!tiers.length) return null;
  return tiers.some((tier) => fundflowTierValue(hit, tier) != null) ? hit : null;
}

function fundflowFlowHtml(amount, pct, color) {
  const n = Number(amount);
  if (!Number.isFinite(n)) return "-";
  const sign = n > 0 ? "+" : "";
  let text = `${sign}${fmtVol(n)}`;
  const p = Number(pct);
  if (Number.isFinite(p)) text += ` (${p > 0 ? "+" : ""}${fmtPct(p)})`;
  const cls = n > 0 ? "change-up" : n < 0 ? "change-down" : "";
  const style = color ? ` style="color:${color}"` : "";
  return `<span class="${cls}"${style}>${escapeHtml(text)}</span>`;
}

function fundflowHoverRows(ff, row) {
  const rows = [];
  const showPct = chartState.mode === "day";
  const mainAmt = Number(ff[FUND_FLOW_MAIN.field]);
  if (Number.isFinite(mainAmt)) {
    rows.push(
      row(
        FUND_FLOW_MAIN.label,
        fundflowFlowHtml(mainAmt, showPct ? ff[FUND_FLOW_MAIN.pctField] : null, FUND_FLOW_MAIN.color)
      )
    );
  }
  for (const tier of FUND_FLOW_TIERS) {
    const amt = fundflowTierValue(ff, tier);
    if (amt == null) continue;
    rows.push(
      row(tier.label, fundflowFlowHtml(amt, showPct ? fundflowPctValue(ff, tier) : null, tier.color))
    );
  }
  return rows;
}

function peHoverRows(peRow, row) {
  const rows = [];
  for (const series of visiblePeSeries()) {
    const v = peSeriesValue(peRow, series);
    if (v == null) continue;
    rows.push(
      row(series.label, `<span style="color:${series.color}">${escapeHtml(fmtNum(v))}</span>`)
    );
  }
  return rows;
}

function drawGroupedSignedBars(ctx, layout, items, tiers, colors, hoverIndex, { mode = "day" } = {}) {
  const n = items.length;
  if (!n || !tiers.length) return;

  const { price } = layout;
  const values = [];
  for (const d of items) {
    for (const tier of tiers) {
      const v = fundflowTierValue(d, tier);
      if (v != null) values.push(v);
    }
  }
  if (!values.length) return;

  const absVals = values.map((v) => Math.abs(v)).sort((a, b) => a - b);
  const p95 = quantile(absVals, 0.95);
  const peak = absVals.length ? absVals[absVals.length - 1] : 0;
  const maxAbs = Math.max(p95 ?? peak, 1);
  const priceScale = buildPriceScale(-maxAbs, maxAbs, {
    tickCount: priceScaleTickCount(price.h),
    padRatio: 0.06,
    center: 0,
  });
  const yAt = (p) =>
    price.y + ((priceScale.max - p) / (priceScale.max - priceScale.min || 1)) * price.h;
  const yZero = yAt(0);
  const groupW = price.w / n;
  const tierCount = tiers.length;
  const innerGap = 1;
  const barW = Math.min(6, Math.max(2, (groupW - innerGap * (tierCount - 1)) / tierCount));
  const span = tierCount * barW + innerGap * (tierCount - 1);

  const yTicks = (priceScale.ticks || []).map(yAt);
  const xTicks = [0, 0.5, 1].map((t) => price.x + price.w * t);
  drawGrid(ctx, price, yTicks, xTicks, colors);

  ctx.save();
  ctx.strokeStyle = colors.muted || "#8494a8";
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(price.x, yZero);
  ctx.lineTo(price.x + price.w, yZero);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(price.x, price.y, price.w, price.h);
  ctx.clip();

  for (let i = 0; i < n; i += 1) {
    const centerX = price.x + (i + 0.5) * groupW;
    const dimmed = hoverIndex != null && hoverIndex !== i;
    let barX = centerX - span / 2;
    for (const tier of tiers) {
      const v = fundflowTierValue(items[i], tier);
      if (v == null) {
        barX += barW + innerGap;
        continue;
      }
      const yVal = yAt(Math.max(-maxAbs, Math.min(maxAbs, v)));
      const barH = Math.max(1, Math.abs(yVal - yZero));
      const barY = v >= 0 ? yVal : yZero;
      ctx.globalAlpha = dimmed ? 0.35 : 1;
      ctx.fillStyle = tier.color;
      ctx.fillRect(barX, barY, barW, barH);
      if (barW >= 2) {
        ctx.strokeStyle = "rgba(0, 0, 0, 0.22)";
        ctx.lineWidth = 0.5;
        ctx.strokeRect(barX, barY, barW, barH);
      }
      barX += barW + innerGap;
    }
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  if (hoverIndex != null && hoverIndex >= 0 && hoverIndex < n) {
    const x = price.x + (hoverIndex + 0.5) * groupW;
    ctx.save();
    ctx.strokeStyle = colors.cross;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x, price.y);
    ctx.lineTo(x, price.y + price.h);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  if (mode !== "day") drawPaneLabel(ctx, price, "(汇总)", colors);
  drawAxesLabels(ctx, layout, priceScale, items, mode, colors, {
    yFormat: fmtVol,
    skipTimeLabels: false,
  });
}

async function loadCompanyLocalExtrema(code, items, beg, end, layers) {
  const L = Number(layers || chartState.extremaLayer || 3) || 3;
  if (!code || !Array.isArray(items) || !items.length) {
    return { extrema: [], peakScores: [], troughScores: [] };
  }
  const b = beg || String(items[0].time || items[0].date || "").replace(/-/g, "");
  const e = end || String(items[items.length - 1].time || items[items.length - 1].date || "").replace(/-/g, "");
  if (!b || !e) return { extrema: [], peakScores: [], troughScores: [] };
  try {
    const res = await fetch(`/api/stocks/line-local-extrema-alternating?code=${encodeURIComponent(code)}&beg=${b}&end=${e}&series=close&layers=${L}`);
    const json = await res.json();
    if (!json.ok) return { extrema: [], peakScores: [], troughScores: [] };
    const data = json.data || {};
    return {
      extrema: Array.isArray(data.extrema) ? data.extrema : [],
      peakScores: Array.isArray(data.peak_scores) ? data.peak_scores : [],
      troughScores: Array.isArray(data.trough_scores) ? data.trough_scores : [],
    };
  } catch {
    return { extrema: [], peakScores: [], troughScores: [] };
  }
}

function scheduleExtremaForVisible() {
  // 峰/谷只服务 K线分析主图：行情页日K不再标注，也就不再触发极值请求
  if (!lcChartState.visible) return;
  if (!chartState.extremaEnabled) {
    chartState.extrema = [];
    chartState.peakScores = [];
    chartState.troughScores = [];
    return;
  }
  const lcItems = lcChartState.items || [];
  const lcAll = lcChartState.allItems || [];
  const baseItems = lcItems;
  if (!baseItems.length) return;
  const layer = Number(lcEls.extremaLayerSelect?.value || chartState.extremaLayer || 3) || 3;
  chartState.extremaLayer = layer;
  const lcBeg = String(document.getElementById("lcBeg")?.value || "").trim();
  const lcEnd = String(document.getElementById("lcEnd")?.value || "").trim();
  const pick = lcChartState.rangePick || {};
  let pickBeg = "";
  let pickEnd = "";
  if (pick.a) {
    const lo = pick.b && pick.b < pick.a ? pick.b : pick.a;
    const hi = pick.b && pick.b < pick.a ? pick.a : pick.b;
    pickBeg = lo;
    pickEnd = hi || lo;
  }
  const begSourceItems = lcItems.length ? lcItems : baseItems;
  const begRaw =
    pickBeg ||
    lcBeg ||
    String(begSourceItems[0]?.time || begSourceItems[0]?.date || "").slice(0, 10);
  const beg = begRaw.replace(/-/g, "");
  const endSourceItems = lcAll.length ? lcAll : baseItems;
  const endRaw =
    pickEnd ||
    lcEnd ||
    String(
      endSourceItems[endSourceItems.length - 1]?.time ||
        endSourceItems[endSourceItems.length - 1]?.date ||
        ""
    ).slice(0, 10);
  const end = endRaw.replace(/-/g, "");
  if (!beg || !end) return;
  if (chartState.extremaRangeBeg === beg && chartState.extremaRangeEnd === end && chartState.extremaRangeLayer === layer) return;
  if (chartState.extremaFetching) return;
  chartState.extremaFetching = true;
  loadCompanyLocalExtrema(code, baseItems, beg, end, layer)
    .then((pack) => {
      const data = pack && typeof pack === "object" ? pack : {};
      chartState.extrema = Array.isArray(data.extrema) ? data.extrema : [];
      chartState.peakScores = Array.isArray(data.peakScores) ? data.peakScores : [];
      chartState.troughScores = Array.isArray(data.troughScores) ? data.troughScores : [];
      chartState.extremaRangeBeg = beg;
      chartState.extremaRangeEnd = end;
      chartState.extremaRangeLayer = layer;
      if (lcChartState.visible) renderLcChart();
    })
    .catch(() => {
      chartState.extrema = [];
      chartState.peakScores = [];
      chartState.troughScores = [];
      chartState.extremaRangeBeg = beg;
      chartState.extremaRangeEnd = end;
      chartState.extremaRangeLayer = layer;
    })
    .finally(() => {
      chartState.extremaFetching = false;
      if (lcChartState.visible) {
        renderLcPvAxes();
        renderLcEvaluate();
      }
    });
}

/** 研判 K线分析：均线显示（可逐条关闭） */
const lcMaState = {
  visible: new Set(LC_KLINE_MA_LINES.map((line) => line.key)),
};

function syncLcMaLegendUi() {
  const wrap = lcEls.maLegendWrap;
  if (!wrap) return;
  wrap.querySelectorAll(".fundflow-legend-item").forEach((el) => {
    const key = el.getAttribute("data-series");
    const input = el.querySelector("input[type=checkbox]");
    if (!key || !input) return;
    const on = lcMaState.visible.has(key);
    if (input.checked !== on) input.checked = on;
  });
}

function filterLcMaBundle(maBundle) {
  const src = maBundle || { full: {}, visible: {}, lines: LC_KLINE_MA_LINES };
  const visible = {};
  for (const line of LC_KLINE_MA_LINES) {
    visible[line.key] = lcMaState.visible.has(line.key)
      ? src.visible?.[line.key] || []
      : [];
  }
  return { full: src.full || {}, visible, lines: src.lines || LC_KLINE_MA_LINES };
}

/** 研判 K线分析：日线段划分状态（涨/跌/横盘） */
const lcSectionState = {
  enabled: true,
  segments: [],
  rangeBeg: "",
  rangeEnd: "",
  fetching: false,
  ready: false,
  gen: 0,
};
let lcSectionTimer = 0;

function syncLcSectionToggleUi(enabled = lcSectionState.enabled) {
  if (lcEls.sectionToggle && lcEls.sectionToggle.checked !== Boolean(enabled)) {
    lcEls.sectionToggle.checked = Boolean(enabled);
  }
}

function visibleLcSectionSegments() {
  return lcSectionState.enabled ? lcSectionState.segments : null;
}

function lcSectionQueryRange() {
  const pick = lcChartState.rangePick || {};
  // 起止都点齐 → 按选区分段；否则用当前可见日K窗口（与图所见一致）
  if (pick.a && pick.b) {
    const lo = pick.a <= pick.b ? pick.a : pick.b;
    const hi = pick.a <= pick.b ? pick.b : pick.a;
    return { beg: lo, end: hi };
  }
  const items = lcChartState.items || [];
  if (!items.length) return null;
  const beg = String(items[0]?.time || items[0]?.date || "").slice(0, 10);
  const end = String(items[items.length - 1]?.time || items[items.length - 1]?.date || "").slice(
    0,
    10
  );
  if (!/^\d{4}-\d{2}-\d{2}$/.test(beg) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) return null;
  return { beg, end };
}

function lcSectionSummaryText(segments) {
  const segs = Array.isArray(segments) ? segments : [];
  if (!segs.length) return "";
  let up = 0;
  let down = 0;
  let flat = 0;
  let slowUp = 0;
  let slowDown = 0;
  for (const s of segs) {
    const d = String(s?.direction || "");
    if (d === "up") up += 1;
    else if (d === "down") down += 1;
    else if (d === "slow_up") slowUp += 1;
    else if (d === "slow_down") slowDown += 1;
    else flat += 1;
  }
  const parts = [`涨${up}`, `跌${down}`, `横${flat}`];
  if (slowUp) parts.push(`缓涨${slowUp}`);
  if (slowDown) parts.push(`缓跌${slowDown}`);
  return `线段 ${segs.length}（${parts.join(" · ")}）`;
}

async function loadLcSections(beg, end) {
  if (!code || !beg || !end) return [];
  const qs = new URLSearchParams({
    code,
    beg: String(beg).replace(/-/g, ""),
    end: String(end).replace(/-/g, ""),
    series: "close",
    adjust: "qfq",
  });
  const json = await api(`/api/stocks/line-section?${qs.toString()}`);
  const segs = json?.data?.segments;
  return Array.isArray(segs) ? segs : [];
}

function fetchLcSectionsNow() {
  if (!lcChartState.visible || !lcSectionState.enabled) return;
  const range = lcSectionQueryRange();
  if (!range) return;
  const beg = range.beg.replace(/-/g, "");
  const end = range.end.replace(/-/g, "");
  if (!beg || !end) return;
  if (
    lcSectionState.ready &&
    lcSectionState.rangeBeg === beg &&
    lcSectionState.rangeEnd === end
  ) {
    return;
  }
  if (
    lcSectionState.fetching &&
    lcSectionState.rangeBeg === beg &&
    lcSectionState.rangeEnd === end
  ) {
    return;
  }
  const gen = ++lcSectionState.gen;
  const rangeChanged =
    lcSectionState.rangeBeg !== beg || lcSectionState.rangeEnd !== end;
  lcSectionState.fetching = true;
  lcSectionState.ready = false;
  lcSectionState.rangeBeg = beg;
  lcSectionState.rangeEnd = end;
  if (rangeChanged) lcSectionState.segments = [];
  loadLcSections(beg, end)
    .then((segments) => {
      if (gen !== lcSectionState.gen) return;
      lcSectionState.segments = Array.isArray(segments) ? segments : [];
      lcSectionState.ready = true;
      if (lcChartState.visible) {
        refreshLcChartWindowStatus();
        renderLcChart();
      }
    })
    .catch(() => {
      if (gen !== lcSectionState.gen) return;
      lcSectionState.segments = [];
      lcSectionState.ready = true;
      if (lcChartState.visible) refreshLcChartWindowStatus();
    })
    .finally(() => {
      if (gen === lcSectionState.gen) lcSectionState.fetching = false;
    });
}

function scheduleLcSections() {
  if (!lcChartState.visible || !lcSectionState.enabled) return;
  window.clearTimeout(lcSectionTimer);
  lcSectionTimer = window.setTimeout(() => {
    fetchLcSectionsNow();
  }, 120);
}

function invalidateLcSectionCache() {
  lcSectionState.rangeBeg = "";
  lcSectionState.rangeEnd = "";
  lcSectionState.ready = false;
  lcSectionState.segments = [];
}

function clearLcSections() {
  window.clearTimeout(lcSectionTimer);
  lcSectionTimer = 0;
  lcSectionState.gen += 1;
  lcSectionState.segments = [];
  lcSectionState.fetching = false;
  invalidateLcSectionCache();
}

function renderChart(hoverIndex = null) {
  const canvas = els.priceChart;
  const wrap = els.chartWrap;
  if (!canvas || !wrap) return;

  const dpr = window.devicePixelRatio || 1;
  const cssW = Math.max(320, wrap.clientWidth || 640);
  const cssH = Math.max(240, wrap.clientHeight || 320);
  canvas.width = Math.floor(cssW * dpr);
  canvas.height = Math.floor(cssH * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const colors = chartColors();
  paintChartFrame(ctx, cssW, cssH, colors);
  const items = chartState.items || [];
  if (!items.length) return;

  const combo = comboPanesEnabled();
  const fundflow = combo && comboMetricState === "fundflow";
  const margin = combo && comboMetricState === "margin";
  const layout = chartLayout(cssW, cssH, { combo, fundflow: fundflow || margin });
  drawKlineChart(ctx, layout, items, chartState.mode, colors, hoverIndex);
  if (!combo || !layout.pe) return;

  const metricColors = {
    accent: cssVar("--accent", "#2ad4b8"),
    muted: colors.muted,
    up: colors.up,
    down: colors.down,
    grid: colors.grid,
    cross: colors.cross,
  };
  const metricPane = {
    price: layout.pe,
    volume: { x: layout.pe.x, y: layout.pe.y + layout.pe.h, w: layout.pe.w, h: 0 },
  };
  if (fundflow) {
    const ffItems = alignFundflowToKline(items, fundflowState.allItems, chartState.mode);
    if (hasFundflowData(ffItems)) {
      drawGroupedSignedBars(ctx, metricPane, ffItems, visibleFundflowTiers(), metricColors, hoverIndex, {
        mode: chartState.mode,
      });
    } else {
      drawPaneCenterLabel(
        ctx,
        layout.pe,
        fundflowState.loading ? "资金流加载中…" : "暂无资金流数据",
        metricColors
      );
    }
    return;
  }
  if (margin) {
    const mgItems = alignMetricsToKline(items, marginState.allItems);
    if (hasMarginSeriesData(mgItems)) {
      drawPeOverlayChart(ctx, metricPane, mgItems, visibleMarginSeries(), metricColors, hoverIndex, {
        yFormat: fmtVol,
        mode: chartState.mode,
        skipHoverHair: true,
      });
    } else {
      drawPaneCenterLabel(
        ctx,
        layout.pe,
        marginState.loading ? "两融加载中…" : "暂无融资融券数据",
        metricColors
      );
    }
    return;
  }
  const peItems = alignMetricsToKline(items, peState.allItems);
  if (hasPeSeriesData(peItems)) {
    drawPeOverlayChart(ctx, metricPane, peItems, visiblePeSeries(), metricColors, hoverIndex, {
      formatLabel: fmtNum,
      mode: chartState.mode,
      skipHoverHair: true,
    });
  } else {
    drawPaneCenterLabel(ctx, layout.pe, peState.loading ? "估值加载中…" : "暂无估值", metricColors);
  }
}

function drawPaneLabel(ctx, rect, text, colors) {
  if (!rect || !text) return;
  ctx.save();
  ctx.fillStyle = colors.muted || "#8494a8";
  ctx.font = '10px "JetBrains Mono", Consolas, monospace';
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.fillText(text, rect.x - 6, rect.y + 4);
  ctx.restore();
}

function drawPaneCenterLabel(ctx, rect, text, colors) {
  if (!rect || !text) return;
  ctx.save();
  ctx.fillStyle = colors.muted || "#8494a8";
  ctx.font = '11px "JetBrains Mono", Consolas, monospace';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, rect.x + rect.w / 2, rect.y + rect.h / 2);
  ctx.restore();
}

function klineLatestAbsIndex() {
  const all = chartState.allItems || [];
  return all.length ? all.length - 1 : -1;
}

function klineQuoteAbsIndex() {
  const all = chartState.allItems || [];
  const hover = chartState.hoverAbsIndex;
  if (hover != null && hover >= 0 && hover < all.length) return hover;
  return klineLatestAbsIndex();
}

function fillKlineQuoteCard(absIndex) {
  if (!els.chartHoverCard) return;
  const all = chartState.allItems || [];
  if (absIndex == null || absIndex < 0 || absIndex >= all.length) {
    els.chartHoverCard.classList.add("hidden");
    els.chartHoverCard.setAttribute("aria-hidden", "true");
    els.chartHoverCard.innerHTML = "";
    return;
  }
  const d = all[absIndex];

  const row = (label, valueHtml, valueCls = "") =>
    `<span class="chart-hover-item"><span class="k">${escapeHtml(label)}</span><span class="v ${valueCls}">${valueHtml}</span></span>`;

  const pctText = (pct) => {
    if (pct == null || !Number.isFinite(Number(pct))) return null;
    const n = Number(pct);
    const cls = n > 0 ? "change-up" : n < 0 ? "change-down" : "";
    const sign = n > 0 ? "+" : "";
    return { text: `${sign}${n.toFixed(2)}%`, cls: `chart-hover-pct ${cls}` };
  };

  let pct = Number(d.pct_chg);
  if ((!Number.isFinite(pct) || pct === 0) && absIndex > 0) {
    const prevClose = Number(all[absIndex - 1].close);
    const close = Number(d.close);
    if (Number.isFinite(prevClose) && prevClose && Number.isFinite(close)) {
      const calc = ((close - prevClose) / prevClose) * 100;
      if (Number.isFinite(calc) && calc !== 0) pct = calc;
      else if (!Number.isFinite(pct)) pct = calc;
    }
  }
  const closeCls =
    Number.isFinite(pct) && pct > 0
      ? "change-up"
      : Number.isFinite(pct) && pct < 0
        ? "change-down"
        : "";
  const p = pctText(pct);
  const { full: maFull } = getKlineMaBundle();
  const maRows = KLINE_MA_LINES.map((line) => {
    const v = maPoint(maFull[line.key] || [], absIndex);
    if (v == null) return "";
    return row(
      line.label,
      `<span style="color:${line.color}">${escapeHtml(fmtNum(v))}</span>`
    );
  }).filter(Boolean);
  const quoteRows = [
    row("开盘", escapeHtml(fmtNum(d.open))),
    row("最低", escapeHtml(fmtNum(d.low))),
    row("最高", escapeHtml(fmtNum(d.high))),
    row("收盘", escapeHtml(fmtNum(d.close)), closeCls),
    p ? row("涨跌幅", escapeHtml(p.text), p.cls) : "",
    row("成交量", escapeHtml(fmtVol(d.volume))),
  ].filter(Boolean);
  const auxRows = [...maRows];
  if (comboPanesEnabled()) {
    if (comboMetricState === "fundflow") {
      const ff = fundflowAtTime(d.time);
      if (ff) auxRows.push(...fundflowHoverRows(ff, row));
    } else if (comboMetricState === "margin") {
      const mg = marginAtTime(d.time);
      if (mg) auxRows.push(...marginHoverRows(mg, row));
    } else {
      const peRow = alignMetricsToKline([d], peState.allItems)[0];
      if (peRow) auxRows.push(...peHoverRows(peRow, row));
    }
  }

  const line = (items, withTime = false) =>
    `<div class="chart-hover-card-rows chart-hover-card-rows--inline">${
      withTime ? `<span class="chart-hover-card-time">${escapeHtml(d.time || "")}</span>` : ""
    }${items.join("")}</div>`;
  els.chartHoverCard.innerHTML = `<div class="chart-hover-card-stack">${line(quoteRows, true)}${
    auxRows.length ? line(auxRows) : ""
  }</div>`;
  showHoverCard();
}

function refreshKlineQuoteCard() {
  fillKlineQuoteCard(klineQuoteAbsIndex());
}

function hideHoverCard() {
  chartState.hoverAbsIndex = null;
  refreshKlineQuoteCard();
}

function showHoverCard() {
  if (!els.chartHoverCard) return;
  els.chartHoverCard.classList.remove("hidden");
  els.chartHoverCard.setAttribute("aria-hidden", "false");
}

function updateHoverLabel(index, evt = null) {
  const items = chartState.items || [];
  if (index == null || index < 0 || index >= items.length) {
    hideHoverCard();
    return;
  }
  chartState.hoverAbsIndex = (Number(chartState.viewStart) || 0) + index;
  fillKlineQuoteCard(chartState.hoverAbsIndex);
}

function pointerIndex(evt) {
  const canvas = els.priceChart;
  const wrap = els.chartWrap;
  const items = chartState.items || [];
  if (!canvas || !wrap || !items.length) return null;
  const rect = canvas.getBoundingClientRect();
  const x = evt.clientX - rect.left;
  const layout = chartLayout(rect.width, rect.height, { combo: comboPanesEnabled() });
  if (x < layout.price.x || x > layout.price.x + layout.price.w) return null;
  const t = (x - layout.price.x) / layout.price.w;
  const idx = Math.min(items.length - 1, Math.max(0, Math.floor(t * items.length)));
  return idx;
}

function panChartByPixels(dx, canvasWidth) {
  const { size, maxStart } = chartViewWindow();
  if (maxStart <= 0 || size <= 0) return false;
  const layout = chartLayout(canvasWidth, 300);
  const barW = layout.price.w / size;
  if (barW <= 0) return false;
  // 右拖看更早，左拖看更新
  const deltaBars = Math.round(-dx / barW);
  if (!deltaBars) return false;
  setChartViewStart(chartState.viewStart + deltaBars, { render: true });
  return true;
}

/* ---------- 实时分时图 ---------- */

function setTicksChartStatus(message, { empty = false } = {}) {
  if (els.ticksChartMeta) els.ticksChartMeta.textContent = message || "";
  if (els.ticksChartEmpty) {
    els.ticksChartEmpty.textContent = empty ? message || "暂无走势数据" : "暂无走势数据";
    els.ticksChartEmpty.classList.toggle("hidden", !empty);
  }
}

function formatTicksDay(raw) {
  const s = String(raw || "").trim();
  if (/^\d{8}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  return "";
}

function inferTicksTradeDate(data, items) {
  const fromApi = formatTicksDay(data?.day);
  if (fromApi) return fromApi;
  for (let i = items.length - 1; i >= 0; i -= 1) {
    const day = formatTicksDay(items[i]?.time);
    if (day) return day;
  }
  const now = cnNowParts();
  const phase = cnMarketPhase();
  if (phase !== "closed") return now.dateStr;
  if (now.weekday >= 1 && now.weekday <= 5 && now.minutes >= 15 * 60 + 30) return now.dateStr;
  return "";
}

/**
 * 分时均价是否计入该笔：从 09:25 开盘撮合第一笔正式成交起算。
 * 09:15–09:25 / 14:57–15:00 为虚拟撮合快照，09:26–09:30 为空窗，均不计入。
 */
function tickCountsTowardAvg(time) {
  const key = tickClockSecond(time);
  if (!key || key < "09:25:00") return false;
  if (key >= "09:26:00" && key < "09:30:00") return false;
  if (key >= "14:57:00" && key < "15:00:00") return false;
  return true;
}

function withTickAvg(items) {
  let pv = 0;
  let volSum = 0;
  return items.map((d) => {
    const price = Number(d.price);
    const vol = Number(d.volume) || 0;
    if (tickCountsTowardAvg(d.time) && Number.isFinite(price) && vol > 0) {
      pv += price * vol;
      volSum += vol;
    }
    return {
      ...d,
      // 09:25 前不画均线；之后按正式成交累计 VWAP（忽略源里可能带的 avg_price）
      avg_price: volSum > 0 ? pv / volSum : null,
    };
  });
}

/** 按屏幕宽度决定绘制上限，避免全局预先丢数据。 */
function ticksPlotPointCap(plotWidthPx) {
  return Math.max(160, Math.min(TICKS_DRAW_MAX, Math.floor(plotWidthPx * 2.5)));
}

/**
 * 视口级抽稀：每个桶保留最低价、最高价、末价，避免缩小时抹平尖峰。
 * 比均匀 downsample 更适合价格折线。
 */
function decimateTicksPreservingExtrema(items, maxN) {
  if (!Array.isArray(items) || items.length <= maxN) return items;
  const n = items.length;
  const bucketCount = Math.max(1, Math.floor(maxN / 3));
  // 均线首个有点的索引（09:25 第一笔正式成交），抽稀时必须保留，否则均线起点会后移
  let firstAvg = -1;
  for (let i = 0; i < n; i += 1) {
    const a = items[i].avg_price;
    if (a == null || a === "") continue;
    if (Number.isFinite(Number(a))) {
      firstAvg = i;
      break;
    }
  }
  const out = [];
  let prev = -1;
  for (let b = 0; b < bucketCount; b += 1) {
    const start = Math.floor((b * n) / bucketCount);
    const end = Math.min(n, Math.floor(((b + 1) * n) / bucketCount));
    if (start >= end) continue;
    let minI = start;
    let maxI = start;
    let minP = Infinity;
    let maxP = -Infinity;
    for (let i = start; i < end; i += 1) {
      const p = Number(items[i].price);
      if (!Number.isFinite(p)) continue;
      if (p < minP) {
        minP = p;
        minI = i;
      }
      if (p > maxP) {
        maxP = p;
        maxI = i;
      }
    }
    const picks = [minI, maxI, end - 1];
    if (firstAvg >= start && firstAvg < end) picks.push(firstAvg);
    picks.sort((a, b) => a - b);
    for (const i of new Set(picks)) {
      if (i === prev) continue;
      out.push(items[i]);
      prev = i;
    }
  }
  if (prev !== n - 1) out.push(items[n - 1]);
  return out;
}

function decimateTicksForPlot(items, plotWidthPx) {
  return decimateTicksPreservingExtrema(items, ticksPlotPointCap(plotWidthPx));
}

function mapTicksHoverToDrawIndex(fullIndex, fullItems, drawItems) {
  if (fullIndex == null || fullIndex < 0 || !fullItems?.length || !drawItems?.length) return null;
  if (fullItems === drawItems) return fullIndex;
  const t = fullItems[fullIndex]?.time;
  if (t == null) return null;
  let best = 0;
  for (let i = 0; i < drawItems.length; i += 1) {
    if (String(drawItems[i].time) <= String(t)) best = i;
    else break;
  }
  return best;
}

function tickRowKey(d, { relaxed = false } = {}) {
  const time = String(d?.time ?? "");
  const price = Number(d?.price);
  const volume = Number(d?.volume) || 0;
  const base = `${time}|${price}|${volume}`;
  if (relaxed) return base;
  return `${base}|${d?.count ?? ""}|${d?.seq ?? ""}`;
}

function findTickOverlapIndex(current, incoming, { relaxed = false } = {}) {
  const lastKey = tickRowKey(current[current.length - 1], { relaxed });
  for (let i = incoming.length - 1; i >= 0; i -= 1) {
    if (tickRowKey(incoming[i], { relaxed }) === lastKey) return i;
  }
  const keyToIndex = new Map();
  incoming.forEach((row, i) => {
    keyToIndex.set(tickRowKey(row, { relaxed }), i);
  });
  for (let i = current.length - 1; i >= 0; i -= 1) {
    const hit = keyToIndex.get(tickRowKey(current[i], { relaxed }));
    if (hit != null) return hit;
  }
  return -1;
}

function mergeTickItems(current, incoming) {
  if (!incoming.length) return current;
  if (!current.length) return incoming;

  let idx = findTickOverlapIndex(current, incoming);
  if (idx < 0) idx = findTickOverlapIndex(current, incoming, { relaxed: true });
  if (idx >= 0) return current.concat(incoming.slice(idx + 1));

  const lastCurT = parseClockMinutes(current[current.length - 1].time);
  const lastIncT = parseClockMinutes(incoming[incoming.length - 1].time);
  if (lastCurT != null && lastIncT != null) {
    if (lastIncT > lastCurT) {
      const newer = incoming.filter((row) => {
        const t = parseClockMinutes(row.time);
        return t != null && t > lastCurT;
      });
      if (newer.length) return current.concat(newer);
    } else if (lastIncT === lastCurT) {
      let cut = current.length;
      while (cut > 0) {
        const t = parseClockMinutes(current[cut - 1].time);
        if (t == null || t < lastCurT) break;
        cut -= 1;
      }
      const tail = incoming.filter((row) => parseClockMinutes(row.time) === lastCurT);
      if (tail.length) return current.slice(0, cut).concat(tail);
    }
  }

  // 增量切片对不上时保留已有全天走势，避免只剩最近几十笔
  if (current.length >= incoming.length) return current;
  return incoming;
}

function applyTicksItems(rawItems, { resetViewport = false } = {}) {
  const raw = Array.isArray(rawItems) ? rawItems : [];
  const prevTotal = (ticksState.allItems || []).length;
  const prevSize = Number(ticksState.viewSize) || 0;
  const prevStart = Number(ticksState.viewStart) || 0;
  const atLatest =
    !prevTotal || prevSize <= 0 || prevSize >= prevTotal || prevStart + prevSize >= prevTotal;

  const decorated = withTickAvg(raw);
  ticksState.allItems = decorated;
  ticksState.items = decorated;
  const total = ticksState.allItems.length;

  if (!total || resetViewport) {
    ticksState.viewSize = total;
    ticksState.viewStart = 0;
    ticksState.sessionView = null;
  } else {
    const minSize = chartMinViewSize(total, { ticks: true });
    let size = prevSize;
    if (size <= 0 || size >= prevTotal) size = total;
    else size = Math.max(minSize, Math.min(total, size));
    let start = atLatest ? Math.max(0, total - size) : Math.min(prevStart, Math.max(0, total - size));
    ticksState.viewSize = size;
    ticksState.viewStart = start;
  }
  syncTicksChartScrollBar();
  refreshTicksTapeList();
}

function minuteBarsToTicks(bars) {
  if (!Array.isArray(bars) || !bars.length) {
    return { items: [], preClose: null, day: "", source: "" };
  }
  const lastDay = formatTicksDay(bars[bars.length - 1]?.time);
  const dayBars = lastDay
    ? bars.filter((b) => formatTicksDay(b.time) === lastDay)
    : bars.slice();
  const prevBars = lastDay
    ? bars.filter((b) => formatTicksDay(b.time) && formatTicksDay(b.time) < lastDay)
    : [];
  const prevClose = prevBars.length ? Number(prevBars[prevBars.length - 1].close) : null;
  const useAmount = dayBars.some((b) => Number.isFinite(Number(b.amount)));
  let pv = 0;
  let shares = 0;
  const items = dayBars.map((b) => {
    const price = Number(b.close);
    const vol = Number(b.volume) || 0;
    const amt = Number(b.amount);
    if (useAmount && Number.isFinite(amt) && amt > 0) {
      pv += amt;
      shares += vol * 100;
    } else if (Number.isFinite(price) && vol > 0) {
      pv += price * vol;
      shares += vol;
    }
    const clock = String(b.time || "").slice(11, 16) || b.time;
    return {
      time: clock,
      price,
      volume: vol,
      avg_price: shares ? pv / shares : price,
    };
  });
  return { items, preClose: Number.isFinite(prevClose) ? prevClose : null, day: lastDay };
}

function ticksChartViewWindow() {
  const all = ticksState.allItems || [];
  const total = all.length;
  let size = Number(ticksState.viewSize) || 0;
  if (size <= 0 || size >= total) size = total;
  const maxStart = Math.max(0, total - size);
  const start = Math.min(Math.max(0, Number(ticksState.viewStart) || 0), maxStart);
  return {
    all,
    total,
    size,
    maxStart,
    start,
    items: total ? all.slice(start, start + size) : [],
  };
}

function refreshTicksLiveStatus() {
  refreshTicksChartWindowStatus();
}

function refreshTicksChartWindowStatus() {
  // 框头右侧改放悬浮/最新报价，不再刷「已收盘 · 来源 · 时段」状态文案
  if (isDealTicksDaySurface()) return;
  if (ticksState.chartHovering || ticksState.listHover || ticksState.linkPin) return;
  if ((ticksState.allItems || []).length) {
    refreshTicksQuoteCard();
    return;
  }
  if (els.ticksChartMeta && !ticksState.loading) {
    els.ticksChartMeta.textContent = "";
    els.ticksChartMeta.innerHTML = "";
  }
}

function syncTicksChartScrollBar() {
  const bar = els.ticksChartScrollBar;
  const wrap = els.ticksChartAxisScroll;
  if (!bar) return;
  const win = ticksSessionViewWindow();
  const canScroll = win.maxStart > 1e-6;
  if (wrap) wrap.classList.toggle("is-disabled", !canScroll);
  bar.disabled = !canScroll;
  bar.min = "0";
  bar.max = String(Math.max(0, win.maxStart));
  bar.step = String(Math.max(TICKS_SESSION_MIN_SPAN / 10, 0.01));
  bar.value = String(win.start);
  const ratio = win.full > 0 ? Math.min(1, win.span / win.full) : 1;
  const thumbPx = Math.max(28, Math.round(48 + ratio * 72));
  bar.style.setProperty("--thumb-w", `${thumbPx}px`);
}

function setTicksChartViewStart(nextStart, { render = true, hoverIndex = null } = {}) {
  return setTicksChartSessionStart(nextStart, { render, hoverIndex });
}

function zoomTicksChartViewport(anchorRatio, factor, { render = true } = {}) {
  return zoomTicksSessionView(anchorRatio, factor, { render });
}

function panTicksChartByPixels(dx, canvasWidth) {
  return panTicksSessionByPixels(dx, canvasWidth);
}

function ticksHoverIndex() {
  const items = ticksPlotItems();
  const t = ticksState.hoverTime;
  if (!t || !items.length) return null;
  let best = null;
  for (let i = 0; i < items.length; i += 1) {
    if (String(items[i].time) === t) return i;
    if (String(items[i].time) <= t) best = i;
  }
  return best;
}

function renderTicksChart(_hoverIndex = undefined) {
  if (isDealTicksDaySurface()) {
    renderDealDayChart(_hoverIndex);
    return;
  }
  const canvas = els.ticksChart;
  const wrap = els.ticksChartWrap;
  if (!canvas || !wrap) return;
  // 成交分析折叠右侧时画布不可见，等展开后再补画
  if (dealMainFoldState.folded && dealAnalysisVisible()) return;

  const dpr = window.devicePixelRatio || 1;
  const cssW = Math.max(240, wrap.clientWidth || 320);
  const cssH = Math.max(240, wrap.clientHeight || 300);
  // 记录真实布局尺寸，供来回切换时跳过无意义重绘
  if (wrap.clientWidth > 0 && wrap.clientHeight > 0) {
    dealSurfacePaint.ticksW = Math.round(wrap.clientWidth);
    dealSurfacePaint.ticksH = Math.round(wrap.clientHeight);
  }
  canvas.width = Math.floor(cssW * dpr);
  canvas.height = Math.floor(cssH * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const colors = chartColors();
  paintChartFrame(ctx, cssW, cssH, colors);
  const sessionRange = ticksEffectiveSessionRange();
  const plotItems = ticksPlotItems();
  const showPctAxis = Number.isFinite(ticksState.preClose) && ticksState.preClose;
  const layout = chartLayout(cssW, cssH, ticksLayoutOptions({ pctAxis: showPctAxis }));
  const drawItems = decimateTicksForPlot(plotItems, layout.price.w);
  const inspectClock =
    ticksState.chartHovering || ticksState.listHover
      ? ticksState.hoverSecond
      : ticksState.linkPin?.clock || null;
  const snapshot = inspectClock
    ? summarizeTicksAtSecond(inspectClock) || lastTickSnapshotAtOrBefore(inspectClock) || summarizeDealAtSecond(inspectClock)
    : null;
  const barRange = ticksState.listHover ? ticksState.hoverRange : ticksState.linkPin?.range || null;
  drawRealtimeChart(ctx, layout, drawItems, ticksState.preClose, "ticks", colors, null, {
    sessionAxis: true,
    sessionRange,
    nowMinutes: ticksState.phase === "live" ? cnNowParts().minutes : null,
    hoverMinutes: inspectClock ? parseClockMinutes(inspectClock) : null,
    hoverPrice: snapshot?.price,
    hoverVolume: snapshot?.volume,
  });
  drawBigDealEventBars(ctx, layout, bigDealChartState.items, colors, {
    sessionRange,
    hoverRange: barRange || undefined,
    hoverEventId: ticksState.listHover
      ? ticksState.hoverDealPreferred?.event_id
      : ticksState.linkPin?.preferred?.event_id,
  });
  drawSessionAxisTicks(ctx, layout, colors, sessionRange, layout.bigDeal);
}

function tickIndexAtTime(time, items) {
  const target = String(time || "");
  if (!target || !items.length) return null;
  let best = 0;
  for (let i = 0; i < items.length; i += 1) {
    if (String(items[i].time) === target) return i;
    if (String(items[i].time) <= target) best = i;
    else break;
  }
  return best;
}

function ticksLatestItem() {
  const all = ticksState.allItems || [];
  if (all.length) return all[all.length - 1];
  const items = ticksState.items || [];
  return items.length ? items[items.length - 1] : null;
}

function tickClockSecond(value) {
  const s = String(value || "").trim();
  const m = s.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return "";
  return `${m[1].padStart(2, "0")}:${m[2]}:${(m[3] || "00").slice(0, 2).padStart(2, "0")}`;
}

function tickSideMeta(d) {
  const label = String(d?.side_label || "").toLowerCase();
  const side = d?.side;
  if (label === "buy" || side === 1 || side === "buy") return { text: "买", cls: "change-up" };
  if (label === "sell" || side === 2 || side === "sell") return { text: "卖", cls: "change-down" };
  if (label === "auction" || side === 4 || side === "auction") return { text: "竞", cls: "" };
  if (label === "mid" || side === 0 || side === "mid") return { text: "中", cls: "" };
  return { text: "", cls: "" };
}

function collectTicksAtSecond(time) {
  const key = tickClockSecond(time);
  const all = ticksState.allItems || [];
  if (!key || !all.length) return [];
  let lo = 0;
  let hi = all.length - 1;
  let hit = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const cur = tickClockSecond(all[mid].time);
    if (!cur || cur < key) lo = mid + 1;
    else if (cur > key) hi = mid - 1;
    else {
      hit = mid;
      break;
    }
  }
  if (hit < 0) return [];
  let start = hit;
  while (start > 0 && tickClockSecond(all[start - 1].time) === key) start -= 1;
  let end = hit;
  while (end + 1 < all.length && tickClockSecond(all[end + 1].time) === key) end += 1;
  return all.slice(start, end + 1);
}

function summarizeTicksAtSecond(time) {
  const list = collectTicksAtSecond(time);
  if (!list.length) return null;
  const last = list[list.length - 1];
  let volume = 0;
  let count = 0;
  for (const row of list) {
    volume += Number(row.volume) || 0;
    const n = Number(row.count);
    count += Number.isFinite(n) && n > 0 ? n : 1;
  }
  const side = tickSideMeta(last);
  return {
    time: last.time || time,
    clock: tickClockSecond(last.time || time),
    price: Number(last.price),
    volume,
    count,
    sideText: side.text,
    sideCls: side.cls,
  };
}

function lastTickSnapshotAtOrBefore(time) {
  const sec = timeToSec(time);
  if (sec == null) return null;
  const items = ticksState.allItems || [];
  for (let i = items.length - 1; i >= 0; i -= 1) {
    const stamp = timeToSec(items[i].time);
    if (stamp != null && stamp <= sec) return summarizeTicksAtSecond(items[i].time);
  }
  return null;
}

function summarizeDealAtSecond(time) {
  const deals = collectBigDealsAtSecond(time);
  if (!deals.length) return null;
  const last = deals[deals.length - 1];
  const price = Number(last.price);
  return {
    time: last.time || time,
    clock: tickClockSecond(last.time || time),
    price: Number.isFinite(price) ? price : null,
    volume: 0,
    count: deals.length,
    sideText: "",
    sideCls: "",
  };
}

function collectBigDealsAtSecond(time) {
  const key = tickClockSecond(time);
  if (!key) return [];
  return (bigDealChartState.items || []).filter((row) => tickClockSecond(row.time) === key);
}

function pickPrimaryDeal(deals, preferred) {
  if (!deals.length) return null;
  const prefId = String(preferred?.event_id || "");
  if (prefId) {
    const hit = deals.find((row) => String(row.event_id || "") === prefId);
    if (hit) return hit;
  }
  return deals.reduce((best, row) => (Number(row.amount) > Number(best.amount) ? row : best), deals[0]);
}

function hideTicksHoverCard() {
  ticksState.listHover = false;
  ticksState.chartHovering = false;
  ticksState.hoverOrigin = ticksState.linkPin ? "chart" : "";
  ticksState.hoverTime = null;
  ticksState.hoverBigDeal = null;
  ticksState.hoverDealPaintId = "";
  if (restoreTicksLinkPin()) {
    fillTicksQuoteCardFromSecond(tickClockSecond(ticksLatestItem()?.time));
    return;
  }
  ticksState.hoverSecond = null;
  ticksState.hoverRange = null;
  ticksState.hoverTickIndexes = [];
  ticksState.hoverLinkKey = "";
  ticksState.hoverDealPreferred = null;
  syncTapeLinkHighlight();
  fillTicksQuoteCardFromSecond(tickClockSecond(ticksLatestItem()?.time));
}

function showTicksHoverCard() {
  if (!els.ticksChartHoverCard) return;
  els.ticksChartHoverCard.classList.remove("hidden");
  els.ticksChartHoverCard.setAttribute("aria-hidden", "false");
}

function fillTicksQuoteCard(d) {
  fillTicksQuoteCardFromSecond(
    ticksState.hoverSecond || tickClockSecond(d?.time) || tickClockSecond(ticksState.hoverDealPreferred?.time)
  );
}

function fillTicksQuoteCardFromSecond(second) {
  // 日线表面占用同一 meta 位写 OHLC，分时报价不要盖过去
  if (isDealTicksDaySurface()) return;
  const clock = tickClockSecond(second);
  if (els.ticksChartHoverCard) {
    els.ticksChartHoverCard.classList.add("hidden");
    els.ticksChartHoverCard.setAttribute("aria-hidden", "true");
    els.ticksChartHoverCard.innerHTML = "";
  }
  if (!clock) {
    ticksState.hoverBigDeal = null;
    if (els.ticksChartMeta) {
      els.ticksChartMeta.textContent = "";
      els.ticksChartMeta.innerHTML = "";
    }
    return;
  }

  const quoteClock = quoteClockForEvent(clock);
  const snapshot = summarizeTicksAtSecond(quoteClock) || lastTickSnapshotAtOrBefore(quoteClock) || summarizeDealAtSecond(clock);
  const deals = collectBigDealsAtSecond(clock);
  const primary = pickPrimaryDeal(deals, ticksState.hoverDealPreferred);
  ticksState.hoverBigDeal = primary;
  ticksState.hoverTime = quoteClock;

  const price = Number(snapshot?.price);
  const vol = Number(snapshot?.volume);
  let pct = null;
  if (Number.isFinite(ticksState.preClose) && Number.isFinite(price) && ticksState.preClose) {
    pct = ((price - ticksState.preClose) / ticksState.preClose) * 100;
  }
  const priceCls = pct > 0 ? "change-up" : pct < 0 ? "change-down" : "";
  const priceText = Number.isFinite(price) ? fmtNum(price) : "—";
  const pctText =
    pct == null || !Number.isFinite(Number(pct))
      ? "—"
      : `${pct > 0 ? "+" : ""}${Number(pct).toFixed(2)}%`;

  // 报价写到框头右侧 meta（原「已收盘 · 来源」位置）
  if (!els.ticksChartMeta) return;
  els.ticksChartMeta.innerHTML = `<span class="deal-day-hover-stats ticks-head-quote">
    <span>${escapeHtml(quoteClock || clock)}</span>
    <span class="${priceCls}"><b>${escapeHtml(priceText)}</b></span>
    <span class="${priceCls}">${escapeHtml(pctText)}</span>
    <span>量 ${escapeHtml(Number.isFinite(vol) ? fmtVol(vol) : "—")}</span>
  </span>`;
}

function updateTicksHoverLabel(index) {
  if (index == null) {
    if (!ticksState.listHover) hideTicksHoverCard();
    return;
  }
  fillTicksQuoteCardFromSecond(ticksState.hoverSecond);
}

function refreshTicksQuoteCard() {
  if (ticksState.chartHovering || ticksState.listHover) {
    fillTicksQuoteCardFromSecond(ticksState.hoverSecond);
  } else {
    fillTicksQuoteCardFromSecond(tickClockSecond(ticksLatestItem()?.time));
  }
}

function ticksPointerIndex(evt) {
  const canvas = els.ticksChart;
  const wrap = els.ticksChartWrap;
  if (!canvas || !wrap) return null;
  const rect = canvas.getBoundingClientRect();
  const x = evt.clientX - rect.left;
  const y = evt.clientY - rect.top;
  const showPctAxis = Number.isFinite(ticksState.preClose) && ticksState.preClose;
  const layout = chartLayout(rect.width, rect.height, ticksLayoutOptions({ pctAxis: showPctAxis }));
  const plotRight = layout.price.x + layout.price.w;
  const plotBottom = ticksChartBottomY(layout);
  const sessionRange = ticksEffectiveSessionRange();
  const link = evt.type === "pointerup";
  if (x < layout.price.x || x > plotRight || y < layout.price.y || y > plotBottom) {
    ticksState.chartHovering = false;
    if (link) {
      ticksState.linkPin = null;
      ticksState.hoverDealPreferred = null;
    }
    return null;
  }

  let preferred = null;
  if (layout.bigDeal && y >= layout.bigDeal.y) {
    preferred = bigDealAtPointer(x, y, layout, sessionRange)?.row || null;
  }
  const second = preferred ? tickClockSecond(preferred.time) : eventClockAtX(x, layout, sessionRange);
  ticksState.chartHovering = true;
  if (link) {
    pinTicksChartLink(second, { preferred, scrollLists: true });
  } else {
    ticksState.hoverSecond = tickClockSecond(second) || null;
    if (ticksState.linkPin) {
      ticksState.hoverRange = ticksState.linkPin.range;
      ticksState.hoverTickIndexes = ticksState.linkPin.indexes || [];
      ticksState.hoverDealPreferred = ticksState.linkPin.preferred || null;
    } else {
      ticksState.hoverRange = null;
      ticksState.hoverTickIndexes = [];
      ticksState.hoverDealPreferred = preferred;
    }
    fillTicksQuoteCardFromSecond(ticksState.hoverSecond);
  }
  return sessionSecondKey(second);
}

async function loadPreviousSessionTicks() {
  const qs = new URLSearchParams({
    code,
    period: "1m",
    adjust: "none",
    limit: "500",
  });
  const json = await api(`/api/stocks/line?${qs.toString()}`);
  const data = json.data || {};
  const converted = minuteBarsToTicks(data.items || []);
  let preClose = converted.preClose;
  if (preClose == null) {
    preClose = toFiniteOrNull(data.pre_price);
  }
  return {
    items: converted.items,
    preClose,
    source: data.source ? `${data.source}·1m` : "1m",
    day: converted.day,
  };
}

async function bootstrapTicksFromMinuteKline() {
  if (ticksState.allItems.length) return;
  try {
    const fallback = await loadPreviousSessionTicks();
    if (!fallback.items.length) return;
    // 等待期间全量逐笔可能已经到了，别用分钟线把真数据盖掉
    if (ticksState.allItems.length) return;
    // 分钟线多点合成，只够撑住分时图，不能当成“逐笔成交”列出来
    ticksState.bootstrap = true;
    applyTicksItems(fallback.items);
    ticksState.preClose = fallback.preClose;
    ticksState.source = fallback.source;
    ticksState.tradeDate = fallback.day;
    refreshTicksTapeList();
    if (els.ticksChartEmpty) els.ticksChartEmpty.classList.add("hidden");
    refreshTicksLiveStatus();
    refreshTicksQuoteCard();
    renderTicksChart();
  } catch {
    /* 1m 兜底失败不影响后续全量逐笔 */
  }
}

/** 同花顺 single_trend 分钟点 → 分时成交条目（time 用 HH:MM 时钟，均线由 withTickAvg 补算） */
function intradayTrendToTick(row) {
  const stamp = String(row?.stamp || "");
  const time = stamp ? stamp.slice(0, 5) : String(row?.time || "").slice(11, 16);
  return {
    time,
    price: Number(row?.price) || 0,
    volume: Number(row?.volume_lots ?? row?.volume) || 0,
  };
}

async function loadTicksChart({ silent = false, refresh = false } = {}) {
  if (!code || !els.ticksChart) return;
  const gen = ++ticksState.loadGen;
  ticksState.loading = true;
  const history = isTicksHistoryView();
  ticksState.phase = history ? "closed" : cnMarketPhase();
  ticksState.live = !history && ticksState.phase === "live";
  if (!silent) {
    setTicksChartStatus(history ? "" : "正在加载实时…");
    hideTicksHoverCard();
  }

  if (history) {
    // 历史日：改用同花顺分时成交（single_trend 分钟级，免登录、历史可回溯），不读逐笔缓存
    try {
      const qs = new URLSearchParams({ code, day: ticksViewDay() });
      const json = await api(`/api/stocks/intraday?${qs.toString()}`);
      if (gen !== ticksState.loadGen) return;
      const data = json.data || {};
      const trends = Array.isArray(data.trends) ? data.trends : [];
      const items = trends.map(intradayTrendToTick);
      let preClose = null;
      for (const t of trends) {
        const base = toFiniteOrNull(t?.base_price);
        if (base != null) {
          preClose = base;
          break;
        }
      }
      ticksState.bootstrap = false;
      applyTicksItems(items, { resetViewport: true });
      ticksState.preClose = preClose;
      ticksState.source = String(data.source || "ths_mobile:trend");
      ticksState.cached = false;
      ticksState.tradeDate = ticksViewDay();
      if (!items.length) {
        const msg =
          String(data.error || "").trim() || `${ticksViewDay()} 暂无分时成交数据`;
        setTicksChartStatus(msg, { empty: true });
        fillTicksQuoteCard(null);
        renderTicksChart();
        return;
      }
      if (els.ticksChartEmpty) els.ticksChartEmpty.classList.add("hidden");
      refreshTicksChartWindowStatus();
      refreshTicksQuoteCard();
      renderTicksChart();
    } catch (err) {
      if (gen !== ticksState.loadGen) return;
      ticksState.bootstrap = false;
      applyTicksItems([], { resetViewport: true });
      setTicksChartStatus(err.message || "分时成交加载失败", { empty: true });
      fillTicksQuoteCard(null);
      renderTicksChart();
    } finally {
      if (gen === ticksState.loadGen) {
        ticksState.loading = false;
        refreshTicksTapeList();
      }
    }
    return;
  }

  if (!history && ticksState.phase === "live" && !ticksState.allItems.length) {
    void bootstrapTicksFromMinuteKline();
  }

  try {
    const qs = new URLSearchParams({ code, day: ticksViewDay() });
    if (!history && (ticksState.phase === "live" || refresh)) {
      qs.set("refresh", "1");
    }
    const json = await api(`/api/stocks/ticks?${qs.toString()}`);
    if (gen !== ticksState.loadGen) return;
    const data = json.data || {};
    let rawItems = Array.isArray(data.items) ? data.items : [];
    let preClose = toFiniteOrNull(data.pre_price);
    let source = data.source || "";
    let tradeDate = inferTicksTradeDate(data, rawItems) || ticksViewDay();
    let minuteFallback = false;

    if (!rawItems.length && !history && ticksState.phase !== "live") {
      const fallback = await loadPreviousSessionTicks();
      if (gen !== ticksState.loadGen) return;
      rawItems = fallback.items;
      minuteFallback = true;
      if (toFiniteOrNull(fallback.preClose) != null) preClose = Number(fallback.preClose);
      source = fallback.source || source;
      tradeDate = fallback.day || tradeDate;
    }

    ticksState.bootstrap = minuteFallback;
    applyTicksItems(rawItems, { resetViewport: history });
    ticksState.preClose = toFiniteOrNull(preClose);
    ticksState.source = source;
    ticksState.cached = Boolean(data.cached);
    ticksState.tradeDate = tradeDate || inferTicksTradeDate(data, ticksState.allItems) || ticksViewDay();

    const count = ticksState.allItems.length;
    if (!count) {
      if (history) {
        const msg = String(data.error || "").trim() || `${ticksViewDay()} 暂无逐笔数据（可尝试扫码登录同花顺后刷新）`;
        setTicksChartStatus(msg, { empty: true });
        fillTicksQuoteCard(null);
        renderTicksChart();
        return;
      }
      if (!silent) setTicksChartStatus("暂无走势数据", { empty: true });
      else setTicksChartStatus(ticksState.phase === "live" ? "实时 · 09:15–15:30 · 等待成交" : "暂无走势数据", {
        empty: ticksState.phase !== "live",
      });
      fillTicksQuoteCard(null);
      renderTicksChart();
      return;
    }
    if (els.ticksChartEmpty) els.ticksChartEmpty.classList.add("hidden");
    refreshTicksChartWindowStatus();
    refreshTicksQuoteCard();
    renderTicksChart();
  } catch (err) {
    if (gen !== ticksState.loadGen) return;
    ticksState.bootstrap = false;
    applyTicksItems([], { resetViewport: true });
    if (history) {
      setTicksChartStatus("");
      if (els.ticksChartEmpty) els.ticksChartEmpty.classList.add("hidden");
    } else {
      setTicksChartStatus(err.message || "实时加载失败", { empty: true });
    }
    fillTicksQuoteCard(null);
    renderTicksChart();
  } finally {
    if (gen === ticksState.loadGen) {
      ticksState.loading = false;
      refreshTicksTapeList();
    }
  }
}

async function pollTicksLive() {
  if (!code || !els.ticksChart || !ticksState.live || isTicksHistoryView()) return;
  if (ticksState.liveFetching) {
    ticksState.liveFetchPending = true;
    return;
  }

  ticksState.liveFetching = true;
  const gen = ++ticksState.liveFetchGen;
  // 分钟线兜底数据不能和逐笔做增量合并，等全量逐笔（不带 pos）回来再对齐
  const incremental = Boolean(ticksState.allItems.length) && !ticksState.bootstrap;

  try {
    const qs = new URLSearchParams({ code, refresh: "1" });
    if (incremental) {
      qs.set("pos", String(TICKS_LIVE_POS));
    } else if (ticksState.loading) {
      return;
    }
    const json = await api(`/api/stocks/ticks?${qs.toString()}`);
    if (gen !== ticksState.liveFetchGen || isTicksHistoryView()) return;

    const data = json.data || {};
    let rawItems = Array.isArray(data.items) ? data.items : [];
    let preClose = toFiniteOrNull(data.pre_price);
    let source = data.source || "";
    let tradeDate = inferTicksTradeDate(data, rawItems);

    if (incremental) {
      rawItems = mergeTickItems(ticksState.allItems, rawItems);
    }
    if (!rawItems.length) return;

    ticksState.bootstrap = false;
    applyTicksItems(rawItems);
    if (preClose != null) ticksState.preClose = preClose;
    if (source) ticksState.source = source;
    ticksState.cached = Boolean(data.cached);
    ticksState.tradeDate = tradeDate || inferTicksTradeDate(data, ticksState.allItems);
    if (els.ticksChartEmpty) els.ticksChartEmpty.classList.add("hidden");
    refreshTicksQuoteCard();
    if (isTicksSurfaceActive()) {
      renderTicksChart();
    }
  } catch {
    /* 盘中轮询失败不打断 UI */
  } finally {
    ticksState.liveFetching = false;
    if (ticksState.liveFetchPending && ticksState.live) {
      ticksState.liveFetchPending = false;
      void pollTicksLive();
    }
  }
}

async function pollProfileLive() {
  if (!code || cnMarketPhase() !== "live") return;
  if (livePollState.profileFetching) {
    livePollState.profilePending = true;
    return;
  }
  livePollState.profileFetching = true;
  try {
    await loadProfile({ silent: true, liveOnly: true });
  } catch {
    /* ignore */
  } finally {
    livePollState.profileFetching = false;
    if (livePollState.profilePending && cnMarketPhase() === "live") {
      livePollState.profilePending = false;
      void pollProfileLive();
    }
  }
}

function pollKlineLive({ force = false } = {}) {
  if (!code || !els.priceChart || cnMarketPhase() !== "live") return;
  if (chartState.loading) return;
  const now = Date.now();
  if (!force && now - (livePollState.klineAt || 0) < KLINE_LIVE_REFRESH_MS) return;
  livePollState.klineAt = now;
  void loadChart(chartState.mode, { refresh: true, silent: true });
}

function onTicksMarketClock() {
  if (document.hidden || !code) return;
  if (isTicksHistoryView()) {
    ticksState.live = false;
    return;
  }
  const phase = cnMarketPhase();
  const wasLive = ticksState.live;
  ticksState.phase = phase;
  ticksState.live = phase === "live";

  if (phase === "live") {
    refreshTicksLiveStatus();
    if (isTicksSurfaceActive() && els.ticksChart) {
      renderTicksChart();
    }
    // 午休/收盘空隙 → 下午开盘：先全量拉当日逐笔，避免只靠 -40 增量对不上午前段
    if (!wasLive && els.ticksChart) {
      void loadTicksChart({ silent: true, refresh: true });
      void pollKlineLive({ force: true });
    } else {
      void pollTicksLive();
      void pollKlineLive();
    }
    void pollProfileLive();
    return;
  }

  if (wasLive) {
    ticksState.liveFetchPending = false;
    livePollState.profilePending = false;
    if (els.ticksChart) {
      loadTicksChart({ silent: true, refresh: true });
    }
    // 进入午休前再刷一次日K，把午前最后一笔成交写进当日 bar
    if (els.priceChart) {
      void loadChart(chartState.mode, { refresh: true, silent: true });
    }
  }
}

function bindChartPaneInteractions({
  canvas,
  wrap,
  scrollBar,
  hideHover,
  updateHover,
  render,
  pointerIndexAt,
  panByPixels,
  viewWindow,
  setViewStart,
  zoomViewport,
  syncScrollBar,
  layoutPctAxis = () => false,
  layoutCompact = false,
  layoutTicksCombo = () => false,
  chartWidthFor = (rect) => rect.width,
  chartHeightFor = (rect) => rect.height,
  padLeftFor = () => undefined,
  enablePanZoom = true,
  onTap = null,
}) {
  if (!canvas) return;

  if (scrollBar) {
    scrollBar.addEventListener("input", () => {
      hideHover();
      setViewStart(Number(scrollBar.value) || 0, { render: true });
    });
  }

  let hoverIdx = null;
  let pan = null;

  const onMove = (evt) => {
    if (pan) {
      const dx = evt.clientX - pan.lastX;
      if (Math.abs(evt.clientX - pan.originX) > 4) pan.moved = true;
      if (pan.moved && Math.abs(dx) >= 1) {
        hideHover();
        hoverIdx = null;
        panByPixels(dx, pan.width);
        pan.lastX = evt.clientX;
      }
      return;
    }
    const idx = pointerIndexAt(evt);
    if (idx === hoverIdx) return;
    hoverIdx = idx;
    updateHover(idx, evt);
    render(idx);
  };

  const onLeave = () => {
    if (pan) return;
    hoverIdx = null;
    hideHover();
    render();
  };

  const onDown = (evt) => {
    if (!enablePanZoom) return;
    if (evt.button != null && evt.button !== 0) return;
    const rect = canvas.getBoundingClientRect();
    pan = {
      originX: evt.clientX,
      lastX: evt.clientX,
      width: rect.width,
      moved: false,
    };
    wrap?.classList.add("is-panning");
    try {
      canvas.setPointerCapture(evt.pointerId);
    } catch {
      /* ignore */
    }
  };

  const onUp = (evt) => {
    if (!pan) return;
    const wasPan = pan.moved;
    pan = null;
    wrap?.classList.remove("is-panning");
    try {
      canvas.releasePointerCapture(evt.pointerId);
    } catch {
      /* ignore */
    }
    if (!wasPan) {
      const idx = pointerIndexAt(evt);
      hoverIdx = idx;
      updateHover(idx, evt);
      render(idx);
      if (typeof onTap === "function") {
        try { onTap(idx, evt); } catch { /* ignore */ }
      }
    } else {
      hideHover();
      hoverIdx = null;
      render();
    }
  };

  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("pointerleave", onLeave);

  canvas.addEventListener(
    "wheel",
    (evt) => {
      if (!enablePanZoom) return;
      const win = viewWindow();
      if (!(win.total || win.full)) return;
      evt.preventDefault();
      hideHover();
      hoverIdx = null;

      const rect = canvas.getBoundingClientRect();
      const layout = chartLayout(chartWidthFor(rect), chartHeightFor(rect), {
        pctAxis: layoutPctAxis(),
        compact: layoutCompact,
        ticksCombo: layoutTicksCombo(),
        padLeft: padLeftFor(),
      });
      const x = evt.clientX - rect.left;
      let anchorRatio = 0.5;
      if (x >= layout.price.x && x <= layout.price.x + layout.price.w) {
        anchorRatio = (x - layout.price.x) / layout.price.w;
      }

      if (Math.abs(evt.deltaX) > Math.abs(evt.deltaY) * 1.15) {
        const fresh = viewWindow();
        if (fresh.maxStart <= 0) return;
        const step = fresh.full
          ? Math.max(TICKS_SESSION_MIN_SPAN, (fresh.span || sessionDuration()) * 0.06)
          : Math.max(1, Math.round(Math.abs(evt.deltaX) / 40));
        setViewStart(fresh.start + (evt.deltaX > 0 ? step : -step), { render: true });
        return;
      }

      const steps = Math.max(1, Math.min(6, Math.round(Math.abs(evt.deltaY) / 56) || 1));
      const base = evt.deltaY > 0 ? 1.22 : 1 / 1.22;
      zoomViewport(anchorRatio, base ** steps, { render: true });
    },
    { passive: false }
  );

  if (typeof ResizeObserver !== "undefined" && wrap) {
    let timer = 0;
    const ro = new ResizeObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        syncScrollBar?.();
        render(hoverIdx);
      }, 60);
    });
    ro.observe(wrap);
  } else {
    window.addEventListener("resize", () => {
      syncScrollBar?.();
      render(hoverIdx);
    });
  }
}

async function loadChart(mode = chartState.mode, options = {}) {
  if (!code || !els.priceChart) return;
  const conf = CHART_MODES[mode] || CHART_MODES.day;
  const silent = Boolean(options.silent);
  const keepViewport = silent && Array.isArray(chartState.allItems) && chartState.allItems.length > 0;
  chartState.mode = mode;
  chartState.kind = "kline";
  chartState.loading = true;
  syncChartModeSelect(mode);
  syncChartAdjustUi(mode);
  if (!silent) {
    setChartSource("加载中…");
    setChartStatus(`正在加载${conf.label}…`);
    hideHoverCard();
  }

  try {
    const qs = new URLSearchParams({
      code,
      period: conf.period,
      adjust: klineAdjustFor(mode),
      limit: String(conf.limit || 180),
    });
    if (options.refresh) qs.set("refresh", "1");
    const json = await api(`/api/stocks/line?${qs.toString()}`);
    const data = json.data || {};
    const nextItems = Array.isArray(data.items) ? data.items : [];
    if (keepViewport && nextItems.length) {
      // 盘中静默刷新：保留当前缩放/平移窗口，只替换数据并尽量对齐尾部
      const prev = chartViewWindow();
      const prevSize = Number(chartState.viewSize) || conf.viewSize || 90;
      const atLatest =
        !chartState.allItems.length ||
        prev.start + prev.size >= chartState.allItems.length;
      chartState.allItems = nextItems;
      chartState.historyExhausted = chartState.mode === "day" ? Boolean(data.full_history) : chartState.historyExhausted;
      const total = nextItems.length;
      let size = Math.max(chartMinViewSize(total), Math.min(total, prevSize));
      let start = atLatest ? Math.max(0, total - size) : Math.min(Number(chartState.viewStart) || 0, Math.max(0, total - size));
      chartState.viewSize = size;
      chartState.viewStart = start;
      chartState.items = chartViewWindow().items;
    } else {
      resetChartViewport(nextItems, conf);
      if (chartState.mode === "day") chartState.historyExhausted = Boolean(data.full_history);
    }
    chartState.preClose = null;
    chartState.source = data.source || "";

    const count = chartState.allItems.length;
    if (!count) {
      if (!silent) {
        setChartSource("");
        setChartStatus("暂无走势数据", { empty: true });
      }
      hideHoverCard();
      renderChart();
      return;
    }
    refreshChartWindowStatus();
    if (!silent) hideHoverCard();
    syncComboLegend(mode);
    renderChart();
    refreshKlineQuoteCard();
    propagateLinkedAxis("kline");
  } catch (err) {
    if (silent && keepViewport) {
      /* 盘中静默刷新失败不打断现有图 */
      return;
    }
    resetChartViewport([], conf);
    chartState.source = "";
    setChartSource("");
    setChartStatus(err.message || "走势加载失败", { empty: true });
    hideHoverCard();
    renderChart();
  } finally {
    chartState.loading = false;
  }
}

function handleKlineDayTap(viewIndex) {
  const items = chartState.items || [];
  if (viewIndex == null || viewIndex < 0 || viewIndex >= items.length) return;
  const day = String(items[viewIndex]?.time || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
  if (String(ticksState.viewDay || "") === day) {
    void applyTicksViewDay(cnSessionDay());
  } else {
    void applyTicksViewDay(day);
  }
  const card = document.querySelector(".chart-card--ticks");
  if (card && card.scrollIntoView) {
    try { card.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch { /* ignore */ }
  }
}

/* ---------- 研判 K线分析：行情日K 第二实例（锁定 day + qfq） ---------- */

const lcEls = {
  priceChart: document.getElementById("lcPriceChart"),
  chartWrap: document.getElementById("lcChartWrap"),
  chartEmpty: document.getElementById("lcChartEmpty"),
  chartMeta: document.getElementById("lcChartMeta"),
  chartHoverCard: document.getElementById("lcChartHoverCard"),
  chartAxisScroll: document.getElementById("lcChartAxisScroll"),
  chartScrollBar: document.getElementById("lcChartScrollBar"),
  chartStepPrev: document.getElementById("lcChartStepPrev"),
  chartStepNext: document.getElementById("lcChartStepNext"),
  indexChart: document.getElementById("lcIndexChart"),
  indexChartWrap: document.getElementById("lcIndexChartWrap"),
  indexChartEmpty: document.getElementById("lcIndexChartEmpty"),
  indexChartTitle: document.getElementById("lcIndexChartTitle"),
  indexChartMeta: document.getElementById("lcIndexChartMeta"),
  indexChartHoverCard: document.getElementById("lcIndexChartHoverCard"),
  indexChartAxisScroll: document.getElementById("lcIndexChartAxisScroll"),
  indexChartScrollBar: document.getElementById("lcIndexChartScrollBar"),
  intradayChart: document.getElementById("lcIntradayChart"),
  intradayWrap: document.getElementById("lcIntradayWrap"),
  intradayEmpty: document.getElementById("lcIntradayEmpty"),
  intradayMeta: document.getElementById("lcIntradayMeta"),
  intradayHoverCard: document.getElementById("lcIntradayHoverCard"),
  comboMetricSelect: document.getElementById("lcComboMetricSelect"),
  comboMetricWrap: document.getElementById("lcComboMetricWrap"),
  quickBar: document.getElementById("lcQuickBar"),
  overlayQuickRow: document.getElementById("lcOverlayQuickRow"),
  compareIndexWrap: document.getElementById("lcCompareIndexWrap"),
  compareIndexSelect: document.getElementById("lcCompareIndexSelect"),
  compareFactorWrap: document.getElementById("lcCompareFactorWrap"),
  compareFactorSelect: document.getElementById("lcCompareFactorSelect"),
  macdPriceWrap: document.getElementById("lcMacdPriceWrap"),
  macdPriceSelect: document.getElementById("lcMacdPriceSelect"),
  macdParamsWrap: document.getElementById("lcMacdParamsWrap"),
  macdParamsSelect: document.getElementById("lcMacdParamsSelect"),
  extremaLayerWrap: document.getElementById("lcExtremaLayerWrap"),
  extremaToggle: document.getElementById("lcExtremaToggle"),
  extremaLayerSelect: document.getElementById("lcExtremaLayerSelect"),
  maLegendWrap: document.getElementById("lcMaLegendWrap"),
  sectionToggle: document.getElementById("lcSectionToggle"),
  sarLegendWrap: document.getElementById("lcSarLegendWrap"),
  sarToggle: document.getElementById("lcSarToggle"),
  bollLegendWrap: document.getElementById("lcBollLegendWrap"),
  bollToggle: document.getElementById("lcBollToggle"),
  peLegendWrap: document.getElementById("lcPeLegendWrap"),
  fundflowLegendWrap: document.getElementById("lcFundflowLegendWrap"),
  marginLegendWrap: document.getElementById("lcMarginLegendWrap"),
  adxLegendWrap: document.getElementById("lcAdxLegendWrap"),
  kdjLegendWrap: document.getElementById("lcKdjLegendWrap"),
  rsiLegendWrap: document.getElementById("lcRsiLegendWrap"),
  cciLegendWrap: document.getElementById("lcCciLegendWrap"),
  natrLegendWrap: document.getElementById("lcNatrLegendWrap"),
  adlLegendWrap: document.getElementById("lcAdlLegendWrap"),
  cmfLegendWrap: document.getElementById("lcCmfLegendWrap"),
  undulateBox: document.getElementById("lcUndulateBox"),
  undulateStats: document.getElementById("lcUndulateStats"),
  undulateMeta: document.getElementById("lcUndulateMeta"),
  extremumBox: document.getElementById("lcExtremumBox"),
  extremumBody: document.getElementById("lcExtremumBody"),
  extremumMeta: document.getElementById("lcExtremumMeta"),
  conclusionBox: document.getElementById("lcConclusionBox"),
  conclusionList: document.getElementById("lcConclusionList"),
  conclusionMeta: document.getElementById("lcConclusionMeta"),
  conclusionError: document.getElementById("lcConclusionError"),
  conclusionRefresh: document.getElementById("lcConclusionRefresh"),
  conclusionToggle: document.getElementById("lcConclusionToggle"),
};

const lcChartState = {
  code: "",
  mode: "day",
  adjust: "qfq",
  loading: false,
  kind: "kline",
  items: [],
  allItems: [],
  viewStart: 0,
  viewSize: 90,
  preClose: null,
  source: "",
  hoverAbsIndex: null,
  historyExhausted: false,
  historyLoading: false,
  visible: false,
  bound: false,
  /** 日K点选区间：先后两根蜡烛的 YYYY-MM-DD */
  rangePick: { a: null, b: null },
};

/** 研判·K线分析左下角：单日分时（同花顺 single_trend） */
const lcIntradayState = {
  day: "",
  items: [],
  preClose: null,
  source: "",
  loading: false,
  loadGen: 0,
  hoverIndex: null,
  bound: false,
  code: "",
};

let lcComboMetricState = "macd";

/** none 表示均线格子阵列（原无底部指标） */
function lcComboEnabled(metric = lcComboMetricState) {
  return metric !== "none";
}


const LC_MACD_FAMILY = new Set(["macd"]);
const LC_MACD_PRICE_OPTS = new Set(["close", "open", "high", "low"]);
const LC_MACD_PARAM_PRESETS = [
  { key: "12,26,9", fast: 12, slow: 26, signal: 9 },
  { key: "10,20,7", fast: 10, slow: 20, signal: 7 },
];
const LC_MACD_PARAM_DEFAULT = LC_MACD_PARAM_PRESETS[1];
const LC_MACD_DIF_COLOR = "#f0b429";
const LC_MACD_DEA_COLOR = "#7aa2f7";

function isLcMacdFamily(metric = lcComboMetricState) {
  return LC_MACD_FAMILY.has(metric);
}

function lcMacdFamilyLabel() {
  return "MACD";
}

const lcMacdState = {
  variant: "macd",
  fast: LC_MACD_PARAM_DEFAULT.fast,
  slow: LC_MACD_PARAM_DEFAULT.slow,
  signal: LC_MACD_PARAM_DEFAULT.signal,
  price: "close",
  key: "",
  beg: "",
  end: "",
  loading: false,
  error: "",
  items: [],
  gen: 0,
  abort: null,
};

function resolveLcMacdParamPreset(raw) {
  const key = String(raw || "").trim();
  return LC_MACD_PARAM_PRESETS.find((p) => p.key === key) || LC_MACD_PARAM_DEFAULT;
}

function lcMacdParamsKey(params = lcMacdState) {
  const hit = LC_MACD_PARAM_PRESETS.find(
    (p) => p.fast === params.fast && p.slow === params.slow && p.signal === params.signal
  );
  return hit?.key || LC_MACD_PARAM_DEFAULT.key;
}

const LC_ADX_PERIOD = 14;
const LC_ADX_KEYS = ["adx", "plus_di", "minus_di"];
const LC_ADX_LEVELS = [25];

const lcAdxState = {
  period: LC_ADX_PERIOD,
  key: "",
  beg: "",
  end: "",
  loading: false,
  error: "",
  items: [],
  gen: 0,
  abort: null,
};

function abortLcAdx() {
  if (lcAdxState.abort) {
    try {
      lcAdxState.abort.abort();
    } catch {
      /* ignore */
    }
    lcAdxState.abort = null;
  }
}

function clearLcAdxState() {
  abortLcAdx();
  lcAdxState.gen += 1;
  lcAdxState.items = [];
  lcAdxState.key = "";
  lcAdxState.error = "";
  lcAdxState.loading = false;
}

function lcAdxCacheKey(stock, beg, end, period) {
  return [stock || "", beg || "", end || "", period].join("|");
}

const LC_KDJ_N = 9;
const LC_KDJ_M1 = 3;
const LC_KDJ_M2 = 3;
const LC_KDJ_KEYS = ["k", "d", "j"];
const LC_KDJ_LEVELS = [20, 80];

const lcKdjState = {
  n: LC_KDJ_N,
  m1: LC_KDJ_M1,
  m2: LC_KDJ_M2,
  key: "",
  beg: "",
  end: "",
  loading: false,
  error: "",
  items: [],
  gen: 0,
  abort: null,
};

function abortLcKdj() {
  if (lcKdjState.abort) {
    try {
      lcKdjState.abort.abort();
    } catch {
      /* ignore */
    }
    lcKdjState.abort = null;
  }
}

function clearLcKdjState() {
  abortLcKdj();
  lcKdjState.gen += 1;
  lcKdjState.items = [];
  lcKdjState.key = "";
  lcKdjState.error = "";
  lcKdjState.loading = false;
}

function lcKdjCacheKey(stock, beg, end, n, m1, m2) {
  return [stock || "", beg || "", end || "", n, m1, m2].join("|");
}

const LC_RSI_PERIOD = 14;
const LC_RSI_KEYS = ["rsi"];
const LC_RSI_LEVELS = [30, 70];
const LC_RSI_MIN = 0;
const LC_RSI_MAX = 100;

const lcRsiState = {
  period: LC_RSI_PERIOD,
  key: "",
  beg: "",
  end: "",
  loading: false,
  error: "",
  items: [],
  gen: 0,
  abort: null,
};

function abortLcRsi() {
  if (lcRsiState.abort) {
    try {
      lcRsiState.abort.abort();
    } catch {
      /* ignore */
    }
    lcRsiState.abort = null;
  }
}

function clearLcRsiState() {
  abortLcRsi();
  lcRsiState.gen += 1;
  lcRsiState.items = [];
  lcRsiState.key = "";
  lcRsiState.error = "";
  lcRsiState.loading = false;
}

function lcRsiCacheKey(stock, beg, end, period) {
  return [stock || "", beg || "", end || "", period].join("|");
}

const LC_CCI_PERIOD = 14;
const LC_CCI_KEYS = ["cci"];
const LC_CCI_LEVELS = [-100, 100];

const lcCciState = {
  period: LC_CCI_PERIOD,
  key: "",
  beg: "",
  end: "",
  loading: false,
  error: "",
  items: [],
  gen: 0,
  abort: null,
};

function abortLcCci() {
  if (lcCciState.abort) {
    try {
      lcCciState.abort.abort();
    } catch {
      /* ignore */
    }
    lcCciState.abort = null;
  }
}

function clearLcCciState() {
  abortLcCci();
  lcCciState.gen += 1;
  lcCciState.items = [];
  lcCciState.key = "";
  lcCciState.error = "";
  lcCciState.loading = false;
}

function lcCciCacheKey(stock, beg, end, period) {
  return [stock || "", beg || "", end || "", period].join("|");
}

const LC_NATR_PERIOD = 14;
const LC_NATR_KEYS = ["natr"];

const lcNatrState = {
  period: LC_NATR_PERIOD,
  key: "",
  beg: "",
  end: "",
  loading: false,
  error: "",
  items: [],
  gen: 0,
  abort: null,
};

function abortLcNatr() {
  if (lcNatrState.abort) {
    try {
      lcNatrState.abort.abort();
    } catch {
      /* ignore */
    }
    lcNatrState.abort = null;
  }
}

function clearLcNatrState() {
  abortLcNatr();
  lcNatrState.gen += 1;
  lcNatrState.items = [];
  lcNatrState.key = "";
  lcNatrState.error = "";
  lcNatrState.loading = false;
}

function lcNatrCacheKey(stock, beg, end, period) {
  return [stock || "", beg || "", end || "", period].join("|");
}

const LC_ADL_KEYS = ["adl"];

const lcAdlState = {
  key: "",
  beg: "",
  end: "",
  loading: false,
  error: "",
  items: [],
  gen: 0,
  abort: null,
};

function abortLcAdl() {
  if (lcAdlState.abort) {
    try {
      lcAdlState.abort.abort();
    } catch {
      /* ignore */
    }
    lcAdlState.abort = null;
  }
}

function clearLcAdlState() {
  abortLcAdl();
  lcAdlState.gen += 1;
  lcAdlState.items = [];
  lcAdlState.key = "";
  lcAdlState.error = "";
  lcAdlState.loading = false;
}

function lcAdlCacheKey(stock, beg, end) {
  return [stock || "", beg || "", end || ""].join("|");
}

const LC_CMF_PERIOD = 20;
const LC_CMF_KEYS = ["cmf"];
const LC_CMF_LEVELS = [-0.1, 0.1];

const lcCmfState = {
  period: LC_CMF_PERIOD,
  key: "",
  beg: "",
  end: "",
  loading: false,
  error: "",
  items: [],
  gen: 0,
  abort: null,
};

function abortLcCmf() {
  if (lcCmfState.abort) {
    try {
      lcCmfState.abort.abort();
    } catch {
      /* ignore */
    }
    lcCmfState.abort = null;
  }
}

function clearLcCmfState() {
  abortLcCmf();
  lcCmfState.gen += 1;
  lcCmfState.items = [];
  lcCmfState.key = "";
  lcCmfState.error = "";
  lcCmfState.loading = false;
}

function lcCmfCacheKey(stock, beg, end, period) {
  return [stock || "", beg || "", end || "", period].join("|");
}

const lcIndexState = {
  code: "",
  name: "",
  beg: "",
  end: "",
  byDate: new Map(),
  loading: false,
  error: "",
  gen: 0,
  hoverAbsIndex: null,
  source: "",
  complete: true,
  coverage: null,
};

/** 同页指数日线请求合流：key=code|beg|end → Promise<pack> */
const lcIndexFetchInflights = new Map();
/** 已完成包：按指数码保留最宽已拉区间，供覆盖复用 */
const lcIndexFetchPacks = new Map();

function syncLcPaneUi() {
  lcEls.overlayQuickRow?.classList.remove("hidden");
  lcEls.quickBar?.classList.remove("hidden");
}

function syncLcCategoryUi() {
  if (lcEls.comboMetricSelect && lcEls.comboMetricSelect.value !== lcComboMetricState) {
    lcEls.comboMetricSelect.value = lcComboMetricState;
  }
  syncLcPaneUi();
}

function syncLcComboLegend() {
  const card = lcEls.priceChart?.closest(".chart-card--kline");
  const metric = lcComboMetricState;
  const macdFamily = isLcMacdFamily(metric);
  if (card) card.classList.toggle("is-combo", lcComboEnabled(metric));
  syncLcPaneUi();
  if (lcEls.compareIndexWrap) lcEls.compareIndexWrap.classList.toggle("hidden", metric !== "compare");
  if (lcEls.compareFactorWrap) lcEls.compareFactorWrap.classList.toggle("hidden", metric !== "compare");
  if (lcEls.macdPriceWrap) lcEls.macdPriceWrap.classList.toggle("hidden", metric !== "macd");
  if (lcEls.macdParamsWrap) lcEls.macdParamsWrap.classList.toggle("hidden", !macdFamily);
  if (lcEls.peLegendWrap) lcEls.peLegendWrap.classList.toggle("hidden", metric !== "pe");
  if (lcEls.fundflowLegendWrap) lcEls.fundflowLegendWrap.classList.toggle("hidden", metric !== "fundflow");
  if (lcEls.marginLegendWrap) lcEls.marginLegendWrap.classList.toggle("hidden", metric !== "margin");
  if (lcEls.adxLegendWrap) lcEls.adxLegendWrap.classList.toggle("hidden", metric !== "adx");
  if (lcEls.kdjLegendWrap) lcEls.kdjLegendWrap.classList.toggle("hidden", metric !== "kdj");
  if (lcEls.rsiLegendWrap) lcEls.rsiLegendWrap.classList.toggle("hidden", metric !== "rsi");
  if (lcEls.cciLegendWrap) lcEls.cciLegendWrap.classList.toggle("hidden", metric !== "cci");
  if (lcEls.natrLegendWrap) lcEls.natrLegendWrap.classList.toggle("hidden", metric !== "natr");
  if (lcEls.adlLegendWrap) lcEls.adlLegendWrap.classList.toggle("hidden", metric !== "adl");
  if (lcEls.cmfLegendWrap) lcEls.cmfLegendWrap.classList.toggle("hidden", metric !== "cmf");
}

function readLcMacdParamsFromUi() {
  const preset = resolveLcMacdParamPreset(
    lcEls.macdParamsSelect?.value || lcMacdParamsKey(lcMacdState)
  );
  const priceRaw = String(lcEls.macdPriceSelect?.value || lcMacdState.price || "close")
    .trim()
    .toLowerCase();
  const price = LC_MACD_PRICE_OPTS.has(priceRaw) ? priceRaw : "close";
  return { fast: preset.fast, slow: preset.slow, signal: preset.signal, price };
}

function syncLcMacdParamsUi(params = lcMacdState) {
  if (
    params.price &&
    LC_MACD_PRICE_OPTS.has(params.price) &&
    lcEls.macdPriceSelect &&
    lcEls.macdPriceSelect.value !== params.price
  ) {
    lcEls.macdPriceSelect.value = params.price;
  }
  const key = lcMacdParamsKey(params);
  if (lcEls.macdParamsSelect && lcEls.macdParamsSelect.value !== key) {
    lcEls.macdParamsSelect.value = key;
  }
}

function lcMacdCacheKey(stock, beg, end, params, variant = "macd") {
  return [
    variant || "macd",
    stock || "",
    beg || "",
    end || "",
    params.fast,
    params.slow,
    params.signal,
    params.price,
  ].join("|");
}

function abortLcMacd() {
  if (lcMacdState.abort) {
    try {
      lcMacdState.abort.abort();
    } catch {
      /* ignore */
    }
    lcMacdState.abort = null;
  }
}

const LC_SAR_ACCELERATION = 0.02;
const LC_SAR_MAXIMUM = 0.2;

const lcSarState = {
  enabled: true,
  acceleration: LC_SAR_ACCELERATION,
  maximum: LC_SAR_MAXIMUM,
  key: "",
  beg: "",
  end: "",
  loading: false,
  error: "",
  items: [],
  gen: 0,
  abort: null,
};

function syncLcSarToggleUi(enabled = lcSarState.enabled) {
  if (lcEls.sarToggle && lcEls.sarToggle.checked !== Boolean(enabled)) {
    lcEls.sarToggle.checked = Boolean(enabled);
  }
}

function abortLcSar() {
  if (lcSarState.abort) {
    try {
      lcSarState.abort.abort();
    } catch {
      /* ignore */
    }
    lcSarState.abort = null;
  }
}

function lcSarCacheKey(stock, beg, end, acceleration, maximum) {
  return [stock || "", beg || "", end || "", acceleration, maximum].join("|");
}

function visibleLcSarItems(klineItems) {
  if (!lcSarState.enabled) return null;
  return alignMetricsToKline(klineItems, lcSarState.items);
}

function sarHoverRows(hit, row) {
  const sar = Number(hit?.sar);
  if (!Number.isFinite(sar)) return [];
  const trend = Number(hit?.trend);
  const color = trend === -1 ? cssVar("--down", "#3dd68c") : cssVar("--up", "#ff5d6c");
  const dir = trend === -1 ? "空" : trend === 1 ? "多" : "";
  const rev = hit?.reversal ? " · 转向" : "";
  const text = `${fmtNum(sar)}${dir ? ` ${dir}` : ""}${rev}`;
  return [row("SAR", `<span style="color:${color}">${escapeHtml(text)}</span>`)];
}

async function refreshLcSar({ force = false } = {}) {
  if (!lcSarState.enabled) {
    lcSarState.items = [];
    lcSarState.key = "";
    lcSarState.error = "";
    lcSarState.loading = false;
    renderLcChart();
    return null;
  }
  const stock = String(code || "").trim();
  const all = lcChartState.allItems || [];
  if (!stock || !all.length) {
    lcSarState.items = [];
    lcSarState.key = "";
    lcSarState.error = "";
    renderLcChart();
    return null;
  }
  const beg = String(all[0]?.time || "").slice(0, 10);
  const end = String(all[all.length - 1]?.time || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(beg) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
    lcSarState.error = "日K日期无效";
    renderLcChart();
    return null;
  }

  const acceleration = LC_SAR_ACCELERATION;
  const maximum = LC_SAR_MAXIMUM;
  lcSarState.acceleration = acceleration;
  lcSarState.maximum = maximum;
  const key = lcSarCacheKey(stock, beg, end, acceleration, maximum);
  if (lcSarState.loading && lcSarState.key === key && !force) {
    return lcSarState.items || null;
  }
  if (!force && key === lcSarState.key && (lcSarState.items || []).length) {
    renderLcChart();
    return lcSarState.items;
  }

  abortLcSar();
  const ac = typeof AbortController !== "undefined" ? new AbortController() : null;
  lcSarState.abort = ac;
  const gen = ++lcSarState.gen;
  lcSarState.key = key;
  lcSarState.beg = beg;
  lcSarState.end = end;
  lcSarState.loading = true;
  lcSarState.error = "";
  renderLcChart();

  try {
    const qs = new URLSearchParams({
      code: stock,
      beg,
      end,
      acceleration: String(acceleration),
      maximum: String(maximum),
      adjust: "qfq",
    });
    const json = await api(`/api/stocks/line-sar?${qs.toString()}`, {
      signal: ac?.signal,
    });
    if (gen !== lcSarState.gen) return null;
    const rows = Array.isArray(json?.data?.items) ? json.data.items : [];
    lcSarState.items = rows.map((row) => ({
      ...row,
      time: String(row?.date || row?.time || "").slice(0, 10),
    }));
    lcSarState.error = "";
    return lcSarState.items;
  } catch (err) {
    if (err?.name === "AbortError") return null;
    if (gen !== lcSarState.gen) return null;
    lcSarState.items = [];
    lcSarState.key = "";
    lcSarState.error = err?.message || String(err) || "SAR 加载失败";
    return null;
  } finally {
    if (gen === lcSarState.gen) {
      lcSarState.loading = false;
      if (lcSarState.abort === ac) lcSarState.abort = null;
      renderLcChart();
      hideLcHoverCard();
    }
  }
}

const LC_BOLL_PERIOD = 20;
const LC_BOLL_K = 2;

const lcBollState = {
  enabled: true,
  period: LC_BOLL_PERIOD,
  k: LC_BOLL_K,
  key: "",
  beg: "",
  end: "",
  loading: false,
  error: "",
  items: [],
  gen: 0,
  abort: null,
};

function syncLcBollToggleUi(enabled = lcBollState.enabled) {
  if (lcEls.bollToggle && lcEls.bollToggle.checked !== Boolean(enabled)) {
    lcEls.bollToggle.checked = Boolean(enabled);
  }
}

function abortLcBoll() {
  if (lcBollState.abort) {
    try {
      lcBollState.abort.abort();
    } catch {
      /* ignore */
    }
    lcBollState.abort = null;
  }
}

function lcBollCacheKey(stock, beg, end, period, k) {
  return [stock || "", beg || "", end || "", period, k].join("|");
}

function visibleLcBollItems(klineItems) {
  if (!lcBollState.enabled) return null;
  return alignMetricsToKline(klineItems, lcBollState.items);
}

function bollHoverRows(hit, row) {
  if (!hit) return [];
  const out = [];
  const mid = Number(hit.mid);
  const upper = Number(hit.upper);
  const lower = Number(hit.lower);
  const pb = Number(hit.pb);
  const bw = Number(hit.bandwidth);
  if (Number.isFinite(upper)) {
    out.push(
      row("上轨", `<span style="color:${LC_BOLL_COLORS.upper}">${escapeHtml(fmtNum(upper))}</span>`)
    );
  }
  if (Number.isFinite(mid)) {
    out.push(
      row("中轨", `<span style="color:${LC_BOLL_COLORS.mid}">${escapeHtml(fmtNum(mid))}</span>`)
    );
  }
  if (Number.isFinite(lower)) {
    out.push(
      row("下轨", `<span style="color:${LC_BOLL_COLORS.lower}">${escapeHtml(fmtNum(lower))}</span>`)
    );
  }
  if (Number.isFinite(pb)) {
    out.push(row("%B", escapeHtml(fmtNum(pb))));
  }
  if (Number.isFinite(bw)) {
    out.push(row("带宽", escapeHtml(fmtNum(bw))));
  }
  return out;
}

function clearLcBollState() {
  lcBollState.items = [];
  lcBollState.key = "";
  lcBollState.error = "";
  lcBollState.loading = false;
}

async function refreshLcBoll({ force = false } = {}) {
  if (!lcBollState.enabled) {
    clearLcBollState();
    renderLcChart();
    return null;
  }
  const stock = String(code || "").trim();
  const all = lcChartState.allItems || [];
  if (!stock || !all.length) {
    clearLcBollState();
    renderLcChart();
    return null;
  }
  const beg = String(all[0]?.time || "").slice(0, 10);
  const end = String(all[all.length - 1]?.time || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(beg) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
    lcBollState.error = "日K日期无效";
    renderLcChart();
    return null;
  }

  const period = LC_BOLL_PERIOD;
  const k = LC_BOLL_K;
  lcBollState.period = period;
  lcBollState.k = k;
  const key = lcBollCacheKey(stock, beg, end, period, k);
  if (lcBollState.loading && lcBollState.key === key && !force) {
    return lcBollState.items || null;
  }
  if (!force && key === lcBollState.key && (lcBollState.items || []).length) {
    renderLcChart();
    return lcBollState.items;
  }

  abortLcBoll();
  const ac = typeof AbortController !== "undefined" ? new AbortController() : null;
  lcBollState.abort = ac;
  const gen = ++lcBollState.gen;
  lcBollState.key = key;
  lcBollState.beg = beg;
  lcBollState.end = end;
  lcBollState.loading = true;
  lcBollState.error = "";
  renderLcChart();

  try {
    const qs = new URLSearchParams({
      code: stock,
      beg,
      end,
      period: String(period),
      k: String(k),
      adjust: "qfq",
    });
    const json = await api(`/api/stocks/line-boll?${qs.toString()}`, {
      signal: ac?.signal,
    });
    if (gen !== lcBollState.gen) return null;
    const rows = Array.isArray(json?.data?.items) ? json.data.items : [];
    lcBollState.items = rows.map((row) => ({
      ...row,
      time: String(row?.date || row?.time || "").slice(0, 10),
    }));
    lcBollState.error = "";
    return lcBollState.items;
  } catch (err) {
    if (err?.name === "AbortError") return null;
    if (gen !== lcBollState.gen) return null;
    lcBollState.items = [];
    lcBollState.key = "";
    lcBollState.error = err?.message || String(err) || "BOLL 加载失败";
    return null;
  } finally {
    if (gen === lcBollState.gen) {
      lcBollState.loading = false;
      if (lcBollState.abort === ac) lcBollState.abort = null;
      renderLcChart();
      hideLcHoverCard();
    }
  }
}

async function refreshLcMacd({ force = false } = {}) {
  if (!isLcMacdFamily()) return null;
  const variant = "macd";
  const label = lcMacdFamilyLabel();
  const stock = String(code || "").trim();
  const all = lcChartState.allItems || [];
  if (!stock || !all.length) {
    lcMacdState.items = [];
    lcMacdState.key = "";
    lcMacdState.error = "";
    lcMacdState.variant = variant;
    renderLcChart();
    return null;
  }
  const beg = String(all[0]?.time || "").slice(0, 10);
  const end = String(all[all.length - 1]?.time || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(beg) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
    lcMacdState.error = "日K日期无效";
    renderLcChart();
    return null;
  }

  const params = readLcMacdParamsFromUi();
  lcMacdState.variant = variant;
  lcMacdState.fast = params.fast;
  lcMacdState.slow = params.slow;
  lcMacdState.signal = params.signal;
  lcMacdState.price = params.price;
  syncLcMacdParamsUi(params);

  const key = lcMacdCacheKey(stock, beg, end, params, variant);
  if (lcMacdState.loading && lcMacdState.key === key && !force) {
    return lcMacdState.items || null;
  }
  if (!force && key === lcMacdState.key && (lcMacdState.items || []).length) {
    renderLcChart();
    return lcMacdState.items;
  }

  abortLcMacd();
  const ac = typeof AbortController !== "undefined" ? new AbortController() : null;
  lcMacdState.abort = ac;
  const gen = ++lcMacdState.gen;
  lcMacdState.key = key;
  lcMacdState.beg = beg;
  lcMacdState.end = end;
  lcMacdState.loading = true;
  lcMacdState.error = "";
  renderLcChart();

  try {
    const qs = new URLSearchParams({
      code: stock,
      beg,
      end,
      fast: String(params.fast),
      slow: String(params.slow),
      signal: String(params.signal),
      adjust: "qfq",
    });
    qs.set("price", params.price);
    const json = await api(`/api/stocks/line-macd?${qs.toString()}`, {
      signal: ac?.signal,
    });
    if (gen !== lcMacdState.gen) return null;
    const rows = Array.isArray(json?.data?.items) ? json.data.items : [];
    lcMacdState.items = rows.map((row) => ({
      ...row,
      time: String(row?.date || row?.time || "").slice(0, 10),
    }));
    lcMacdState.error = "";
    return lcMacdState.items;
  } catch (err) {
    if (err?.name === "AbortError") return null;
    if (gen !== lcMacdState.gen) return null;
    lcMacdState.items = [];
    lcMacdState.key = "";
    lcMacdState.error = err?.message || String(err) || `${label} 加载失败`;
    return null;
  } finally {
    if (gen === lcMacdState.gen) {
      lcMacdState.loading = false;
      if (lcMacdState.abort === ac) lcMacdState.abort = null;
      renderLcChart();
      hideLcHoverCard();
    }
  }
}

async function refreshLcAdx({ force = false } = {}) {
  if (lcComboMetricState !== "adx") return null;
  const stock = String(code || "").trim();
  const all = lcChartState.allItems || [];
  if (!stock || !all.length) {
    clearLcAdxState();
    renderLcChart();
    return null;
  }
  const beg = String(all[0]?.time || "").slice(0, 10);
  const end = String(all[all.length - 1]?.time || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(beg) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
    lcAdxState.error = "日K日期无效";
    renderLcChart();
    return null;
  }

  const period = LC_ADX_PERIOD;
  lcAdxState.period = period;
  const key = lcAdxCacheKey(stock, beg, end, period);
  if (lcAdxState.loading && lcAdxState.key === key && !force) {
    return lcAdxState.items || null;
  }
  if (!force && key === lcAdxState.key && (lcAdxState.items || []).length) {
    renderLcChart();
    return lcAdxState.items;
  }

  abortLcAdx();
  const ac = typeof AbortController !== "undefined" ? new AbortController() : null;
  lcAdxState.abort = ac;
  const gen = ++lcAdxState.gen;
  lcAdxState.key = key;
  lcAdxState.beg = beg;
  lcAdxState.end = end;
  lcAdxState.loading = true;
  lcAdxState.error = "";
  renderLcChart();

  try {
    const qs = new URLSearchParams({
      code: stock,
      beg,
      end,
      period: String(period),
      adjust: "qfq",
    });
    const json = await api(`/api/stocks/line-adx?${qs.toString()}`, {
      signal: ac?.signal,
    });
    if (gen !== lcAdxState.gen) return null;
    const rows = Array.isArray(json?.data?.items) ? json.data.items : [];
    lcAdxState.items = rows.map((row) => ({
      ...row,
      time: String(row?.date || row?.time || "").slice(0, 10),
    }));
    lcAdxState.error = "";
    return lcAdxState.items;
  } catch (err) {
    if (err?.name === "AbortError") return null;
    if (gen !== lcAdxState.gen) return null;
    lcAdxState.items = [];
    lcAdxState.key = "";
    lcAdxState.error = err?.message || String(err) || "ADX 加载失败";
    return null;
  } finally {
    if (gen === lcAdxState.gen) {
      lcAdxState.loading = false;
      if (lcAdxState.abort === ac) lcAdxState.abort = null;
      renderLcChart();
      hideLcHoverCard();
    }
  }
}

async function refreshLcKdj({ force = false } = {}) {
  if (lcComboMetricState !== "kdj") return null;
  const stock = String(code || "").trim();
  const all = lcChartState.allItems || [];
  if (!stock || !all.length) {
    clearLcKdjState();
    renderLcChart();
    return null;
  }
  const beg = String(all[0]?.time || "").slice(0, 10);
  const end = String(all[all.length - 1]?.time || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(beg) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
    lcKdjState.error = "日K日期无效";
    renderLcChart();
    return null;
  }

  const n = LC_KDJ_N;
  const m1 = LC_KDJ_M1;
  const m2 = LC_KDJ_M2;
  const key = lcKdjCacheKey(stock, beg, end, n, m1, m2);
  if (lcKdjState.loading && lcKdjState.key === key && !force) {
    return lcKdjState.items || null;
  }
  if (!force && key === lcKdjState.key && (lcKdjState.items || []).length) {
    renderLcChart();
    return lcKdjState.items;
  }

  abortLcKdj();
  const ac = typeof AbortController !== "undefined" ? new AbortController() : null;
  lcKdjState.abort = ac;
  const gen = ++lcKdjState.gen;
  lcKdjState.key = key;
  lcKdjState.beg = beg;
  lcKdjState.end = end;
  lcKdjState.loading = true;
  lcKdjState.error = "";
  renderLcChart();

  try {
    const qs = new URLSearchParams({
      code: stock,
      beg,
      end,
      n: String(n),
      m1: String(m1),
      m2: String(m2),
      adjust: "qfq",
    });
    const json = await api(`/api/stocks/line-kdj?${qs.toString()}`, {
      signal: ac?.signal,
    });
    if (gen !== lcKdjState.gen) return null;
    const rows = Array.isArray(json?.data?.items) ? json.data.items : [];
    lcKdjState.items = rows.map((row) => ({
      ...row,
      time: String(row?.date || row?.time || "").slice(0, 10),
    }));
    lcKdjState.error = "";
    return lcKdjState.items;
  } catch (err) {
    if (err?.name === "AbortError") return null;
    if (gen !== lcKdjState.gen) return null;
    lcKdjState.items = [];
    lcKdjState.key = "";
    lcKdjState.error = err?.message || String(err) || "KDJ 加载失败";
    return null;
  } finally {
    if (gen === lcKdjState.gen) {
      lcKdjState.loading = false;
      if (lcKdjState.abort === ac) lcKdjState.abort = null;
      renderLcChart();
      hideLcHoverCard();
    }
  }
}

async function refreshLcRsi({ force = false } = {}) {
  if (lcComboMetricState !== "rsi") return null;
  const stock = String(code || "").trim();
  const all = lcChartState.allItems || [];
  if (!stock || !all.length) {
    clearLcRsiState();
    renderLcChart();
    return null;
  }
  const beg = String(all[0]?.time || "").slice(0, 10);
  const end = String(all[all.length - 1]?.time || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(beg) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
    lcRsiState.error = "日K日期无效";
    renderLcChart();
    return null;
  }

  const period = LC_RSI_PERIOD;
  lcRsiState.period = period;
  const key = lcRsiCacheKey(stock, beg, end, period);
  if (lcRsiState.loading && lcRsiState.key === key && !force) {
    return lcRsiState.items || null;
  }
  if (!force && key === lcRsiState.key && (lcRsiState.items || []).length) {
    renderLcChart();
    return lcRsiState.items;
  }

  abortLcRsi();
  const ac = typeof AbortController !== "undefined" ? new AbortController() : null;
  lcRsiState.abort = ac;
  const gen = ++lcRsiState.gen;
  lcRsiState.key = key;
  lcRsiState.beg = beg;
  lcRsiState.end = end;
  lcRsiState.loading = true;
  lcRsiState.error = "";
  renderLcChart();

  try {
    const qs = new URLSearchParams({
      code: stock,
      beg,
      end,
      period: String(period),
      adjust: "qfq",
    });
    const json = await api(`/api/stocks/line-rsi?${qs.toString()}`, {
      signal: ac?.signal,
    });
    if (gen !== lcRsiState.gen) return null;
    const rows = Array.isArray(json?.data?.items) ? json.data.items : [];
    lcRsiState.items = rows.map((row) => ({
      ...row,
      time: String(row?.date || row?.time || "").slice(0, 10),
    }));
    lcRsiState.error = "";
    return lcRsiState.items;
  } catch (err) {
    if (err?.name === "AbortError") return null;
    if (gen !== lcRsiState.gen) return null;
    lcRsiState.items = [];
    lcRsiState.key = "";
    lcRsiState.error = err?.message || String(err) || "RSI 加载失败";
    return null;
  } finally {
    if (gen === lcRsiState.gen) {
      lcRsiState.loading = false;
      if (lcRsiState.abort === ac) lcRsiState.abort = null;
      renderLcChart();
      hideLcHoverCard();
    }
  }
}

async function refreshLcCci({ force = false } = {}) {
  if (lcComboMetricState !== "cci") return null;
  const stock = String(code || "").trim();
  const all = lcChartState.allItems || [];
  if (!stock || !all.length) {
    clearLcCciState();
    renderLcChart();
    return null;
  }
  const beg = String(all[0]?.time || "").slice(0, 10);
  const end = String(all[all.length - 1]?.time || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(beg) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
    lcCciState.error = "日K日期无效";
    renderLcChart();
    return null;
  }

  const period = LC_CCI_PERIOD;
  lcCciState.period = period;
  const key = lcCciCacheKey(stock, beg, end, period);
  if (lcCciState.loading && lcCciState.key === key && !force) {
    return lcCciState.items || null;
  }
  if (!force && key === lcCciState.key && (lcCciState.items || []).length) {
    renderLcChart();
    return lcCciState.items;
  }

  abortLcCci();
  const ac = typeof AbortController !== "undefined" ? new AbortController() : null;
  lcCciState.abort = ac;
  const gen = ++lcCciState.gen;
  lcCciState.key = key;
  lcCciState.beg = beg;
  lcCciState.end = end;
  lcCciState.loading = true;
  lcCciState.error = "";
  renderLcChart();

  try {
    const qs = new URLSearchParams({
      code: stock,
      beg,
      end,
      period: String(period),
      adjust: "qfq",
    });
    const json = await api(`/api/stocks/line-cci?${qs.toString()}`, {
      signal: ac?.signal,
    });
    if (gen !== lcCciState.gen) return null;
    const rows = Array.isArray(json?.data?.items) ? json.data.items : [];
    lcCciState.items = rows.map((row) => ({
      ...row,
      time: String(row?.date || row?.time || "").slice(0, 10),
    }));
    lcCciState.error = "";
    return lcCciState.items;
  } catch (err) {
    if (err?.name === "AbortError") return null;
    if (gen !== lcCciState.gen) return null;
    lcCciState.items = [];
    lcCciState.key = "";
    lcCciState.error = err?.message || String(err) || "CCI 加载失败";
    return null;
  } finally {
    if (gen === lcCciState.gen) {
      lcCciState.loading = false;
      if (lcCciState.abort === ac) lcCciState.abort = null;
      renderLcChart();
      hideLcHoverCard();
    }
  }
}

async function refreshLcNatr({ force = false } = {}) {
  if (lcComboMetricState !== "natr") return null;
  const stock = String(code || "").trim();
  const all = lcChartState.allItems || [];
  if (!stock || !all.length) {
    clearLcNatrState();
    renderLcChart();
    return null;
  }
  const beg = String(all[0]?.time || "").slice(0, 10);
  const end = String(all[all.length - 1]?.time || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(beg) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
    lcNatrState.error = "日K日期无效";
    renderLcChart();
    return null;
  }

  const period = LC_NATR_PERIOD;
  lcNatrState.period = period;
  const key = lcNatrCacheKey(stock, beg, end, period);
  if (lcNatrState.loading && lcNatrState.key === key && !force) {
    return lcNatrState.items || null;
  }
  if (!force && key === lcNatrState.key && (lcNatrState.items || []).length) {
    renderLcChart();
    return lcNatrState.items;
  }

  abortLcNatr();
  const ac = typeof AbortController !== "undefined" ? new AbortController() : null;
  lcNatrState.abort = ac;
  const gen = ++lcNatrState.gen;
  lcNatrState.key = key;
  lcNatrState.beg = beg;
  lcNatrState.end = end;
  lcNatrState.loading = true;
  lcNatrState.error = "";
  renderLcChart();

  try {
    const qs = new URLSearchParams({
      code: stock,
      beg,
      end,
      period: String(period),
      adjust: "qfq",
    });
    const json = await api(`/api/stocks/line-natr?${qs.toString()}`, {
      signal: ac?.signal,
    });
    if (gen !== lcNatrState.gen) return null;
    const rows = Array.isArray(json?.data?.items) ? json.data.items : [];
    lcNatrState.items = rows.map((row) => ({
      ...row,
      time: String(row?.date || row?.time || "").slice(0, 10),
    }));
    lcNatrState.error = "";
    return lcNatrState.items;
  } catch (err) {
    if (err?.name === "AbortError") return null;
    if (gen !== lcNatrState.gen) return null;
    lcNatrState.items = [];
    lcNatrState.key = "";
    lcNatrState.error = err?.message || String(err) || "NATR 加载失败";
    return null;
  } finally {
    if (gen === lcNatrState.gen) {
      lcNatrState.loading = false;
      if (lcNatrState.abort === ac) lcNatrState.abort = null;
      renderLcChart();
      hideLcHoverCard();
    }
  }
}

async function refreshLcAdl({ force = false } = {}) {
  if (lcComboMetricState !== "adl") return null;
  const stock = String(code || "").trim();
  const all = lcChartState.allItems || [];
  if (!stock || !all.length) {
    clearLcAdlState();
    renderLcChart();
    return null;
  }
  const beg = String(all[0]?.time || "").slice(0, 10);
  const end = String(all[all.length - 1]?.time || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(beg) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
    lcAdlState.error = "日K日期无效";
    renderLcChart();
    return null;
  }

  const key = lcAdlCacheKey(stock, beg, end);
  if (lcAdlState.loading && lcAdlState.key === key && !force) {
    return lcAdlState.items || null;
  }
  if (!force && key === lcAdlState.key && (lcAdlState.items || []).length) {
    renderLcChart();
    return lcAdlState.items;
  }

  abortLcAdl();
  const ac = typeof AbortController !== "undefined" ? new AbortController() : null;
  lcAdlState.abort = ac;
  const gen = ++lcAdlState.gen;
  lcAdlState.key = key;
  lcAdlState.beg = beg;
  lcAdlState.end = end;
  lcAdlState.loading = true;
  lcAdlState.error = "";
  renderLcChart();

  try {
    const qs = new URLSearchParams({
      code: stock,
      beg,
      end,
      adjust: "qfq",
    });
    const json = await api(`/api/stocks/line-adl?${qs.toString()}`, {
      signal: ac?.signal,
    });
    if (gen !== lcAdlState.gen) return null;
    const rows = Array.isArray(json?.data?.items) ? json.data.items : [];
    lcAdlState.items = rows.map((row) => ({
      ...row,
      time: String(row?.date || row?.time || "").slice(0, 10),
    }));
    lcAdlState.error = "";
    return lcAdlState.items;
  } catch (err) {
    if (err?.name === "AbortError") return null;
    if (gen !== lcAdlState.gen) return null;
    lcAdlState.items = [];
    lcAdlState.key = "";
    lcAdlState.error = err?.message || String(err) || "ADL 加载失败";
    return null;
  } finally {
    if (gen === lcAdlState.gen) {
      lcAdlState.loading = false;
      if (lcAdlState.abort === ac) lcAdlState.abort = null;
      renderLcChart();
      hideLcHoverCard();
    }
  }
}

async function refreshLcCmf({ force = false } = {}) {
  if (lcComboMetricState !== "cmf") return null;
  const stock = String(code || "").trim();
  const all = lcChartState.allItems || [];
  if (!stock || !all.length) {
    clearLcCmfState();
    renderLcChart();
    return null;
  }
  const beg = String(all[0]?.time || "").slice(0, 10);
  const end = String(all[all.length - 1]?.time || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(beg) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
    lcCmfState.error = "日K日期无效";
    renderLcChart();
    return null;
  }

  const period = LC_CMF_PERIOD;
  lcCmfState.period = period;
  const key = lcCmfCacheKey(stock, beg, end, period);
  if (lcCmfState.loading && lcCmfState.key === key && !force) {
    return lcCmfState.items || null;
  }
  if (!force && key === lcCmfState.key && (lcCmfState.items || []).length) {
    renderLcChart();
    return lcCmfState.items;
  }

  abortLcCmf();
  const ac = typeof AbortController !== "undefined" ? new AbortController() : null;
  lcCmfState.abort = ac;
  const gen = ++lcCmfState.gen;
  lcCmfState.key = key;
  lcCmfState.beg = beg;
  lcCmfState.end = end;
  lcCmfState.loading = true;
  lcCmfState.error = "";
  renderLcChart();

  try {
    const qs = new URLSearchParams({
      code: stock,
      beg,
      end,
      period: String(period),
      adjust: "qfq",
    });
    const json = await api(`/api/stocks/line-cmf?${qs.toString()}`, {
      signal: ac?.signal,
    });
    if (gen !== lcCmfState.gen) return null;
    const rows = Array.isArray(json?.data?.items) ? json.data.items : [];
    lcCmfState.items = rows.map((row) => ({
      ...row,
      time: String(row?.date || row?.time || "").slice(0, 10),
    }));
    lcCmfState.error = "";
    return lcCmfState.items;
  } catch (err) {
    if (err?.name === "AbortError") return null;
    if (gen !== lcCmfState.gen) return null;
    lcCmfState.items = [];
    lcCmfState.key = "";
    lcCmfState.error = err?.message || String(err) || "CMF 加载失败";
    return null;
  } finally {
    if (gen === lcCmfState.gen) {
      lcCmfState.loading = false;
      if (lcCmfState.abort === ac) lcCmfState.abort = null;
      renderLcChart();
      hideLcHoverCard();
    }
  }
}

function drawMacdPane(ctx, layout, items, colors, hoverIndex) {
  const n = items.length;
  if (!n) return false;
  const { price } = layout;
  const values = [];
  for (const d of items) {
    for (const k of ["dif", "dea", "macd"]) {
      const v = Number(d?.[k]);
      if (Number.isFinite(v)) values.push(v);
    }
  }
  if (!values.length) return false;

  const absVals = values.map((v) => Math.abs(v)).sort((a, b) => a - b);
  const p95 = quantile(absVals, 0.95);
  const peak = absVals.length ? absVals[absVals.length - 1] : 0;
  const maxAbs = Math.max(p95 ?? peak, 1e-6);
  const priceScale = buildPriceScale(-maxAbs, maxAbs, {
    tickCount: priceScaleTickCount(price.h),
    padRatio: 0.08,
    center: 0,
  });
  const yAt = (p) =>
    price.y + ((priceScale.max - p) / (priceScale.max - priceScale.min || 1)) * price.h;
  const yZero = yAt(0);
  const slot = price.w / n;
  const gap = Math.min(3, slot * 0.22);
  const barW = Math.max(1, slot - gap);
  const xAt = (i) => price.x + (i + 0.5) * slot;

  const yTicks = (priceScale.ticks || []).map(yAt);
  const xTicks = [0, 0.5, 1].map((t) => price.x + price.w * t);
  drawGrid(ctx, price, yTicks, xTicks, colors);

  ctx.save();
  ctx.strokeStyle = colors.muted || "#8494a8";
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(price.x, yZero);
  ctx.lineTo(price.x + price.w, yZero);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  ctx.save();
  ctx.fillStyle = colors.muted || "#8494a8";
  ctx.font = '10px "JetBrains Mono", Consolas, monospace';
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const frac of [-1, 0, 1]) {
    const v = frac * maxAbs;
    const label = Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2);
    ctx.fillText(label, price.x - 6, yAt(v));
  }
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(price.x, price.y, price.w, price.h);
  ctx.clip();

  for (let i = 0; i < n; i += 1) {
    const macd = Number(items[i]?.macd);
    if (!Number.isFinite(macd)) continue;
    const active = hoverIndex == null || hoverIndex === i;
    const x = price.x + i * slot + (slot - barW) / 2;
    const y1 = yAt(Math.max(-maxAbs, Math.min(maxAbs, macd)));
    const top = Math.min(yZero, y1);
    const h = Math.max(1, Math.abs(y1 - yZero));
    if (active && hoverIndex === i) {
      ctx.fillStyle = "rgba(232, 238, 247, 0.06)";
      ctx.fillRect(price.x + i * slot, price.y, slot, price.h);
    }
    const up = macd >= 0;
    const base = up ? colors.up || "#e63946" : colors.down || "#2a9d8f";
    ctx.fillStyle = active ? base : `${base}99`;
    ctx.fillRect(x, top, barW, h);
  }

  const strokeLine = (key, color) => {
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < n; i += 1) {
      const v = Number(items[i]?.[key]);
      if (!Number.isFinite(v)) {
        started = false;
        continue;
      }
      const x = xAt(i);
      const y = yAt(Math.max(-maxAbs, Math.min(maxAbs, v)));
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  };
  strokeLine("dif", LC_MACD_DIF_COLOR);
  strokeLine("dea", LC_MACD_DEA_COLOR);
  ctx.restore();

  if (hoverIndex != null && hoverIndex >= 0 && hoverIndex < n) {
    const x = xAt(hoverIndex);
    ctx.save();
    ctx.strokeStyle = colors.cross;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x, price.y);
    ctx.lineTo(x, price.y + price.h);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const [key, color] of [
      ["dif", LC_MACD_DIF_COLOR],
      ["dea", LC_MACD_DEA_COLOR],
    ]) {
      const v = Number(items[hoverIndex]?.[key]);
      if (!Number.isFinite(v)) continue;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, yAt(Math.max(-maxAbs, Math.min(maxAbs, v))), 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  return true;
}

function fmtMacdNum(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return "—";
  const abs = Math.abs(v);
  if (abs >= 100) return v.toFixed(1);
  if (abs >= 10) return v.toFixed(2);
  return v.toFixed(3);
}

function macdHoverRows(hit, row, { histLabel = "MACD" } = {}) {
  if (!hit) return [];
  const rows = [];
  if (hit.dif != null && Number.isFinite(Number(hit.dif))) {
    rows.push(
      row("DIF", `<span style="color:${LC_MACD_DIF_COLOR}">${escapeHtml(fmtMacdNum(hit.dif))}</span>`)
    );
  }
  if (hit.dea != null && Number.isFinite(Number(hit.dea))) {
    rows.push(
      row("DEA", `<span style="color:${LC_MACD_DEA_COLOR}">${escapeHtml(fmtMacdNum(hit.dea))}</span>`)
    );
  }
  if (hit.macd != null && Number.isFinite(Number(hit.macd))) {
    const n = Number(hit.macd);
    const cls = n > 0 ? "change-up" : n < 0 ? "change-down" : "";
    rows.push(row(histLabel, `<span class="${cls}">${escapeHtml(fmtMacdNum(n))}</span>`));
  }
  return rows;
}

function adxHoverRows(hit, row) {
  if (!hit) return [];
  const rows = [];
  for (const [key, label] of [
    ["adx", "ADX"],
    ["plus_di", "+DI"],
    ["minus_di", "-DI"],
  ]) {
    const v = Number(hit[key]);
    if (!Number.isFinite(v)) continue;
    rows.push(
      row(label, `<span style="color:${TECH_LINE_COLORS[key]}">${escapeHtml(technicalFmtNum(v))}</span>`)
    );
  }
  return rows;
}

function kdjHoverRows(hit, row) {
  if (!hit) return [];
  const rows = [];
  for (const [key, label] of [
    ["k", "K"],
    ["d", "D"],
    ["j", "J"],
  ]) {
    const v = Number(hit[key]);
    if (!Number.isFinite(v)) continue;
    rows.push(
      row(label, `<span style="color:${TECH_LINE_COLORS[key]}">${escapeHtml(technicalFmtNum(v))}</span>`)
    );
  }
  return rows;
}

function rsiHoverRows(hit, row) {
  if (!hit) return [];
  const rows = [];
  const v = Number(hit.rsi);
  if (Number.isFinite(v)) {
    rows.push(
      row("RSI", `<span style="color:${TECH_LINE_COLORS.rsi}">${escapeHtml(technicalFmtNum(v))}</span>`)
    );
  }
  return rows;
}

function cciHoverRows(hit, row) {
  if (!hit) return [];
  const rows = [];
  const v = Number(hit.cci);
  if (Number.isFinite(v)) {
    rows.push(
      row("CCI", `<span style="color:${TECH_LINE_COLORS.cci}">${escapeHtml(technicalFmtNum(v))}</span>`)
    );
  }
  return rows;
}

function natrHoverRows(hit, row) {
  if (!hit) return [];
  const rows = [];
  const v = Number(hit.natr);
  if (Number.isFinite(v)) {
    rows.push(
      row("NATR", `<span style="color:${TECH_LINE_COLORS.natr}">${escapeHtml(technicalFmtNum(v))}</span>`)
    );
  }
  return rows;
}

function adlHoverRows(hit, row) {
  if (!hit) return [];
  const rows = [];
  const v = Number(hit.adl);
  if (Number.isFinite(v)) {
    rows.push(
      row("ADL", `<span style="color:${TECH_LINE_COLORS.adl}">${escapeHtml(technicalFmtNum(v))}</span>`)
    );
  }
  return rows;
}

function cmfHoverRows(hit, row) {
  if (!hit) return [];
  const rows = [];
  const v = Number(hit.cmf);
  if (Number.isFinite(v)) {
    rows.push(
      row("CMF", `<span style="color:${TECH_LINE_COLORS.cmf}">${escapeHtml(technicalFmtNum(v))}</span>`)
    );
  }
  return rows;
}

async function refreshLcComparePane({ force = false } = {}) {
  if (lcComboMetricState !== "compare") return;
  void refreshLcUndulate({ force });
  void refreshLcEvaluate({ force });
  const sync =
    window.LineCompare?.syncPaneWithKline ||
    (window.LineCompare?.ensurePane
      ? ({ code: c, items, index, force: f }) => {
          const list = Array.isArray(items) ? items : [];
          if (!list.length) return Promise.resolve();
          const beg = String(list[0]?.time || "").slice(0, 10);
          const end = String(list[list.length - 1]?.time || "").slice(0, 10);
          return window.LineCompare.ensurePane({ code: c, beg, end, index, force: f });
        }
      : null);
  if (!sync) {
    renderLcChart();
    return;
  }
  window.LineCompare.fillIndexSelect?.();
  window.LineCompare.fillFactorSelect?.();
  const all = lcChartState.allItems || [];
  if (!code || !all.length) {
    renderLcChart();
    return;
  }
  const index = String(lcEls.compareIndexSelect?.value || "000001").trim() || "000001";
  const factor = String(lcEls.compareFactorSelect?.value || "close").trim() || "close";
  window.LineCompare.setPaneFactor?.(factor);
  // 必须按日 K 已加载的全部交易日同步，不能只算可见窗口
  const pending = sync({
    code,
    items: all,
    index,
    force,
  });
  renderLcChart();
  await pending;
  renderLcChart();
  hideLcHoverCard();
}

/** 研判 K线分析：四价相对基准收盘的波动统计（区间=已点选区间，否则可见窗口） */
async function refreshLcUndulate({ force = false } = {}) {
  if (!document.getElementById("lcUndulateBox")) return;
  const sync = window.LineCompare?.syncUndulateWithKline;
  if (typeof sync !== "function" || !code) return;
  const all = lcChartState.allItems || [];
  if (!all.length) return;
  const pick = lcChartState.rangePick || {};
  let beg = "";
  let end = "";
  if (pick.a) {
    const lo = pick.b && pick.b < pick.a ? pick.b : pick.a;
    const hi = pick.b && pick.b < pick.a ? pick.a : pick.b;
    beg = lo;
    end = hi || undefined;
  } else {
    const win = lcChartViewWindow().items || [];
    if (!win.length) return;
    beg = String(win[0]?.time || "").slice(0, 10);
    end = String(win[win.length - 1]?.time || "").slice(0, 10);
  }
  try {
    await sync({ code, items: all, beg, end, force });
  } catch {
    /* 统计失败不阻塞主图 */
  }
}

/** 现价：日K全序列末日收盘（无则取可见窗口末日） */
function lcCurrentPrice() {
  const all = lcChartState.allItems || [];
  const win = lcChartState.items || [];
  const src = all.length ? all : win;
  if (!src.length) return null;
  const last = src[src.length - 1];
  const p = Number(last?.close);
  return Number.isFinite(p) ? p : null;
}

/** 研判 K线分析：四价波动（稳定区间 + 偏离分，数据来自 line-evaluate） */
function refreshLcPvAxes({ force = false } = {}) {
  if (force) {
    void refreshLcEvaluate({ force: true });
    return;
  }
  renderLcPvAxes();
}

/** 侧栏区间：优先点选区间；仅点起点时取可见窗口首日→起点；否则可见窗口 */
function lcPositionRange() {
  const pick = lcChartState.rangePick || {};
  if (pick.a && pick.b) {
    const lo = pick.a <= pick.b ? pick.a : pick.b;
    const hi = pick.a <= pick.b ? pick.b : pick.a;
    return { beg: lo, end: hi };
  }
  const win = lcChartViewWindow().items || [];
  const winBeg = win.length ? String(win[0]?.time || "").slice(0, 10) : "";
  if (pick.a) {
    return { beg: winBeg || pick.a, end: pick.a };
  }
  if (!win.length) return null;
  return {
    beg: winBeg,
    end: String(win[win.length - 1]?.time || "").slice(0, 10),
  };
}

let lcUndulateTimer = 0;
let lcEvaluateTimer = 0;

/** 四价前低 / 四价波动评估（/api/stocks/line-evaluate） */
const lcEvaluateState = {
  loading: false,
  error: "",
  pack: null,
  key: "",
  gen: 0,
};

/** 视窗变化后延迟同步（原波动统计已移除，现刷新技术结论），避免拖动/缩放时请求风暴 */
function scheduleLcUndulate(delay = 320) {
  if (!lcChartState.visible) return;
  if (document.getElementById("lcUndulateBox")) {
    window.clearTimeout(lcUndulateTimer);
    lcUndulateTimer = window.setTimeout(() => {
      void refreshLcUndulate();
    }, delay);
    scheduleLcEvaluate(delay);
  }
  scheduleLcConclusion(delay);
}

/** 视窗/点选变化后延迟刷新四价前低评估 */
function scheduleLcEvaluate(delay = 320) {
  if (!lcChartState.visible) return;
  if (!document.getElementById("lcExtremumBox")) return;
  window.clearTimeout(lcEvaluateTimer);
  lcEvaluateTimer = window.setTimeout(() => {
    void refreshLcEvaluate();
  }, delay);
}

/** 将日K视窗滚到指定交易日附近 */
function jumpLcChartToDate(date) {
  const target = String(date || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(target)) return false;
  const all = lcChartState.allItems || [];
  const abs = all.findIndex((d) => String(d?.time || "").slice(0, 10) === target);
  if (abs < 0) return false;
  const size = Math.max(1, Number(lcChartState.viewSize) || 90);
  const nextStart = Math.max(0, abs - Math.floor(size / 2));
  setLcChartViewStart(nextStart, { render: true });
  return true;
}

function bindLcPvAxes() {
  const body = lcEls.undulateStats || document.getElementById("lcUndulateStats");
  if (!body || body.dataset.evalJumpBound === "1") return;
  body.dataset.evalJumpBound = "1";
  body.addEventListener("click", (ev) => {
    const btn = ev.target.closest?.("button[data-lc-ext-jump]");
    if (!btn) return;
    const day = btn.getAttribute("data-lc-ext-jump") || "";
    jumpLcChartToDate(day);
  });
}

function bindLcEvaluate() {
  const body = lcEls.extremumBody || document.getElementById("lcExtremumBody");
  if (!body || body.dataset.bound === "1") return;
  body.dataset.bound = "1";
  body.addEventListener("click", (ev) => {
    const btn = ev.target.closest?.("button[data-lc-ext-jump]");
    if (!btn) return;
    const day = btn.getAttribute("data-lc-ext-jump") || "";
    jumpLcChartToDate(day);
  });
}

/**
 * 现价评分：最近的谷分 × (1 − |相对价距|)。
 * 相对价距 dist_rel = (现价 − 谷) / 谷，取绝对值；|dist_rel|≥1 时现价分为 0。
 * 「最近」= 相对价距绝对值最小的谷（不再限定谷价低于现价）。
 */
function lcNearTroughComposite(nowPrice, troughScores) {
  const now = Number(nowPrice);
  if (!Number.isFinite(now) || now <= 0) return null;
  const list = Array.isArray(troughScores) ? troughScores : [];
  let best = null;
  for (const row of list) {
    const price = Number(row?.price);
    if (!Number.isFinite(price) || price <= 0) continue;
    const distRel = (now - price) / price;
    const absDistRel = Math.abs(distRel);
    if (!best || absDistRel < best.absDistRel) {
      best = { row, price, distRel, absDistRel };
    }
  }
  if (!best) return null;
  const valleyScore = Number(best.row.score);
  const scoreValley = Number.isFinite(valleyScore) ? Math.max(0, valleyScore) : 0;
  const factor = Math.max(0, 1 - best.absDistRel);
  const score = scoreValley * factor;
  return {
    date: String(best.row.date || "").slice(0, 10),
    price: best.price,
    index: best.row.index,
    valleyScore: roundLcPv(scoreValley, 2),
    distRel: roundLcPv(best.absDistRel, 6),
    distPct: roundLcPv(best.absDistRel * 100, 2),
    distAbs: roundLcPv(Math.abs(now - best.price), 4),
    factor: roundLcPv(factor, 4),
    score: roundLcPv(score, 2),
  };
}

function roundLcPv(n, digits = 2) {
  const x = Number(n);
  if (!Number.isFinite(x)) return 0;
  const p = 10 ** digits;
  return Math.round(x * p) / p;
}

const LC_EVAL_FACTOR_LABEL = {
  open: "开盘价",
  high: "最高价",
  low: "最低价",
  close: "收盘价",
  all: "四价",
};

function lcEvalJumpBtn(day, label) {
  const d = String(day || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return escapeHtml(label || d || "—");
  return `<button type="button" class="lc-eval-jump" data-lc-ext-jump="${escapeHtml(d)}" title="定位到 ${escapeHtml(d)}">${escapeHtml(label || d)}</button>`;
}

function lcEvalFmtScore(v, digits = 1) {
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  return digits === 0 ? String(Math.round(n)) : n.toFixed(digits);
}

/** 谷序列：与走势图同源（chartState）；图尚未就绪时才回退 evaluate */
function lcEvalTroughScores(pack) {
  const fromChart = chartState.troughScores;
  if (Array.isArray(fromChart) && fromChart.length) return fromChart;
  const extrema = Array.isArray(chartState.extrema) ? chartState.extrema : [];
  const fromMarks = extrema
    .filter((e) => e?.type === "trough")
    .map((e) => ({
      date: e.date,
      price: e.price,
      index: e.index,
      score: e.score ?? 50,
      score_price: e.score_price,
      score_days: e.score_days,
      score_gap: e.score_gap,
      side_days: e.side_days,
      gap_max: e.gap_max,
      label: e.label || "波谷",
    }));
  if (fromMarks.length) return fromMarks;
  const fromPack = pack?.score?.trough_scores;
  if (Array.isArray(fromPack) && fromPack.length) return fromPack;
  return [];
}

/** 与四价统计同款的 metric 格子；`html` 为真时 value 不当纯文本转义（用于日期跳转按钮） */
function lcUndMetricCellHtml(m) {
  const val = m.html ? m.v : escapeHtml(m.v == null ? "—" : String(m.v));
  return `<div class="lc-und-metric${m.primary ? " is-primary" : ""}"${m.title ? ` title="${escapeHtml(m.title)}"` : ""}>
    <em>${escapeHtml(m.k)}</em><b${m.tone ? ` class="${m.tone}"` : ""}>${val}</b>
  </div>`;
}

/** 稳定区间行 HTML（与个股/指数同框） */
function lcEvalRangeStatHtml() {
  const pack = lcEvaluateState.pack;
  const loading = !!lcEvaluateState.loading;
  const err = lcEvaluateState.error;

  if (loading && !pack) {
    return `<div class="lc-und-stat lc-und-stat--eval" data-series="eval">
      <div class="lc-und-stat-head"><span class="lc-und-stat-dot" aria-hidden="true"></span><strong>稳定区间</strong></div>
      <div class="lc-und-stat-empty">加载中…</div>
    </div>`;
  }
  if (err && !pack) {
    return `<div class="lc-und-stat lc-und-stat--eval" data-series="eval">
      <div class="lc-und-stat-head"><span class="lc-und-stat-dot" aria-hidden="true"></span><strong>稳定区间</strong></div>
      <div class="lc-und-stat-empty is-error">${escapeHtml(err)}</div>
    </div>`;
  }
  if (!pack) {
    return `<div class="lc-und-stat lc-und-stat--eval" data-series="eval">
      <div class="lc-und-stat-head"><span class="lc-und-stat-dot" aria-hidden="true"></span><strong>稳定区间</strong></div>
      <div class="lc-und-stat-empty">等待日K窗口…</div>
    </div>`;
  }
  if (!pack.found) {
    return `<div class="lc-und-stat lc-und-stat--eval" data-series="eval">
      <div class="lc-und-stat-head"><span class="lc-und-stat-dot" aria-hidden="true"></span><strong>稳定区间</strong></div>
      <div class="lc-und-stat-empty">${escapeHtml(pack.message || "未找到满足条件的区间")}</div>
    </div>`;
  }

  const rng = pack.range || {};
  const base = rng.base || {};
  const div = pack.divergence || {};
  const dirs = div.dirs || {};
  const baseDay = String(base.date || "").slice(0, 10);
  const begDay = String(rng.beg || "").slice(0, 10);
  const endDay = String(rng.end || "").slice(0, 10);
  const days =
    rng.count == null || !Number.isFinite(Number(rng.count)) ? "—" : String(rng.count);
  const upDown =
    dirs.stock_up_index_down == null || !Number.isFinite(Number(dirs.stock_up_index_down))
      ? "—"
      : String(dirs.stock_up_index_down);
  const downUp =
    dirs.stock_down_index_up == null || !Number.isFinite(Number(dirs.stock_down_index_up))
      ? "—"
      : String(dirs.stock_down_index_up);
  const divScore =
    div.error || div.score == null || !Number.isFinite(Number(div.score))
      ? "—"
      : Number(div.score).toFixed(1);
  const baseClose = base.close != null ? fmtNum(base.close) : "—";
  const shortDay = (d) => {
    const s = String(d || "").slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.slice(5) : s || "—";
  };
  const metrics = [
    {
      k: "基准日期",
      v: lcEvalJumpBtn(baseDay, shortDay(baseDay)),
      html: true,
      title: `基准 ${baseDay || "—"} · 收盘 ${baseClose}`,
    },
    {
      k: "开始日期",
      v: lcEvalJumpBtn(begDay, shortDay(begDay)),
      html: true,
      title: begDay || "",
    },
    {
      k: "结束日期",
      v: lcEvalJumpBtn(endDay, shortDay(endDay)),
      html: true,
      title: endDay || "",
    },
    { k: "天数", v: days, title: "稳定区间交易日数" },
    {
      k: "股涨指跌",
      v: upDown,
      tone: upDown !== "—" && Number(upDown) > 0 ? "change-up" : "",
      title: "股涨指跌天数",
    },
    {
      k: "股跌指涨",
      v: downUp,
      tone: downUp !== "—" && Number(downUp) > 0 ? "change-down" : "",
      title: "股跌指涨天数",
    },
    {
      k: "偏离分",
      v: divScore,
      primary: true,
      title: div.error
        ? String(div.error)
        : `反向 ${div.reverse_count ?? 0}/${div.count ?? 0}`,
    },
  ];

  return `<div class="lc-und-stat lc-und-stat--eval" data-series="eval" aria-label="稳定区间与偏离分">
    <div class="lc-und-stat-head">
      <span class="lc-und-stat-dot" aria-hidden="true"></span>
      <strong>稳定区间</strong>
    </div>
    <div class="lc-und-stat-metrics lc-und-stat-metrics--eval">
      ${metrics.map(lcUndMetricCellHtml).join("")}
    </div>
  </div>`;
}

/** 四价波动：把稳定区间写入与个股/指数同一框内的挂载点 */
function renderLcPvAxes() {
  bindLcPvAxes();
  const metaEl = lcEls.undulateMeta || document.getElementById("lcUndulateMeta");
  const pack = lcEvaluateState.pack;
  const loading = !!lcEvaluateState.loading;
  const err = lcEvaluateState.error;

  if (metaEl) {
    if (loading && !pack) {
      metaEl.textContent = "加载评估…";
    } else if (!pack && err) {
      metaEl.textContent = err;
    } else if (!pack) {
      metaEl.textContent = "基准 · 起止 · 天数 · 偏离";
    } else if (!pack.found) {
      metaEl.textContent = pack.message || "未找到满足条件的区间";
    } else {
      const band = Number(pack.band);
      const bandTxt = Number.isFinite(band) ? `±${(band * 100).toFixed(0)}%` : "±9%";
      const factorLab = LC_EVAL_FACTOR_LABEL[pack.factor] || pack.factor || "收盘价";
      metaEl.textContent = `${bandTxt} · ${factorLab}${loading ? " · 更新中…" : ""}`;
    }
  }

  const html = lcEvalRangeStatHtml();
  const mounts = document.querySelectorAll("#lcUndulateStats [data-lc-und-eval]");
  if (!mounts.length) {
    buildLcUndulateCards();
  }
  document.querySelectorAll("#lcUndulateStats [data-lc-und-eval]").forEach((el) => {
    el.innerHTML = html;
  });
}

/** 四价前低：谷值表（日期 / 价格 / 天数 / 差距 / 总分） */
function renderLcEvaluate() {
  bindLcEvaluate();
  const box = lcEls.extremumBody || document.getElementById("lcExtremumBody");
  const metaEl = lcEls.extremumMeta || document.getElementById("lcExtremumMeta");
  if (!box) return;

  const pack = lcEvaluateState.pack;
  const loading = !!lcEvaluateState.loading;
  const err = lcEvaluateState.error;
  const troughs = lcEvalTroughScores(pack);
  const nowPrice = lcCurrentPrice();
  const near = lcNearTroughComposite(nowPrice, troughs);
  const targetDate = String(pack?.score?.target?.date || "").slice(0, 10);
  const nearDate = String(near?.date || "").slice(0, 10);

  if (metaEl) {
    if (loading && !pack) {
      metaEl.textContent = "加载评估…";
    } else if (!pack && err) {
      metaEl.textContent = err;
    } else if (!pack && !troughs.length) {
      metaEl.textContent = "日期 · 价格 · 天数 · 差距 · 总分";
    } else {
      const n = troughs.length;
      metaEl.textContent = `谷 ${n}${loading ? " · 更新中…" : ""}`;
    }
  }

  if (loading && !pack && !troughs.length) {
    box.innerHTML = `<p class="muted lc-undulate-note">加载中…</p>`;
    return;
  }
  if (err && !pack && !troughs.length) {
    box.innerHTML = `<p class="error lc-undulate-note">${escapeHtml(err)}</p>`;
    return;
  }
  if (!pack && !troughs.length) {
    box.innerHTML = `<p class="muted lc-undulate-note">等待日K窗口…</p>`;
    return;
  }
  if (pack && !pack.found && !troughs.length) {
    box.innerHTML = `<div class="lc-eval"><p class="lc-eval-miss">${escapeHtml(pack.message || "未找到满足条件的区间")}</p></div>`;
    return;
  }

  const sorted = troughs
    .slice()
    .sort((a, b) => {
      const sa = Number(a?.score);
      const sb = Number(b?.score);
      const va = Number.isFinite(sa) ? sa : -Infinity;
      const vb = Number.isFinite(sb) ? sb : -Infinity;
      if (vb !== va) return vb - va;
      return String(b?.date || "").localeCompare(String(a?.date || ""));
    });

  const fmtDays = (v) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return "—";
    return Number.isInteger(n) ? String(n) : n.toFixed(1);
  };
  const fmtGap = (v) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return "—";
    return `${(n * 100).toFixed(1)}%`;
  };

  const tableHtml = sorted.length
    ? `<div class="lc-eval-table-wrap"><table class="lc-eval-table">
      <thead>
        <tr>
          <th>日期</th>
          <th class="num">价格</th>
          <th class="num">天数</th>
          <th class="num">差距</th>
          <th class="num">总分</th>
        </tr>
      </thead>
      <tbody>${sorted
        .map((row) => {
          const day = String(row?.date || "").slice(0, 10);
          const isNear = nearDate && day === nearDate;
          const isTarget = targetDate && day === targetDate;
          const cls = [
            isNear ? "is-near" : "",
            isTarget ? "is-target" : "",
          ]
            .filter(Boolean)
            .join(" ");
          return `<tr class="${cls}">
            <td>${lcEvalJumpBtn(day)}</td>
            <td class="num">${escapeHtml(fmtNum(row?.price))}</td>
            <td class="num">${escapeHtml(fmtDays(row?.side_days))}</td>
            <td class="num" title="左右峰相对差距 max">${escapeHtml(fmtGap(row?.gap_max))}</td>
            <td class="num lc-eval-total">${escapeHtml(lcEvalFmtScore(row?.score, 2))}</td>
          </tr>`;
        })
        .join("")}</tbody>
    </table></div>`
    : `<p class="lc-eval-empty">暂无谷值</p>`;

  box.innerHTML = `<div class="lc-eval">${tableHtml}</div>`;
}

/** 拉取 /api/stocks/line-evaluate；同时刷新四价波动与四价前低 */
async function refreshLcEvaluate({ force = false } = {}) {
  if (!lcChartState.visible || !code) return;
  if (!document.getElementById("lcExtremumBox")) return;
  const range = lcPositionRange();
  const end = String(range?.end || "").slice(0, 10);
  const index =
    String(lcEls.compareIndexSelect?.value || lcIndexState.code || "000001").trim() || "000001";
  const factor = normalizeLcSigmaFactor(lcSigmaState.activeFactor);
  const layers = Number(lcEls.extremaLayerSelect?.value || chartState.extremaLayer || 3) || 3;
  const key = `${code}|${end}|${index}|${factor}|${layers}`;
  if (!force && key === lcEvaluateState.key && (lcEvaluateState.pack || lcEvaluateState.loading)) {
    if (lcEvaluateState.pack) {
      renderLcPvAxes();
      renderLcEvaluate();
    }
    return;
  }

  const gen = ++lcEvaluateState.gen;
  lcEvaluateState.key = key;
  lcEvaluateState.loading = true;
  lcEvaluateState.error = "";
  renderLcPvAxes();
  renderLcEvaluate();

  try {
    const qs = new URLSearchParams({
      code,
      factor,
      low_factor: factor === "all" ? "close" : factor,
      index,
      layers: String(layers),
      adjust: "qfq",
    });
    if (/^\d{4}-\d{2}-\d{2}$/.test(end)) qs.set("end", end);
    const json = await api(`/api/stocks/line-evaluate?${qs.toString()}`);
    if (gen !== lcEvaluateState.gen) return;
    lcEvaluateState.pack = json?.data && typeof json.data === "object" ? json.data : null;
    if (!lcEvaluateState.pack) lcEvaluateState.error = "暂无评估结果";
  } catch (err) {
    if (gen !== lcEvaluateState.gen) return;
    lcEvaluateState.pack = null;
    lcEvaluateState.error = err?.message || "四价前低加载失败";
  } finally {
    if (gen === lcEvaluateState.gen) {
      lcEvaluateState.loading = false;
      renderLcPvAxes();
      renderLcEvaluate();
    }
  }
}

/* ---------- 四价波动下方：四价相对基准收盘统计（开盘 / 最高 / 最低 / 收盘） ---------- */

const LC_UNDULATE_FACTORS = [
  { key: "close", label: "收盘价" },
  { key: "open", label: "开盘价" },
  { key: "high", label: "最高价" },
  { key: "low", label: "最低价" },
];

const LC_SIGMA_MIN_VIEW = 12;

const lcSigmaState = {
  mode: "z",
  /** 当前展示的价格因子，默认收盘价 */
  activeFactor: "close",
  key: "",
  statsKey: "",
  pointsByFactor: new Map(),
  hoverFactor: "",
  hoverIdx: null,
  bound: false,
  frame: 0,
  /** 横轴视窗：viewSize=0 表示全部（切换因子共用） */
  viewStart: 0,
  viewSize: 0,
  pan: null,
  /** 拖动累计未满 1 根的小数，避免小位移被取整吞掉 */
  panRemain: 0,
};

function lcSigmaFactorLabel(factor) {
  const hit = LC_UNDULATE_FACTORS.find((f) => f.key === factor);
  return hit ? hit.label : "收盘价";
}

function normalizeLcSigmaFactor(factor) {
  const raw = String(factor || "").trim().toLowerCase();
  return LC_UNDULATE_FACTORS.some((f) => f.key === raw) ? raw : "close";
}

function lcSigmaPointCount() {
  return (lcSigmaState.pointsByFactor.get(lcSigmaState.activeFactor) || []).length;
}

function syncLcSigmaFactorUi(factor = lcSigmaState.activeFactor) {
  const active = normalizeLcSigmaFactor(factor);
  document.querySelectorAll("#lcUndulateFactor [data-factor]").forEach((btn) => {
    const on = btn.getAttribute("data-factor") === active;
    btn.classList.toggle("is-active", on);
    btn.setAttribute("aria-selected", on ? "true" : "false");
  });
  document.querySelectorAll("#lcUndulateStats .lc-und-card[data-factor]").forEach((card) => {
    const on = card.getAttribute("data-factor") === active;
    card.classList.toggle("is-active", on);
    card.hidden = !on;
  });
}

function setLcSigmaFactor(nextFactor, { paint = true } = {}) {
  const next = normalizeLcSigmaFactor(nextFactor);
  const changed = next !== lcSigmaState.activeFactor;
  lcSigmaState.activeFactor = next;
  if (changed) {
    lcSigmaState.hoverIdx = null;
    lcSigmaState.hoverFactor = "";
  }
  syncLcSigmaFactorUi(next);
  if (changed) scheduleLcEvaluate(120);
  if (!paint) return next;
  return next;
}

function lcSigmaViewWindow() {
  const total = lcSigmaPointCount();
  let size = Number(lcSigmaState.viewSize) || 0;
  if (size <= 0 || size >= total) size = total || 0;
  if (total > 0) size = Math.max(Math.min(LC_SIGMA_MIN_VIEW, total), Math.min(total, size));
  const maxStart = Math.max(0, total - size);
  const start = Math.min(Math.max(0, Number(lcSigmaState.viewStart) || 0), maxStart);
  return { total, size, maxStart, start };
}

function resetLcSigmaViewport() {
  lcSigmaState.viewStart = 0;
  lcSigmaState.viewSize = 0;
  lcSigmaState.pan = null;
  lcSigmaState.panRemain = 0;
}

function setLcSigmaViewStart(nextStart, { clearRemain = true } = {}) {
  const { maxStart, start: cur } = lcSigmaViewWindow();
  const start = Math.min(Math.max(0, Math.round(nextStart)), maxStart);
  if (clearRemain) lcSigmaState.panRemain = 0;
  if (start === cur) return start;
  lcSigmaState.viewStart = start;
  paintLcSigmaAll();
  return start;
}

function zoomLcSigmaViewport(anchorRatio, factor) {
  const { total, size, start } = lcSigmaViewWindow();
  if (total <= 1) return false;
  const minSize = Math.min(LC_SIGMA_MIN_VIEW, total);
  let ratio = Math.min(1, Math.max(0, Number(anchorRatio) || 0.5));
  // 视窗已贴着最新端时，缩放钉住右边缘，避免最新日期被挤出视野
  const pinnedRight = start + size >= total - 1;
  if (pinnedRight) ratio = 1;
  let nextSize = Math.round(size * factor);
  nextSize = Math.max(minSize, Math.min(total, nextSize));
  if (nextSize === size) return false;
  const anchorIndex = start + ratio * size;
  let nextStart = Math.round(anchorIndex - ratio * nextSize);
  nextStart = Math.max(0, Math.min(nextStart, total - nextSize));
  if (pinnedRight) nextStart = Math.max(0, total - nextSize);
  lcSigmaState.viewSize = nextSize >= total ? 0 : nextSize;
  lcSigmaState.viewStart = nextStart;
  paintLcSigmaAll();
  return true;
}

function panLcSigmaByPixels(dx, width) {
  const { size, maxStart } = lcSigmaViewWindow();
  if (maxStart <= 0 || size <= 0 || !(width > 0)) return;
  const barW = width / size;
  if (!(barW > 0)) return;
  // 右拖看更早，左拖看更新（与日K一致）；累计小数位移
  lcSigmaState.panRemain += -dx / barW;
  const deltaBars = Math.trunc(lcSigmaState.panRemain);
  if (!deltaBars) return;
  lcSigmaState.panRemain -= deltaBars;
  const next = setLcSigmaViewStart(lcSigmaState.viewStart + deltaBars, { clearRemain: false });
  const fresh = lcSigmaViewWindow();
  if (next <= 0 && lcSigmaState.panRemain < 0) lcSigmaState.panRemain = 0;
  if (next >= fresh.maxStart && lcSigmaState.panRemain > 0) lcSigmaState.panRemain = 0;
}

/** 价格前缀统计：factor 序列 + 每日收盘（个股/指数共用，基准一律用前收） */
function lcSigmaPrefix(priceAt, n, factor) {
  const count = new Float64Array(n + 1);
  const sum = new Float64Array(n + 1);
  const sq = new Float64Array(n + 1);
  const price = new Float64Array(n);
  const close = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    const bar = priceAt(i);
    const v = bar ? Number(bar[factor]) : NaN;
    const c = bar ? Number(bar.close) : NaN;
    const ok = Number.isFinite(v);
    price[i] = ok ? v : NaN;
    close[i] = Number.isFinite(c) && c !== 0 ? c : NaN;
    count[i + 1] = count[i] + (ok ? 1 : 0);
    sum[i + 1] = sum[i] + (ok ? v : 0);
    sq[i + 1] = sq[i] + (ok ? v * v : 0);
  }
  return { count, sum, sq, price, close };
}

/** 区间起始日前一交易日收盘：固定基准，缺席则继续往前找 */
function lcSigmaPriorClose(pre, begIdx) {
  for (let i = begIdx - 1; i >= 0; i -= 1) {
    const c = pre.close[i];
    if (Number.isFinite(c) && c !== 0) return { close: c, idx: i };
  }
  return null;
}

/** 相对固定前收的涨跌幅序列之样本 σ */
function lcSigmaStdOfPcts(pcts) {
  const vals = pcts.filter((v) => Number.isFinite(v));
  if (vals.length < 2) return null;
  let sum = 0;
  let sum2 = 0;
  for (const v of vals) {
    sum += v;
    sum2 += v * v;
  }
  const n = vals.length;
  let varR = (sum2 / n - (sum / n) ** 2) * (n / (n - 1));
  if (!(varR > 0)) varR = 0;
  const std = Math.sqrt(varR);
  return std > 0 ? std : null;
}

/**
 * 横轴 = 区间内交易日；前收固定为「区间起始日前一交易日收盘」（与后端 undulate 一致）。
 * 每日：pct = 因子价 / 固定前收 − 1（零点 = 涨跌幅 0%）
 * σ单位：z = pct / σ（σ 为整段 pct 的样本标准差）
 * σ值模式复用 stockStd 字段存 pct，便于纵轴按涨跌幅显示
 */
function computeLcSigmaPoints(factor) {
  const all = lcChartState.allItems || [];
  const win = lcChartViewWindow();
  const pick = lcChartState.rangePick || {};
  const dateIdx = (d) => {
    const day = String(d || "").slice(0, 10);
    if (!day) return -1;
    for (let i = all.length - 1; i >= 0; i -= 1) {
      if (String(all[i]?.time || "").slice(0, 10) === day) return i;
    }
    return -1;
  };
  const pickHi = pick.a && pick.b ? dateIdx(pick.a <= pick.b ? pick.b : pick.a) : -1;
  const pickLo = pick.a && pick.b ? dateIdx(pick.a <= pick.b ? pick.a : pick.b) : -1;
  const endAbs = pickHi >= 0 ? pickHi : win.start + win.items.length - 1;
  const startBase = pickHi >= 0 && pickLo >= 0 ? Math.max(win.start, pickLo) : win.start;
  if (all.length < 2 || endAbs < 0 || startBase > endAbs) return [];
  const n = all.length;
  const stockAt = (i) => all[i] || null;
  const idxMap = lcIndexState.byDate || new Map();
  const dateAt = (i) => String(all[i]?.time || "").slice(0, 10);
  const idxAt = (i) => idxMap.get(dateAt(i)) || null;

  const stockPre = lcSigmaPrefix(stockAt, n, factor);
  const indexPre = lcSigmaPrefix(idxAt, n, factor);
  const stockBase = lcSigmaPriorClose(stockPre, startBase);
  const indexBase = lcSigmaPriorClose(indexPre, startBase);

  const span = endAbs - startBase + 1;
  const step = Math.max(1, Math.ceil(span / 240));
  const indices = [];
  for (let i = startBase; i <= endAbs; i += step) indices.push(i);
  if (indices.length && indices[indices.length - 1] !== endAbs) indices.push(endAbs);

  const stockPcts = [];
  const indexPcts = [];
  const dates = [];
  for (const i of indices) {
    const date = dateAt(i);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      stockPcts.push(null);
      indexPcts.push(null);
      dates.push(date);
      continue;
    }
    dates.push(date);
    const sp = stockPre.price[i];
    const ip = indexPre.price[i];
    stockPcts.push(
      stockBase && Number.isFinite(sp) ? sp / stockBase.close - 1 : null
    );
    indexPcts.push(
      indexBase && Number.isFinite(ip) ? ip / indexBase.close - 1 : null
    );
  }

  const stockSig = lcSigmaStdOfPcts(stockPcts);
  const indexSig = lcSigmaStdOfPcts(indexPcts);

  const points = [];
  for (let k = 0; k < dates.length; k += 1) {
    const sp = stockPcts[k];
    const ip = indexPcts[k];
    points.push({
      date: dates[k],
      stockZ: sp != null && stockSig ? sp / stockSig : null,
      indexZ: ip != null && indexSig ? ip / indexSig : null,
      // σ值模式：直接画相对固定前收的涨跌幅
      stockStd: sp,
      indexStd: ip,
    });
  }
  return points;
}

function lcSigmaNiceMax(absMax) {
  const v = Math.max(0.5, Number(absMax) || 1);
  const steps = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  for (const s of steps) if (v <= s) return s;
  return Math.ceil(v);
}

/** 百分比口径的纵轴上限：取 0.5% / 1% / 2% / … 之类的整齐刻度 */
function lcSigmaNicePct(absMax) {
  const v = Math.max(0.005, Number(absMax) || 0.01);
  const steps = [0.005, 0.01, 0.015, 0.02, 0.03, 0.04, 0.05, 0.075, 0.1, 0.15, 0.2, 0.3, 0.5];
  for (const s of steps) if (v <= s) return s;
  return Math.ceil(v * 100) / 100;
}

/** 对称纵轴刻度：按绘图高度加密，约每 16px 一条 */
function lcSigmaYTickValues(yMax, plotH, isStd) {
  const max = Math.abs(Number(yMax)) || (isStd ? 0.01 : 1);
  const target = Math.max(4, Math.min(10, Math.round((plotH || 120) / 16)));
  // 半轴目标刻度数（不含 0）
  const halfN = Math.max(2, Math.ceil(target / 2));
  const rawStep = max / halfN;
  let step;
  if (isStd) {
    const candidates = [0.0025, 0.005, 0.01, 0.015, 0.02, 0.025, 0.05, 0.075, 0.1, 0.15, 0.2, 0.25, 0.5];
    step = candidates.find((s) => s >= rawStep) || Math.ceil(rawStep * 100) / 100;
  } else {
    const candidates = [0.25, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5];
    step = candidates.find((s) => s >= rawStep) || Math.ceil(rawStep);
  }
  const ticks = [];
  const nUp = Math.max(1, Math.round(max / step));
  for (let i = -nUp; i <= nUp; i += 1) {
    const v = i * step;
    if (Math.abs(v) <= max * 1.001) ticks.push(Number(v.toFixed(8)));
  }
  if (!ticks.includes(0)) ticks.push(0);
  ticks.sort((a, b) => a - b);
  return ticks;
}

/** 横轴日期下标：约每 52px 一个，始终含首尾 */
function lcSigmaXTickIndices(n, plotW) {
  if (n <= 0) return [];
  if (n === 1) return [0];
  const target = Math.max(3, Math.min(n, Math.floor((plotW || 200) / 52) + 1));
  const step = Math.max(1, Math.round((n - 1) / (target - 1)));
  const out = [];
  for (let i = 0; i < n; i += step) out.push(i);
  if (out[out.length - 1] !== n - 1) out.push(n - 1);
  return out;
}

function lcSigmaFmtY(v, isStd) {
  if (!Number.isFinite(v)) return "";
  if (Math.abs(v) < 1e-12) return isStd ? "0%" : "0σ";
  if (isStd) {
    const p = v * 100;
    const digits = Math.abs(p) < 1 ? 2 : Math.abs(p) < 10 ? 2 : 1;
    return `${p > 0 ? "+" : ""}${p.toFixed(digits)}%`;
  }
  const digits = Math.abs(v) < 1 ? 2 : 1;
  return `${v > 0 ? "+" : ""}${v.toFixed(digits)}σ`;
}

function lcSigmaFmtAxisDate(d) {
  const s = String(d || "");
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(5, 10) : s.slice(0, 10);
}

function lcUndCardEls(factor) {
  const card = document.querySelector(`#lcUndulateStats .lc-und-card[data-factor="${factor}"]`);
  if (!card) return null;
  return {
    card,
    canvas: card.querySelector("canvas"),
    wrap: card.querySelector(".lc-und-card-chart"),
    foot: card.querySelector(".lc-und-card-foot"),
  };
}

function paintLcFactorChart(factor) {
  const card = lcUndCardEls(factor);
  if (!card) return;
  const { canvas, wrap } = card;
  if (!canvas || !wrap) return;
  const cssW = Math.max(120, wrap.clientWidth || 280);
  const cssH = Math.max(90, wrap.clientHeight || 130);
  const dpr = Math.min(2.5, window.devicePixelRatio || 1);
  canvas.width = Math.floor(cssW * dpr);
  canvas.height = Math.floor(cssH * dpr);
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  const allPoints = lcSigmaState.pointsByFactor.get(factor) || [];
  const win = lcSigmaViewWindow();
  const points =
    win.total > 0 ? allPoints.slice(win.start, win.start + win.size) : allPoints;
  const muted = cssVar("--muted", "#8494a8");
  const ink = cssVar("--ink", "#e8eef7");
  // 左侧留给加密纵轴标签；底边只留刻度短线（日期在 HTML 轴）
  const pad = { top: 12, right: 10, bottom: 10, left: 40 };
  const plot = {
    x: pad.left,
    y: pad.top,
    w: Math.max(20, cssW - pad.left - pad.right),
    h: Math.max(30, cssH - pad.top - pad.bottom),
  };
  if (!points.length) {
    ctx.fillStyle = muted;
    ctx.font = "11px sans-serif";
    ctx.fillText("等待日K窗口…", plot.x + 4, plot.y + 16);
    return;
  }

  const isStd = lcSigmaState.mode === "std";
  const sKey = isStd ? "stockStd" : "stockZ";
  const iKey = isStd ? "indexStd" : "indexZ";
  let absMax = isStd ? 0.01 : 0.5;
  for (const p of points) {
    for (const v of [p[sKey], p[iKey]]) {
      if (Number.isFinite(v)) absMax = Math.max(absMax, Math.abs(v));
    }
  }
  const yMax = isStd ? lcSigmaNicePct(absMax * 1.08) : lcSigmaNiceMax(absMax * 1.08);
  const yMin = -yMax;
  const n = points.length;
  const xAt = (i) => plot.x + (n <= 1 ? plot.w / 2 : (i / (n - 1)) * plot.w);
  const yAt = (v) => plot.y + plot.h - ((v - yMin) / (yMax - yMin)) * plot.h;
  const yTicks = lcSigmaYTickValues(yMax, plot.h, isStd);
  const xTicks = lcSigmaXTickIndices(n, plot.w);

  // 纵轴网格 + 刻度标签
  ctx.font = "9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const v of yTicks) {
    const y = yAt(v);
    const isZero = Math.abs(v) < 1e-12;
    ctx.strokeStyle = isZero ? "rgba(132, 148, 168, 0.55)" : "rgba(42, 212, 184, 0.1)";
    ctx.lineWidth = isZero ? 1.1 : 1;
    ctx.beginPath();
    ctx.moveTo(plot.x, y);
    ctx.lineTo(plot.x + plot.w, y);
    ctx.stroke();
    // 左侧短刻度
    ctx.strokeStyle = isZero ? "rgba(168, 180, 196, 0.7)" : "rgba(132, 148, 168, 0.35)";
    ctx.beginPath();
    ctx.moveTo(plot.x - 3, y);
    ctx.lineTo(plot.x, y);
    ctx.stroke();
    ctx.fillStyle = isZero ? ink : muted;
    ctx.fillText(lcSigmaFmtY(v, isStd), plot.x - 5, y);
  }

  // 横轴底边 + 竖向浅网格
  ctx.strokeStyle = "rgba(132, 148, 168, 0.28)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(plot.x, plot.y + plot.h);
  ctx.lineTo(plot.x + plot.w, plot.y + plot.h);
  ctx.stroke();
  for (const i of xTicks) {
    const x = xAt(i);
    ctx.strokeStyle = "rgba(42, 212, 184, 0.06)";
    ctx.beginPath();
    ctx.moveTo(x, plot.y);
    ctx.lineTo(x, plot.y + plot.h);
    ctx.stroke();
    ctx.strokeStyle = "rgba(132, 148, 168, 0.4)";
    ctx.beginPath();
    ctx.moveTo(x, plot.y + plot.h);
    ctx.lineTo(x, plot.y + plot.h + 3);
    ctx.stroke();
  }

  const drawSeries = (key, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.7;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    let started = false;
    ctx.beginPath();
    points.forEach((p, i) => {
      const v = p[key];
      if (!Number.isFinite(v)) {
        started = false;
        return;
      }
      const x = xAt(i);
      const y = yAt(v);
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    });
    ctx.stroke();
  };
  const stockColor = cssVar("--accent", "#2ad4b8");
  const indexColor = "#7aa2f7";
  drawSeries(iKey, indexColor);
  drawSeries(sKey, stockColor);

  const hiAbs = lcSigmaState.hoverFactor === factor ? lcSigmaState.hoverIdx : null;
  const hi = hiAbs != null ? hiAbs - win.start : null;
  if (hi != null && hi >= 0 && hi < n && points[hi]) {
    const x = xAt(hi);
    ctx.strokeStyle = "rgba(232, 238, 247, 0.32)";
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x, plot.y);
    ctx.lineTo(x, plot.y + plot.h);
    ctx.stroke();
    ctx.setLineDash([]);
    const dot = (v, color) => {
      if (!Number.isFinite(v)) return;
      ctx.fillStyle = "rgba(7, 11, 18, 0.85)";
      ctx.beginPath();
      ctx.arc(x, yAt(v), 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, yAt(v), 2.4, 0, Math.PI * 2);
      ctx.fill();
    };
    dot(points[hi][iKey], indexColor);
    dot(points[hi][sKey], stockColor);
  }

  // 横轴日期放 HTML 层（防裁切）；canvas 只留刻度短线
  const axisBits = xTicks.map((i, k) => {
    const align = k === 0 ? "left" : k === xTicks.length - 1 ? "right" : "center";
    const cls = align === "left" ? "is-start" : align === "right" ? "is-end" : "is-mid";
    return `<span class="${cls}">${lcSigmaFmtAxisDate(points[i].date)}</span>`;
  });
  const axisEl = card.card?.querySelector?.(".lc-und-card-axis");
  if (axisEl) {
    axisEl.style.paddingLeft = `${pad.left}px`;
    axisEl.style.paddingRight = `${pad.right}px`;
    axisEl.innerHTML = axisBits.join("");
  }

  // 视窗未铺满全长时画底部缩略条，提示可左右拖 / 滚轮缩放
  if (win.total > win.size && win.total > 0) {
    const barY = cssH - 3;
    const barH = 2;
    const barX = plot.x;
    const barW = plot.w;
    ctx.fillStyle = "rgba(132, 148, 168, 0.22)";
    ctx.fillRect(barX, barY, barW, barH);
    const thumbX = barX + (win.start / win.total) * barW;
    const thumbW = Math.max(4, (win.size / win.total) * barW);
    ctx.fillStyle = "rgba(42, 212, 184, 0.55)";
    ctx.fillRect(thumbX, barY, thumbW, barH);
  }

  // 悬浮读数放到标题「收盘价」等文字右侧，不挡曲线
  const hoverEl = card.card?.querySelector?.(".lc-und-card-hover");
  if (hoverEl) {
    if (hi != null && hi >= 0 && hi < n && points[hi]) {
      const p = points[hi];
      const stockTxt = fmtSigma(isStd ? p.stockStd : p.stockZ, isStd);
      const indexTxt = fmtSigma(isStd ? p.indexStd : p.indexZ, isStd);
      const dateTxt = String(p.date).slice(5);
      hoverEl.hidden = false;
      hoverEl.innerHTML = `<em class="lc-und-hover-date">${escapeHtml(dateTxt)}</em>`
        + `<span class="lc-und-hover-pair" data-series="stock"><i>股</i><b>${escapeHtml(stockTxt)}</b></span>`
        + `<span class="lc-und-hover-pair" data-series="index"><i>指</i><b>${escapeHtml(indexTxt)}</b></span>`;
    } else {
      hoverEl.hidden = true;
      hoverEl.innerHTML = "";
    }
  }
}

/** 小数涨跌幅 → 带符号百分比（后端返回的是小数，如 0.0191） */
function lcUndPct(v) {
  if (v == null || !Number.isFinite(Number(v))) return "—";
  const n = Number(v) * 100;
  return `${n > 0 ? "+" : ""}${n.toFixed(2)}%`;
}

/** 标准差单位值 → 带符号σ（后端 end_z：结束日涨跌幅以σ为单位） */
function lcUndSigma(v) {
  if (v == null || !Number.isFinite(Number(v))) return "—";
  const n = Number(v);
  return `${n > 0 ? "+" : ""}${n.toFixed(2)}σ`;
}

/** 走势标签着色：上行偏红、下行偏绿，其余中性 */
function lcUndPathTone(label) {
  if (label === "上行" || label === "探底回升") return "change-up";
  if (label === "下行" || label === "冲高回落") return "change-down";
  return "";
}

/** 单张卡的统计块：名称 + 区间/均值/σ/走势指标格 */
function lcUndStatRowHtml(label, series, row, loading = false) {
  if (!row || row.min == null) {
    return `<div class="lc-und-stat" data-series="${series}">
      <div class="lc-und-stat-head"><span class="lc-und-stat-dot" aria-hidden="true"></span><strong>${escapeHtml(label)}</strong></div>
      <div class="lc-und-stat-empty">${loading ? "统计加载中…" : "暂无统计"}</div>
    </div>`;
  }
  const begSigmaVal = row.beg_sigma ?? row.beg_z;
  const begSigmaNum = begSigmaVal == null ? null : Number(begSigmaVal);
  const endSigmaVal = row.end_sigma ?? row.end_z;
  const endSigmaNum = endSigmaVal == null ? null : Number(endSigmaVal);
  const std = row.std == null ? null : Number(row.std);
  const meanNum = row.mean == null ? null : Number(row.mean);
  // 均值换算为以标准差为单位（mean / σ）
  const meanSigmaNum =
    std != null && Number.isFinite(std) && std > 0 && meanNum != null && Number.isFinite(meanNum)
      ? meanNum / std
      : null;
  const path = row.path || {};
  const pathLabel =
    path.label && path.label !== "unknown" ? String(path.label) : "—";
  const pathTitleBits = [
    path.reason || "",
    path.S0 != null ? `S0=${lcUndSigma(path.S0)}` : "",
    path.U != null ? `U=${lcUndSigma(path.U)}` : "",
    path.S1 != null ? `S1=${lcUndSigma(path.S1)}` : "",
  ].filter(Boolean);
  const metrics = [
    { k: "区间", v: `${lcUndPct(row.min)} ~ ${lcUndPct(row.max)}`, primary: true },
    { k: "均值", v: lcUndPct(row.mean) },
    { k: "σ", v: lcUndPct(row.std) },
    {
      k: "走势",
      v: pathLabel,
      tone: lcUndPathTone(pathLabel),
      title: pathTitleBits.join(" · "),
    },
    {
      k: "开始σ",
      v: begSigmaNum == null || !Number.isFinite(begSigmaNum) ? "—" : lcUndSigma(begSigmaNum),
      tone: Number.isFinite(begSigmaNum) && begSigmaNum !== 0 ? (begSigmaNum > 0 ? "change-up" : "change-down") : "",
      title: row.beg_date ? `开始日 ${row.beg_date} 涨跌幅 ${row.beg_pct == null ? "—" : lcUndPct(row.beg_pct)}` : "",
    },
    {
      k: "均值σ",
      v: meanSigmaNum == null ? "—" : lcUndSigma(meanSigmaNum),
      tone: meanSigmaNum != null && meanSigmaNum !== 0 ? (meanSigmaNum > 0 ? "change-up" : "change-down") : "",
      title: "均值换算为标准差单位（均值 / σ）",
    },
    {
      k: "结束σ",
      v: endSigmaNum == null || !Number.isFinite(endSigmaNum) ? "—" : lcUndSigma(endSigmaNum),
      tone: Number.isFinite(endSigmaNum) && endSigmaNum !== 0 ? (endSigmaNum > 0 ? "change-up" : "change-down") : "",
      title: row.end_date ? `结束日 ${row.end_date} 涨跌幅 ${row.end_pct == null ? "—" : lcUndPct(row.end_pct)}` : "",
    },
  ];
  return `<div class="lc-und-stat" data-series="${series}">
    <div class="lc-und-stat-head">
      <span class="lc-und-stat-dot" aria-hidden="true"></span>
      <strong>${escapeHtml(label)}</strong>
    </div>
    <div class="lc-und-stat-metrics">
      ${metrics
        .map(
          (m) => `<div class="lc-und-metric${m.primary ? " is-primary" : ""}"${m.title ? ` title="${escapeHtml(m.title)}"` : ""}>
        <em>${escapeHtml(m.k)}</em><b${m.tone ? ` class="${m.tone}"` : ""}>${escapeHtml(m.v)}</b>
      </div>`
        )
        .join("")}
    </div>
  </div>`;
}

function fmtSigma(v, isStd = false) {
  if (!Number.isFinite(v)) return "—";
  if (isStd) {
    const p = v * 100;
    return `${p > 0 ? "+" : ""}${p.toFixed(2)}%`;
  }
  return `${v >= 0 ? "+" : ""}${v.toFixed(2)}σ`;
}

/** 构建四张卡骨架：个股 + 指数 + 稳定区间；同时只展示 activeFactor */
function buildLcUndulateCards() {
  const box = document.getElementById("lcUndulateStats");
  if (!box) return false;
  if (box.querySelector(".lc-und-grid") && box.dataset.built === "v11") return false;
  box.dataset.built = "v11";
  const active = normalizeLcSigmaFactor(lcSigmaState.activeFactor);
  lcSigmaState.activeFactor = active;
  box.innerHTML = `<div class="lc-und-grid">${LC_UNDULATE_FACTORS.map((f) => {
    const on = f.key === active;
    return `<article class="lc-und-card lc-und-card--stats${on ? " is-active" : ""}" data-factor="${f.key}"${on ? "" : " hidden"}>
        <div class="lc-und-bundle">
          <footer class="lc-und-card-foot"></footer>
          <div data-lc-und-eval></div>
        </div>
      </article>`;
  }).join("")}</div>`;
  syncLcSigmaFactorUi(active);
  return true;
}

/** 每张卡：个股 / 指数两行（稳定区间在其后） */
function fillLcUndulateFooters() {
  const meta = window.LineCompare?.undulateMeta?.() || {};
  const stockStats = meta.stats || {};
  const indexStats = meta.index?.stats || {};
  const stockName = String(meta.name || meta.code || "").trim() || "个股";
  const indexName = meta.index?.name || "指数";
  const errorOnly = !meta.stats && !meta.index?.stats && meta.error ? String(meta.error) : "";
  LC_UNDULATE_FACTORS.forEach((f) => {
    const el = lcUndCardEls(f.key);
    if (!el?.foot) return;
    if (errorOnly) {
      el.foot.innerHTML = `<p class="error lc-undulate-note">${escapeHtml(errorOnly)}</p>`;
      return;
    }
    el.foot.innerHTML =
      lcUndStatRowHtml(stockName, "stock", stockStats[f.key], Boolean(meta.loading)) +
      lcUndStatRowHtml(indexName, "index", indexStats[f.key], Boolean(meta.index?.loading));
  });
}

function renderLcUndulate({ force = false } = {}) {
  const box = document.getElementById("lcUndulateStats");
  if (!box) return;
  const rebuilt = buildLcUndulateCards();
  renderLcPvAxes();
  const meta = window.LineCompare?.undulateMeta?.() || {};
  const statsKey = [
    meta.name || "",
    meta.code || "",
    meta.beg || "",
    meta.end || "",
    meta.base?.date || "",
    meta.index?.name || "",
    meta.index?.beg || "",
    meta.index?.end || "",
    meta.key || "",
    meta.index?.key || "",
  ].join("|");
  if (force || rebuilt || statsKey !== lcSigmaState.statsKey) {
    lcSigmaState.statsKey = statsKey;
    fillLcUndulateFooters();
  }
  syncLcSigmaFactorUi();
}

/** 二维 σ 图已移除；保留空实现以免旧视窗缩放逻辑误触 */
function paintLcSigmaAll() {}

function bindLcSigma() {
  if (lcSigmaState.bound) return;
  lcSigmaState.bound = true;

  document.querySelectorAll("#lcUndulateFactor [data-factor]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setLcSigmaFactor(btn.getAttribute("data-factor") || "close");
    });
  });
}

function compareDirBarColor(dir, { active = true } = {}) {
  if (window.LineCompare?.dirBarColor) return window.LineCompare.dirBarColor(dir, active);
  const colors = window.LineCompare?.DIR_BAR_COLORS || {
    股跌指涨: "#0f7a4a",
    同跌: "#3dd68c",
    同涨: "#ff8a95",
    股涨指跌: "#d62839",
  };
  const key = String(dir || "");
  if (active) return colors[key] || cssVar("--muted", "#8494a8");
  const dim = {
    股跌指涨: "rgba(15, 122, 74, 0.38)",
    同跌: "rgba(61, 214, 140, 0.38)",
    同涨: "rgba(255, 138, 149, 0.38)",
    股涨指跌: "rgba(214, 40, 57, 0.38)",
  };
  return dim[key] || "rgba(132, 148, 168, 0.35)";
}

function fmtComparePct(n, digits = 2) {
  if (n == null || !Number.isFinite(Number(n))) return "—";
  const v = Number(n) * 100;
  const sign = v > 0 ? "+" : "";
  return `${sign}${v.toFixed(digits)}%`;
}

function drawCompareDifBars(ctx, layout, items, colors, hoverIndex) {
  const n = items.length;
  if (!n) return false;
  const { price } = layout;
  const values = [];
  for (const d of items) {
    if (d?.dif != null && Number.isFinite(Number(d.dif))) values.push(Number(d.dif));
  }
  if (!values.length) return false;

  const absVals = values.map((v) => Math.abs(v)).sort((a, b) => a - b);
  const p95 = quantile(absVals, 0.95);
  const peak = absVals.length ? absVals[absVals.length - 1] : 0;
  const maxAbs = Math.max(p95 ?? peak, 1e-6);
  const priceScale = buildPriceScale(-maxAbs, maxAbs, {
    tickCount: priceScaleTickCount(price.h),
    padRatio: 0.08,
    center: 0,
  });
  const yAt = (p) =>
    price.y + ((priceScale.max - p) / (priceScale.max - priceScale.min || 1)) * price.h;
  const yZero = yAt(0);
  const slot = price.w / n;
  const gap = Math.min(3, slot * 0.22);
  const barW = Math.max(1, slot - gap);

  const yTicks = (priceScale.ticks || []).map(yAt);
  const xTicks = [0, 0.5, 1].map((t) => price.x + price.w * t);
  drawGrid(ctx, price, yTicks, xTicks, colors);

  ctx.save();
  ctx.strokeStyle = colors.muted || "#8494a8";
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(price.x, yZero);
  ctx.lineTo(price.x + price.w, yZero);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  ctx.save();
  ctx.fillStyle = colors.muted || "#8494a8";
  ctx.font = '10px "JetBrains Mono", Consolas, monospace';
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const frac of [-1, 0, 1]) {
    const v = frac * maxAbs;
    ctx.fillText(fmtComparePct(v, 1), price.x - 6, yAt(v));
  }
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(price.x, price.y, price.w, price.h);
  ctx.clip();

  for (let i = 0; i < n; i += 1) {
    const d = items[i];
    const dif = Number(d?.dif);
    if (!Number.isFinite(dif)) continue;
    const active = hoverIndex == null || hoverIndex === i;
    const x = price.x + i * slot + (slot - barW) / 2;
    const y1 = yAt(Math.max(-maxAbs, Math.min(maxAbs, dif)));
    const top = Math.min(yZero, y1);
    const h = Math.max(1, Math.abs(y1 - yZero));
    if (active && hoverIndex === i) {
      ctx.fillStyle = "rgba(232, 238, 247, 0.06)";
      ctx.fillRect(price.x + i * slot, price.y, slot, price.h);
    }
    ctx.fillStyle = compareDirBarColor(d.dir, { active });
    ctx.fillRect(x, top, barW, h);
    if (active && hoverIndex === i) {
      ctx.strokeStyle = compareDirBarColor(d.dir, { active: true });
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, top + 0.5, Math.max(0, barW - 1), Math.max(0, h - 1));
    }
  }
  ctx.restore();

  if (hoverIndex != null && hoverIndex >= 0 && hoverIndex < n) {
    const x = price.x + (hoverIndex + 0.5) * slot;
    ctx.save();
    ctx.strokeStyle = colors.cross;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x, price.y);
    ctx.lineTo(x, price.y + price.h);
    ctx.stroke();
    ctx.restore();
  }
  return true;
}

function compareHoverRows(hit, row) {
  if (!hit || hit.dif == null || !Number.isFinite(Number(hit.dif))) return [];
  const dirColor = compareDirBarColor(hit.dir, { active: true });
  const meta = window.LineCompare?.paneMeta?.() || {};
  const idxName = meta.indexName || meta.index || "指数";
  const factorName = meta.factorLabel || "收盘涨跌幅";
  return [
    row(factorName, `<span style="color:#f0b429">${escapeHtml(fmtComparePct(hit.dif))}</span>`),
    row("方向", `<span style="color:${dirColor}">${escapeHtml(hit.dir || "—")}</span>`),
    row("个股", escapeHtml(fmtComparePct(hit.rs))),
    row(idxName, escapeHtml(fmtComparePct(hit.rb))),
  ];
}

/** 四价相对区间基准收盘的涨跌幅（/api/stocks/line-undulate/volatility） */
function undulateHoverRows(time, row) {
  const meta = window.LineCompare?.undulateMeta?.() || {};
  const base = meta.base || {};
  if (!base.date) return [];
  const labels = [
    ["open", "开幅"],
    ["high", "高幅"],
    ["low", "低幅"],
    ["close", "收幅"],
  ];
  const rows = labels
    .map(([factor, label]) => {
      const hit = window.LineCompare?.undulateAtDate?.(time, factor);
      if (!hit || hit.pct == null) return "";
      const n = Number(hit.pct);
      const cls = n > 0 ? "change-up" : n < 0 ? "change-down" : "";
      return row(label, `<span class="${cls}">${escapeHtml(fmtComparePct(n))}</span>`);
    })
    .filter(Boolean);
  if (!rows.length) return [];
  return [
    row("基准", escapeHtml(`${String(base.date).slice(5)} ${fmtNum(base.close)}`)),
    ...rows,
  ];
}

function setLcChartSource(text) {
  if (lcEls.chartMeta) lcEls.chartMeta.textContent = text || "";
}

function setLcChartStatus(message, { empty = false } = {}) {
  if (lcEls.chartEmpty) {
    lcEls.chartEmpty.textContent = empty ? message || "暂无走势数据" : "暂无走势数据";
    lcEls.chartEmpty.classList.toggle("hidden", !empty);
  }
}

function lcChartViewWindow() {
  const all = lcChartState.allItems || [];
  const total = all.length;
  let size = Number(lcChartState.viewSize) || 0;
  if (size <= 0 || size >= total) size = total;
  const maxStart = Math.max(0, total - size);
  const start = Math.min(Math.max(0, Number(lcChartState.viewStart) || 0), maxStart);
  return {
    all,
    total,
    size,
    maxStart,
    start,
    items: total ? all.slice(start, start + size) : [],
  };
}

function refreshLcChartWindowStatus() {
  if (!(lcChartState.allItems || []).length) return;
  const first = String((lcChartState.allItems[0] || {}).time || "").slice(0, 10);
  const tail =
    lcChartState.historyExhausted && first ? ` · 自 ${first}上市起` : "";
  const loading = lcChartState.historyLoading ? " · 正在加载更早日线…" : "";
  const sectionOn = Boolean(lcSectionState.enabled);
  const sectioning = sectionOn && lcSectionState.fetching ? " · 分段中…" : "";
  const sectionText = sectionOn ? lcSectionSummaryText(lcSectionState.segments) : "";
  const sectionTail = sectionText ? ` · ${sectionText}` : "";
  setLcChartSource(
    (lcChartState.source || "") + tail + loading + sectioning + sectionTail
  );
}

function syncLcChartScrollBar() {
  const { maxStart, start, total, size } = lcChartViewWindow();
  const canScroll = total > size && maxStart > 0;
  const moreHistory = !lcChartState.historyExhausted;
  const disabled = !canScroll && !lcChartState.historyLoading && !moreHistory;
  const ratio = total > 0 ? Math.min(1, size / total) : 1;
  const thumbPx = Math.max(28, Math.round(48 + ratio * 72));
  const apply = (bar, wrap) => {
    if (!bar) return;
    if (wrap) wrap.classList.toggle("is-disabled", disabled);
    bar.disabled = !canScroll;
    bar.min = "0";
    bar.max = String(Math.max(0, maxStart));
    bar.value = String(start);
    bar.style.setProperty("--thumb-w", `${thumbPx}px`);
  };
  apply(lcEls.chartScrollBar, lcEls.chartAxisScroll);
  apply(lcEls.indexChartScrollBar, lcEls.indexChartAxisScroll);
  const hasBars = total > 0;
  if (lcEls.chartStepPrev) {
    lcEls.chartStepPrev.disabled =
      !hasBars || lcChartState.historyLoading || (start <= 0 && lcChartState.historyExhausted);
  }
  if (lcEls.chartStepNext) {
    lcEls.chartStepNext.disabled = !hasBars || start >= maxStart;
  }
}

function resetLcChartViewport(allItems) {
  const modeConf = CHART_MODES.day;
  lcChartState.allItems = Array.isArray(allItems) ? allItems : [];
  lcChartState.historyExhausted = false;
  lcChartState.historyLoading = false;
  const total = lcChartState.allItems.length;
  let viewSize = Number(modeConf.viewSize) || 90;
  lcChartState.viewSize = viewSize;
  lcChartState.viewStart = Math.max(0, total - (viewSize > 0 && viewSize < total ? viewSize : total));
  lcChartState.items = lcChartViewWindow().items;
  syncLcChartScrollBar();
}

function setLcChartViewStart(nextStart, { render = true, hoverIndex = null } = {}) {
  const { maxStart } = lcChartViewWindow();
  const start = Math.min(Math.max(0, Math.round(nextStart)), maxStart);
  if (start === lcChartState.viewStart && lcChartState.items.length) {
    syncLcChartScrollBar();
    if (render) renderLcChart(hoverIndex);
    if (start <= 15) void loadOlderLcKline();
    scheduleLcUndulate();
    return start;
  }
  lcChartState.viewStart = start;
  lcChartState.items = lcChartViewWindow().items;
  syncLcChartScrollBar();
  if (render) renderLcChart(hoverIndex);
  if (start <= 15) void loadOlderLcKline();
  scheduleLcUndulate();
  return start;
}

async function stepLcChartByBar(delta) {
  const win = lcChartViewWindow();
  if (!win.total) return;
  hideLcHoverCard();
  hideLcIndexHoverPair();
  const step = Number(delta) < 0 ? -1 : 1;
  const next = win.start + step;
  if (next >= 0 && next <= win.maxStart) {
    setLcChartViewStart(next);
    return;
  }
  if (step < 0 && !lcChartState.historyExhausted && !lcChartState.historyLoading) {
    const before = win.total;
    await loadOlderLcKline();
    const added = (lcChartState.allItems || []).length - before;
    if (added > 0) setLcChartViewStart(Math.max(0, added - 1));
  }
}

function zoomLcChartViewport(anchorRatio, factor, { render = true } = {}) {
  const total = (lcChartState.allItems || []).length;
  if (total <= 1) return false;
  const win = lcChartViewWindow();
  const minSize = chartMinViewSize(total);
  const ratio = Math.min(1, Math.max(0, Number(anchorRatio) || 0.5));
  let nextSize = Math.round(win.size * factor);
  nextSize = Math.max(minSize, Math.min(total, nextSize));
  if (nextSize === win.size) {
    if (factor > 1 && !lcChartState.historyExhausted) void loadOlderLcKline();
    return false;
  }
  const anchorIndex = win.start + ratio * win.size;
  let nextStart = Math.round(anchorIndex - ratio * nextSize);
  nextStart = Math.max(0, Math.min(nextStart, total - nextSize));
  lcChartState.viewSize = nextSize;
  lcChartState.viewStart = nextStart;
  lcChartState.items = lcChartViewWindow().items;
  syncLcChartScrollBar();
  refreshLcChartWindowStatus();
  if (render) renderLcChart();
  scheduleLcUndulate();
  if (factor > 1 && !lcChartState.historyExhausted) {
    const capped = nextSize >= total || nextStart <= 15 || nextStart + nextSize >= total - 5;
    if (capped) {
      const before = total;
      void loadOlderLcKline().then(async () => {
        const nt = (lcChartState.allItems || []).length;
        const added = nt - before;
        if (added > 0) {
          lcChartState.viewSize = Math.min(nt, (Number(lcChartState.viewSize) || nextSize) + added);
          lcChartState.viewStart = Math.max(
            0,
            Math.min(lcChartState.viewStart + added, nt - lcChartState.viewSize)
          );
          lcChartState.items = lcChartViewWindow().items;
          syncLcChartScrollBar();
          refreshLcChartWindowStatus();
          void refreshLcSar();
          void refreshLcBoll();
          if (lcComboMetricState === "compare") await refreshLcComparePane();
          else if (lcComboMetricState === "adx") await refreshLcAdx();
          else if (lcComboMetricState === "kdj") await refreshLcKdj();
          else if (lcComboMetricState === "rsi") await refreshLcRsi();
          else if (lcComboMetricState === "cci") await refreshLcCci();
          else if (lcComboMetricState === "natr") await refreshLcNatr();
          else if (lcComboMetricState === "adl") await refreshLcAdl();
          else if (lcComboMetricState === "cmf") await refreshLcCmf();
          else if (isLcMacdFamily()) await refreshLcMacd();
          else renderLcChart();
        }
      });
    }
  }
  return true;
}

async function loadOlderLcKline() {
  if (!code || lcChartState.historyLoading || lcChartState.historyExhausted) return;
  const all = lcChartState.allItems || [];
  if (!all.length) return;
  const first = String(all[0]?.time || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(first)) {
    lcChartState.historyExhausted = true;
    refreshLcChartWindowStatus();
    return;
  }
  lcChartState.historyLoading = true;
  refreshLcChartWindowStatus();
  try {
    const endDay = shiftIsoDate(first, -1);
    const qs = new URLSearchParams({
      code,
      period: "day",
      adjust: "qfq",
      limit: "2000",
      end: endDay || first,
    });
    const json = await api(`/api/stocks/line?${qs.toString()}`);
    const older = (json.data?.items || []).filter(
      (d) => String(d?.time || "").slice(0, 10) < first
    );
    if (!older.length) {
      if (json.data?.source) lcChartState.source = json.data.source;
      if (json.data && json.data.full_history) lcChartState.historyExhausted = true;
    } else {
      const seen = new Set(older.map((d) => String(d?.time || "").slice(0, 10)));
      const merged = [...older, ...all.filter((d) => !seen.has(String(d?.time || "").slice(0, 10)))];
      const keepSize = Number(lcChartState.viewSize) || 90;
      lcChartState.allItems = merged;
      lcChartState.viewStart = older.length;
      lcChartState.viewSize = keepSize;
      lcChartState.items = lcChartViewWindow().items;
      if (json.data?.source) lcChartState.source = json.data.source;
      if (json.data && json.data.full_history) lcChartState.historyExhausted = true;
    }
  } catch {
    /* ignore */
  } finally {
    lcChartState.historyLoading = false;
    syncLcChartScrollBar();
    if (lcChartState.allItems.length) {
      refreshLcChartWindowStatus();
      void refreshLcSar();
      void refreshLcBoll();
      if (lcComboMetricState === "compare") {
        try {
          await refreshLcComparePane();
        } catch {
          renderLcChart();
        }
      } else if (lcComboMetricState === "adx") {
        try {
          await refreshLcAdx();
        } catch {
          renderLcChart();
        }
      } else if (lcComboMetricState === "kdj") {
        try {
          await refreshLcKdj();
        } catch {
          renderLcChart();
        }
      } else if (lcComboMetricState === "rsi") {
        try {
          await refreshLcRsi();
        } catch {
          renderLcChart();
        }
      } else if (lcComboMetricState === "cci") {
        try {
          await refreshLcCci();
        } catch {
          renderLcChart();
        }
      } else if (lcComboMetricState === "natr") {
        try {
          await refreshLcNatr();
        } catch {
          renderLcChart();
        }
      } else if (lcComboMetricState === "adl") {
        try {
          await refreshLcAdl();
        } catch {
          renderLcChart();
        }
      } else if (lcComboMetricState === "cmf") {
        try {
          await refreshLcCmf();
        } catch {
          renderLcChart();
        }
      } else if (isLcMacdFamily()) {
        try {
          await refreshLcMacd();
        } catch {
          renderLcChart();
        }
      } else {
        renderLcChart();
      }
      void ensureLcIndexBars();
    }
  }
}

function clearLcRangePick({ silent = false } = {}) {
  lcChartState.rangePick = { a: null, b: null };
  if (!silent) window.LineCompare?.setFormMeta?.("");
  // 选区清空后改回可见窗口分段
  invalidateLcSectionCache();
  scheduleLcUndulate(0);
  if (!silent) scheduleLcSections();
}

function lcRangePickHint() {
  const pick = lcChartState.rangePick || {};
  if (pick.a && !pick.b) return `已选起点 ${pick.a} · 再点终点日K`;
  if (pick.a && pick.b) {
    const lo = pick.a <= pick.b ? pick.a : pick.b;
    const hi = pick.a <= pick.b ? pick.b : pick.a;
    return `选区 ${lo} ~ ${hi}`;
  }
  return "";
}

function drawLcRangePick(ctx, layout, items) {
  const pick = lcChartState.rangePick || {};
  const a = pick.a;
  const b = pick.b;
  if (!a && !b) return;
  const n = items.length;
  if (!n) return;
  const dates = items.map((d) => String(d?.time || "").slice(0, 10));
  const idxA = a ? dates.indexOf(a) : -1;
  const idxB = b ? dates.indexOf(b) : -1;
  const { price, volume } = layout;
  const slot = price.w / n;
  const accent = cssVar("--accent", "#2ad4b8");

  if (idxA >= 0 && idxB >= 0) {
    const lo = Math.min(idxA, idxB);
    const hi = Math.max(idxA, idxB);
    const x0 = price.x + lo * slot;
    const w = (hi - lo + 1) * slot;
    ctx.save();
    ctx.fillStyle = "rgba(42, 212, 184, 0.14)";
    ctx.fillRect(x0, price.y, w, price.h);
    if (volume?.h) ctx.fillRect(x0, volume.y, w, volume.h);
    ctx.restore();
  }

  const mark = (i, label) => {
    if (i < 0) return;
    const x = price.x + (i + 0.5) * slot;
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(x, price.y);
    ctx.lineTo(x, price.y + price.h);
    if (volume?.h) {
      ctx.moveTo(x, volume.y);
      ctx.lineTo(x, volume.y + volume.h);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = accent;
    ctx.font = '10px "IBM Plex Sans", "Noto Sans SC", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(label, x, price.y + 4);
    ctx.restore();
  };
  mark(idxA, b ? "起" : "①");
  if (b) mark(idxB, "止");
}

function handleLcRangeTap(viewIndex) {
  const items = lcChartState.items || [];
  if (viewIndex == null || viewIndex < 0 || viewIndex >= items.length) return;
  const day = String(items[viewIndex]?.time || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;

  // 左下角实时分时跟随点选日（与区间起止选择并行）
  void applyLcIntradayDay(day);

  const pick = lcChartState.rangePick || (lcChartState.rangePick = { a: null, b: null });
  if (!pick.a || (pick.a && pick.b)) {
    pick.a = day;
    pick.b = null;
    window.LineCompare?.setFormMeta?.(lcRangePickHint());
    // 仅选起点：仍按可见窗口分段，等终点齐了再按选区重算
    invalidateLcSectionCache();
    renderLcChart(viewIndex);
    void refreshLcUndulate();
    void refreshLcEvaluate();
    scheduleExtremaForVisible();
    scheduleLcSections();
    return;
  }

  pick.b = day;
  const lo = pick.a <= pick.b ? pick.a : pick.b;
  const hi = pick.a <= pick.b ? pick.b : pick.a;
  window.LineCompare?.setFormMeta?.(lcRangePickHint());
  invalidateLcSectionCache();
  renderLcChart(viewIndex);
  void refreshLcUndulate();
  void refreshLcEvaluate();
  scheduleExtremaForVisible();
  scheduleLcSections();
  const run = window.LineCompare?.applyRangeAndRun;
  if (typeof run === "function") {
    Promise.resolve(run({ beg: lo, end: hi })).catch(() => {});
  }
}

/** 同花顺分时行 → 左下角实时图画点（保留均价，与 App 橙色均线一致） */
function lcIntradayTrendToItem(row) {
  const stamp = String(row?.stamp || "");
  const time = stamp ? stamp.slice(0, 5) : String(row?.time || "").slice(11, 16);
  const avg = Number(row?.avg_price);
  return {
    time,
    price: Number(row?.price) || 0,
    volume: Number(row?.volume_lots ?? row?.volume) || 0,
    avg_price: Number.isFinite(avg) && avg > 0 ? avg : null,
  };
}

function lcLatestTradeDay() {
  const all = lcChartState.allItems || [];
  for (let i = all.length - 1; i >= 0; i -= 1) {
    const day = String(all[i]?.time || "").slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(day)) return day;
  }
  return cnSessionDay();
}

function setLcIntradayStatus(message, { empty = false } = {}) {
  if (lcEls.intradayMeta) lcEls.intradayMeta.textContent = message || "";
  if (lcEls.intradayEmpty) {
    lcEls.intradayEmpty.textContent = empty ? message || "暂无分时数据" : "暂无分时数据";
    lcEls.intradayEmpty.classList.toggle("hidden", !empty);
  }
}

function hideLcIntradayHoverCard() {
  const card = lcEls.intradayHoverCard;
  if (!card) return;
  card.classList.add("hidden");
  card.setAttribute("aria-hidden", "true");
  card.innerHTML = "";
}

function fillLcIntradayHoverCard(item) {
  const card = lcEls.intradayHoverCard;
  if (!card) return;
  if (!item) {
    hideLcIntradayHoverCard();
    return;
  }
  const price = Number(item.price);
  const avg = Number(item.avg_price);
  const vol = Number(item.volume) || 0;
  const ref = Number(lcIntradayState.preClose);
  const pct =
    Number.isFinite(ref) && ref > 0 && Number.isFinite(price)
      ? ((price - ref) / ref) * 100
      : null;
  const pctCls = changeClass(pct);
  const pctText =
    pct == null ? "-" : `${pct > 0 ? "+" : ""}${pct.toFixed(2)}%`;
  const day = lcIntradayState.day || "";
  card.innerHTML = `<div class="chart-hover-card-time">${escapeHtml(day)} ${escapeHtml(item.time || "")}</div>
    <div class="chart-hover-card-rows chart-hover-card-rows--inline">
      <span class="chart-ticks-quote"><span class="k">现</span><span class="v chart-hover-item--price ${pctCls}">${escapeHtml(fmtNum(price))}</span><span class="chart-hover-pct ${pctCls}">${escapeHtml(pctText)}</span></span>
      <span><span class="k">均</span><span class="v">${escapeHtml(fmtNum(avg))}</span></span>
      <span><span class="k">量</span><span class="v">${escapeHtml(fmtVol(vol))}</span></span>
    </div>`;
  card.classList.remove("hidden");
  card.setAttribute("aria-hidden", "false");
}

function lcIntradayIndexAtClient(clientX, clientY) {
  const wrap = lcEls.intradayWrap;
  const canvas = lcEls.intradayChart;
  const items = lcIntradayState.items || [];
  if (!wrap || !canvas || !items.length) return null;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  if (clientY < rect.top || clientY > rect.bottom) return null;
  const x = clientX - rect.left;
  const showPct = Number.isFinite(lcIntradayState.preClose) && lcIntradayState.preClose;
  const layout = chartLayout(rect.width, rect.height, {
    pctAxis: showPct,
    compact: true,
    minPriceH: 48,
    minVolH: 20,
  });
  if (x < layout.price.x || x > layout.price.x + layout.price.w) return null;
  const off = sessionOffsetAtX(x, layout, null);
  if (off == null) return null;
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < items.length; i += 1) {
    const mins = parseClockMinutes(items[i].time);
    const cur = sessionOffset(mins);
    if (cur == null) continue;
    const dist = Math.abs(cur - off);
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  return best;
}

function renderLcIntradayChart(hoverIndex = lcIntradayState.hoverIndex) {
  const canvas = lcEls.intradayChart;
  const wrap = lcEls.intradayWrap;
  if (!canvas || !wrap) return;
  if (!lcChartState.visible) return;

  const dpr = window.devicePixelRatio || 1;
  const cssW = Math.max(180, wrap.clientWidth || 280);
  const cssH = Math.max(100, wrap.clientHeight || 160);
  canvas.width = Math.floor(cssW * dpr);
  canvas.height = Math.floor(cssH * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const colors = chartColors();
  paintChartFrame(ctx, cssW, cssH, colors);
  const items = lcIntradayState.items || [];
  const preClose = lcIntradayState.preClose;
  const showPct = Number.isFinite(preClose) && preClose;
  const layout = chartLayout(cssW, cssH, {
    pctAxis: showPct,
    compact: true,
    minPriceH: 48,
    minVolH: 20,
  });
  const hi =
    hoverIndex == null || hoverIndex < 0 || hoverIndex >= items.length
      ? null
      : hoverIndex;
  const hoverItem = hi != null ? items[hi] : null;
  drawRealtimeChart(ctx, layout, items, preClose, "ticks", colors, hi, {
    sessionAxis: true,
    sessionRange: null,
    nowMinutes:
      lcIntradayState.day === cnSessionDay() && cnMarketPhase() === "live"
        ? cnNowParts().minutes
        : null,
    hoverMinutes: hoverItem ? parseClockMinutes(hoverItem.time) : null,
    hoverPrice: hoverItem ? Number(hoverItem.price) : null,
    hoverVolume: hoverItem ? Number(hoverItem.volume) : null,
  });
  if (hoverItem) fillLcIntradayHoverCard(hoverItem);
  else hideLcIntradayHoverCard();
}

function bindLcIntradayInteractions() {
  if (lcIntradayState.bound) return;
  const wrap = lcEls.intradayWrap;
  const canvas = lcEls.intradayChart;
  if (!wrap || !canvas) return;
  lcIntradayState.bound = true;

  const onMove = (ev) => {
    if (!lcIntradayState.items.length) return;
    const idx = lcIntradayIndexAtClient(ev.clientX, ev.clientY);
    if (idx === lcIntradayState.hoverIndex) return;
    lcIntradayState.hoverIndex = idx;
    renderLcIntradayChart(idx);
  };
  const onLeave = () => {
    if (lcIntradayState.hoverIndex == null) return;
    lcIntradayState.hoverIndex = null;
    renderLcIntradayChart(null);
  };
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerleave", onLeave);
  wrap.addEventListener("pointerleave", onLeave);

  if (typeof ResizeObserver !== "undefined") {
    let roTimer = 0;
    const ro = new ResizeObserver(() => {
      if (!lcChartState.visible) return;
      if (roTimer) window.clearTimeout(roTimer);
      roTimer = window.setTimeout(() => {
        roTimer = 0;
        if (lcChartState.visible) renderLcIntradayChart();
      }, 40);
    });
    ro.observe(wrap);
  }
}

async function applyLcIntradayDay(iso, { force = false } = {}) {
  let next = String(iso || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(next)) next = lcLatestTradeDay();
  const today = cnNowParts().dateStr;
  if (next > today) next = today;
  if (
    !force &&
    lcIntradayState.day === next &&
    lcIntradayState.code === code &&
    (lcIntradayState.items.length || lcIntradayState.loading)
  ) {
    return next;
  }
  return loadLcIntraday(next);
}

async function loadLcIntraday(day) {
  if (!code || !lcEls.intradayChart) return "";
  const target = String(day || lcLatestTradeDay()).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(target)) return "";
  const gen = ++lcIntradayState.loadGen;
  lcIntradayState.loading = true;
  lcIntradayState.code = code;
  lcIntradayState.day = target;
  lcIntradayState.hoverIndex = null;
  hideLcIntradayHoverCard();
  setLcIntradayStatus(`${target} · 加载分时…`);
  try {
    const qs = new URLSearchParams({ code, day: target });
    const json = await api(`/api/stocks/intraday?${qs.toString()}`);
    if (gen !== lcIntradayState.loadGen) return target;
    const data = json.data || {};
    const trends = Array.isArray(data.trends) ? data.trends : [];
    const items = trends.map(lcIntradayTrendToItem);
    let preClose = null;
    for (const t of trends) {
      const base = toFiniteOrNull(t?.base_price);
      if (base != null) {
        preClose = base;
        break;
      }
    }
    lcIntradayState.items = items;
    lcIntradayState.preClose = preClose;
    lcIntradayState.source = String(data.source || "");
    if (!items.length) {
      const msg =
        String(data.error || "").trim() || `${target} 暂无分时数据`;
      setLcIntradayStatus(msg, { empty: true });
      renderLcIntradayChart(null);
      return target;
    }
    const last = items[items.length - 1];
    const src = lcIntradayState.source ? ` · ${lcIntradayState.source}` : "";
    setLcIntradayStatus(
      `${target} · ${items.length}点 · 末 ${fmtNum(last?.price)}${src}`,
    );
    if (lcEls.intradayEmpty) lcEls.intradayEmpty.classList.add("hidden");
    renderLcIntradayChart(null);
    return target;
  } catch (err) {
    if (gen !== lcIntradayState.loadGen) return target;
    lcIntradayState.items = [];
    lcIntradayState.preClose = null;
    setLcIntradayStatus(err.message || "分时加载失败", { empty: true });
    renderLcIntradayChart(null);
    return target;
  } finally {
    if (gen === lcIntradayState.loadGen) lcIntradayState.loading = false;
  }
}

function ensureLcIntradayDefault() {
  if (!lcChartState.visible) return;
  const day = lcIntradayState.day && lcIntradayState.code === code
    ? lcIntradayState.day
    : lcLatestTradeDay();
  void applyLcIntradayDay(day, {
    force: lcIntradayState.code !== code || !lcIntradayState.items.length,
  });
}

function lcIndexDay(value) {
  const raw = String(value || "").trim().replace(/\//g, "-");
  if (/^\d{8}$/.test(raw)) {
    return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
  }
  return raw.slice(0, 10);
}

function lcIndexVisibleItems() {
  const stock = lcChartViewWindow().items || [];
  const map = lcIndexState.byDate;
  return stock.map((d) => {
    const day = lcIndexDay(d?.time);
    const hit = map.get(day);
    if (!hit) return { time: day };
    return {
      ...hit,
      time: day,
      open: Number(hit.open),
      high: Number(hit.high),
      low: Number(hit.low),
      close: Number(hit.close),
      volume: Number(hit.volume) || 0,
    };
  });
}

function setLcIndexChartStatus(message, { empty = false } = {}) {
  if (lcEls.indexChartMeta) {
    lcEls.indexChartMeta.textContent = message || "与右侧日K同步窗口";
  }
  if (lcEls.indexChartEmpty) {
    lcEls.indexChartEmpty.textContent = empty ? message || "暂无指数走势" : "暂无指数走势";
    lcEls.indexChartEmpty.classList.toggle("hidden", !empty);
  }
}

/**
 * 指数画布宽度由网格决定；高度只改指数侧，使
 * 「成交量柱底 → 表头底」高度 / 走势图宽度
 * 与日K（combo：价+量，量下方还有指标区）一致。
 */
function syncLcIndexCanvasAspect() {
  const idxWrap = lcEls.indexChartWrap;
  const dayWrap = lcEls.chartWrap;
  if (!idxWrap || !dayWrap) return false;
  const dw = dayWrap.clientWidth;
  const dh = dayWrap.clientHeight;
  const iw = idxWrap.clientWidth;
  if (dw < 32 || dh < 32 || iw < 32) return false;

  const metric = lcComboMetricState;
  const fundflow =
    metric === "none" ||
    metric === "fundflow" ||
    metric === "margin" ||
    metric === "compare" ||
    metric === "adx" ||
    metric === "kdj" ||
    metric === "rsi" ||
    metric === "cci" ||
    metric === "natr" ||
    metric === "adl" ||
    metric === "cmf" ||
    isLcMacdFamily(metric);
  const dayLayout = chartLayout(dw, dh, {
    combo: metric === "none" || lcComboEnabled(metric),
    fundflow,
  });
  // 日K：画布顶≈表头底 → 成交量底；指数非 combo 时成交量底 = h - pad.bottom
  const daySpan = dayLayout.volume.y + dayLayout.volume.h;
  const padBottom = Number(dayLayout.pad?.bottom) || 22;
  let h = Math.max(120, Math.round((iw * daySpan) / dw + padBottom));
  // 左栏下方要留给「实时」分时：指数高度不超过栏高约 55%
  const col = idxWrap.closest(".line-compare-index");
  const colH = Math.round(col?.clientHeight || 0);
  if (colH > 200) {
    const headFoot = 56;
    const maxH = Math.max(120, Math.floor(colH * 0.55) - headFoot);
    h = Math.min(h, maxH);
  }
  const next = `${h}px`;
  if (idxWrap.style.height === next) return false;
  idxWrap.style.height = next;
  return true;
}

function renderLcIndexChart(hoverIndex = null) {
  const canvas = lcEls.indexChart;
  const wrap = lcEls.indexChartWrap;
  if (!canvas || !wrap) return;
  syncLcIndexCanvasAspect();
  const title =
    lcIndexState.name ||
    lcEls.compareIndexSelect?.selectedOptions?.[0]?.textContent?.trim() ||
    "指数";
  if (lcEls.indexChartTitle) lcEls.indexChartTitle.textContent = title;

  const dpr = window.devicePixelRatio || 1;
  const cssW = Math.max(280, wrap.clientWidth || 480);
  const cssH = Math.max(120, wrap.clientHeight || 240);
  canvas.width = Math.floor(cssW * dpr);
  canvas.height = Math.floor(cssH * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const colors = chartColors();
  paintChartFrame(ctx, cssW, cssH, colors);

  const stockItems = lcChartState.items || [];
  if (!stockItems.length) {
    setLcIndexChartStatus(lcIndexState.loading ? "指数加载中…" : "等待日K", { empty: true });
    return;
  }
  const items = lcIndexVisibleItems();
  const drawable = items.some((d) =>
    [d.open, d.close, d.high, d.low].every((n) => Number.isFinite(Number(n)))
  );
  if (!drawable) {
    setLcIndexChartStatus(
      lcIndexState.loading ? "指数加载中…" : lcIndexState.error || "暂无指数走势",
      { empty: true }
    );
    return;
  }
  const n = items.filter((d) => Number.isFinite(Number(d.close))).length;
  setLcIndexChartStatus(lcIndexStatusText(n, stockItems.length));
  const layout = chartLayout(cssW, cssH);
  const emptyMa = { visible: {} };
  drawKlineChart(ctx, layout, items, "day", colors, hoverIndex, emptyMa);
  drawLcRangePick(ctx, layout, items);
}

function pointerLcIndexOnIndex(evt) {
  const canvas = lcEls.indexChart;
  const items = lcChartState.items || [];
  if (!canvas || !items.length) return null;
  const rect = canvas.getBoundingClientRect();
  const x = evt.clientX - rect.left;
  const layout = chartLayout(rect.width, rect.height);
  if (x < layout.price.x || x > layout.price.x + layout.price.w) return null;
  const t = (x - layout.price.x) / layout.price.w;
  return Math.min(items.length - 1, Math.max(0, Math.floor(t * items.length)));
}

function fillLcIndexHoverCard(absIndex) {
  const card = lcEls.indexChartHoverCard;
  if (!card) return;
  const stockAll = lcChartState.allItems || [];
  let idx = Number.isFinite(Number(absIndex))
    ? Math.min(stockAll.length - 1, Math.max(0, Number(absIndex)))
    : stockAll.length - 1;
  let day = "";
  let hit = null;
  while (idx >= 0) {
    day = lcIndexDay(stockAll[idx]?.time);
    hit = day ? lcIndexState.byDate.get(day) : null;
    if (hit && Number.isFinite(Number(hit.close))) break;
    idx -= 1;
  }
  if (!day || !hit || !Number.isFinite(Number(hit.close))) {
    card.classList.add("hidden");
    card.setAttribute("aria-hidden", "true");
    card.innerHTML = "";
    return;
  }
  const row = (label, valueHtml, valueCls = "") =>
    `<span class="chart-hover-item"><span class="k">${escapeHtml(label)}</span><span class="v ${valueCls}">${valueHtml}</span></span>`;
  let pct = Number(hit.pct_chg);
  if (!Number.isFinite(pct) && idx > 0) {
    const prevDay = lcIndexDay(stockAll[idx - 1]?.time);
    const prev = prevDay ? lcIndexState.byDate.get(prevDay) : null;
    const prevClose = Number(prev?.close);
    const close = Number(hit.close);
    if (Number.isFinite(prevClose) && prevClose && Number.isFinite(close)) {
      pct = ((close - prevClose) / prevClose) * 100;
    }
  }
  const closeCls =
    Number.isFinite(pct) && pct > 0
      ? "change-up"
      : Number.isFinite(pct) && pct < 0
        ? "change-down"
        : "";
  let pctRow = "";
  if (Number.isFinite(pct)) {
    const sign = pct > 0 ? "+" : "";
    const pctCls = pct > 0 ? "change-up" : pct < 0 ? "change-down" : "";
    pctRow = row("涨跌幅", escapeHtml(`${sign}${pct.toFixed(2)}%`), `chart-hover-pct ${pctCls}`);
  }
  const quoteRows = [
    row("开盘", escapeHtml(fmtNum(hit.open))),
    row("最低", escapeHtml(fmtNum(hit.low))),
    row("最高", escapeHtml(fmtNum(hit.high))),
    row("收盘", escapeHtml(fmtNum(hit.close)), closeCls),
    pctRow,
    Number.isFinite(Number(hit.volume)) && Number(hit.volume)
      ? row("成交量", escapeHtml(fmtVol(hit.volume)))
      : "",
  ].filter(Boolean);
  card.innerHTML = `<div class="chart-hover-card-stack"><div class="chart-hover-card-rows chart-hover-card-rows--inline"><span class="chart-hover-card-time">${escapeHtml(
    day || ""
  )}</span>${quoteRows.join("")}</div></div>`;
  card.classList.remove("hidden");
  card.setAttribute("aria-hidden", "false");
}

function hideLcIndexHoverCard() {
  lcIndexState.hoverAbsIndex = null;
  const stockAll = lcChartState.allItems || [];
  const view = lcChartViewWindow();
  const lastAbs = view.total ? view.start + Math.max(0, (view.items || []).length - 1) : -1;
  fillLcIndexHoverCard(stockAll.length ? lastAbs : -1);
}

function updateLcIndexHoverLabel(index) {
  const items = lcChartState.items || [];
  if (index == null || index < 0 || index >= items.length) {
    hideLcIndexHoverCard();
    return;
  }
  lcIndexState.hoverAbsIndex = (Number(lcChartState.viewStart) || 0) + index;
  fillLcIndexHoverCard(lcIndexState.hoverAbsIndex);
}

/** 指数图悬停：写指数卡，并同步右侧个股悬浮（同窗口下标） */
function updateLcIndexHoverPair(index) {
  const items = lcChartState.items || [];
  if (index == null || index < 0 || index >= items.length) {
    /* 避免 hideLcHoverCard ↔ hideLcIndex 交叉递归，两侧各自复位末日 */
    lcChartState.hoverAbsIndex = null;
    lcIndexState.hoverAbsIndex = null;
    const all = lcChartState.allItems || [];
    const lastAbs = all.length ? all.length - 1 : -1;
    fillLcKlineQuoteCard(lastAbs);
    fillLcIndexHoverCard(lastAbs);
    return;
  }
  updateLcIndexHoverLabel(index);
  lcChartState.hoverAbsIndex = (Number(lcChartState.viewStart) || 0) + index;
  fillLcKlineQuoteCard(lcChartState.hoverAbsIndex);
}

function hideLcIndexHoverPair() {
  updateLcIndexHoverPair(null);
}

function lcIndexFetchKey(index, beg, end) {
  return `${index}|${beg}|${end}`;
}

function lcIndexPackCovers(pack, beg, end) {
  if (!pack || !Array.isArray(pack.items) || !pack.items.length) return false;
  const first = lcIndexDay(pack.items[0]?.time);
  const last = lcIndexDay(pack.items[pack.items.length - 1]?.time);
  return Boolean(first && last && first <= beg && last >= end);
}

function rememberLcIndexPack(index, pack) {
  if (!pack?.items?.length) return;
  // 残缺结果不进长期复用槽，避免挡住后续重试 / 完整源
  if (pack.complete === false) return;
  const prev = lcIndexFetchPacks.get(index);
  if (!prev?.items?.length) {
    lcIndexFetchPacks.set(index, pack);
    return;
  }
  const map = new Map();
  for (const row of [...prev.items, ...pack.items]) {
    const day = lcIndexDay(row?.time);
    if (day) map.set(day, row);
  }
  const items = [...map.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .map(([, row]) => row);
  lcIndexFetchPacks.set(index, {
    ...pack,
    items,
    complete: true,
    coverage: pack.coverage || prev.coverage || null,
  });
}

async function fetchLcIndexKline(index, beg, end, { force = false } = {}) {
  const begIso = lcIndexDay(beg);
  const endIso = lcIndexDay(end);
  if (!force) {
    const cached = lcIndexFetchPacks.get(index);
    if (lcIndexPackCovers(cached, begIso, endIso)) {
      return cached;
    }
    for (const [key, pending] of lcIndexFetchInflights) {
      if (!key.startsWith(`${index}|`)) continue;
      try {
        const pack = await pending;
        if (lcIndexPackCovers(pack, begIso, endIso)) return pack;
      } catch {
        /* 并发失败时继续自己拉 */
      }
    }
  }

  const key = lcIndexFetchKey(index, begIso, endIso);
  if (!force && lcIndexFetchInflights.has(key)) {
    return lcIndexFetchInflights.get(key);
  }

  const begYmd = begIso.replace(/-/g, "");
  const endYmd = endIso.replace(/-/g, "");
  // auto：同花顺 → 磁盘缓存 → 腾讯 → 东财；避免只打东财时 RemoteDisconnected 挂死
  const task = (async () => {
    const qs = new URLSearchParams({
      code: index,
      period: "day",
      beg: begYmd,
      end: endYmd,
      limit: "5000",
      source: "auto",
    });
    const json = await api(`/api/exponent/kline?${qs.toString()}`);
    const rows = Array.isArray(json.data?.items) ? json.data.items : [];
    if (!rows.length) {
      throw new Error("指数空 K 线");
    }
    const pack = {
      code: String(json.data?.code || index),
      name: String(json.data?.name || "").trim(),
      source: String(json.data?.source || "auto"),
      complete: json.data?.complete !== false,
      coverage: json.data?.coverage || null,
      items: rows,
    };
    rememberLcIndexPack(index, pack);
    return pack;
  })();

  lcIndexFetchInflights.set(key, task);
  try {
    return await task;
  } finally {
    lcIndexFetchInflights.delete(key);
  }
}

/** 个股日K加载同时预拉指数宽窗，避免 finally 才起步 */
function prefetchLcIndexBars({ force = false } = {}) {
  const index = String(lcEls.compareIndexSelect?.value || "000001").trim() || "000001";
  const end = cnNowParts().dateStr || lcLatestTradeDay();
  const beg = shiftIsoDate(end, -450) || end;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(beg) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) return null;
  return fetchLcIndexKline(index, beg, end, { force }).catch(() => null);
}

function lcIndexStatusText(matched, total) {
  const src = String(lcIndexState.source || "").trim();
  const cov = lcIndexState.coverage;
  const covBars = Number(cov?.bars);
  const gap = Number(total) - Number(matched);
  // 后端 complete 可能因容差误报；窗口内缺日一律标残缺
  const incomplete = lcIndexState.complete === false || gap > 0;
  const parts = [`同步窗口 · ${matched}/${total} 日`];
  if (src) parts.push(src);
  if (incomplete) {
    if (gap > 0) parts.push(`缺 ${gap} 日`);
    else if (Number.isFinite(covBars) && covBars > 0) parts.push(`残缺 ${covBars} 根`);
    else parts.push("残缺");
  }
  return parts.join(" · ");
}

async function ensureLcIndexBars({ force = false } = {}) {
  const all = lcChartState.allItems || [];
  if (!all.length || !lcEls.indexChart) return;
  const index = String(lcEls.compareIndexSelect?.value || "000001").trim() || "000001";
  const beg = lcIndexDay(all[0]?.time);
  const end = lcIndexDay(all[all.length - 1]?.time);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(beg) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) return;
  const covered =
    !force &&
    lcIndexState.code === index &&
    lcIndexState.byDate.size &&
    lcIndexState.beg &&
    lcIndexState.end &&
    lcIndexState.beg <= beg &&
    lcIndexState.end >= end &&
    lcIndexState.complete !== false;
  if (covered) {
    renderLcIndexChart();
    return;
  }

  // 预取/缓存已盖住区间：直接灌入 state，免二次请求
  if (!force) {
    const cached = lcIndexFetchPacks.get(index);
    if (lcIndexPackCovers(cached, beg, end)) {
      const map = new Map();
      for (const row of cached.items) {
        const day = lcIndexDay(row?.time);
        if (day) map.set(day, row);
      }
      lcIndexState.code = cached.code || index;
      lcIndexState.name = cached.name || lcIndexState.name;
      lcIndexState.beg = beg;
      lcIndexState.end = end;
      lcIndexState.byDate = map;
      lcIndexState.source = cached.source || "";
      lcIndexState.complete = true;
      lcIndexState.coverage = cached.coverage || null;
      lcIndexState.error = map.size ? "" : "暂无指数走势";
      lcIndexState.loading = false;
      renderLcIndexChart();
      renderLcUndulate();
      return;
    }
  }

  // 仅向前补缺口时保留已有 map，避免整段重拉闪烁
  let fetchBeg = beg;
  let fetchEnd = end;
  let merge = false;
  if (
    !force &&
    lcIndexState.code === index &&
    lcIndexState.byDate.size &&
    lcIndexState.beg &&
    lcIndexState.end
  ) {
    if (beg < lcIndexState.beg && end <= lcIndexState.end) {
      fetchBeg = beg;
      fetchEnd = lcIndexState.beg;
      merge = true;
    } else if (beg >= lcIndexState.beg && end > lcIndexState.end) {
      fetchBeg = lcIndexState.end;
      fetchEnd = end;
      merge = true;
    }
  }

  const gen = ++lcIndexState.gen;
  lcIndexState.loading = true;
  lcIndexState.error = "";
  renderLcIndexChart();
  try {
    const pack = await fetchLcIndexKline(index, fetchBeg, fetchEnd, { force });
    if (gen !== lcIndexState.gen) return;
    const map = merge ? new Map(lcIndexState.byDate) : new Map();
    for (const row of pack.items) {
      const day = lcIndexDay(row?.time);
      if (day) map.set(day, row);
    }
    lcIndexState.code = pack.code || index;
    lcIndexState.name = pack.name || lcIndexState.name;
    lcIndexState.source = pack.source || "";
    lcIndexState.complete = pack.complete !== false;
    lcIndexState.coverage = pack.coverage || null;
    if (merge) {
      lcIndexState.beg = beg < (lcIndexState.beg || beg) ? beg : lcIndexState.beg;
      lcIndexState.end = end > (lcIndexState.end || end) ? end : lcIndexState.end;
    } else {
      lcIndexState.beg = beg;
      lcIndexState.end = end;
    }
    lcIndexState.byDate = map;
    if (!map.size) {
      lcIndexState.error = "暂无指数走势";
    } else if (pack.complete === false) {
      lcIndexState.error = "指数覆盖不完整";
    } else {
      lcIndexState.error = "";
    }
  } catch (err) {
    if (gen !== lcIndexState.gen) return;
    if (!merge) lcIndexState.byDate = new Map();
    lcIndexState.source = "";
    lcIndexState.complete = false;
    lcIndexState.coverage = null;
    lcIndexState.error = err.message || "指数走势加载失败";
  } finally {
    if (gen === lcIndexState.gen) {
      lcIndexState.loading = false;
      renderLcIndexChart();
      renderLcUndulate();
      hideLcIndexHoverCard();
    }
  }
}

function renderLcChart(hoverIndex = null) {
  renderLcIndexChart(hoverIndex);
  renderLcUndulate();
  const canvas = lcEls.priceChart;
  const wrap = lcEls.chartWrap;
  if (!canvas || !wrap) return;

  const dpr = window.devicePixelRatio || 1;
  const cssW = Math.max(320, wrap.clientWidth || 640);
  const cssH = Math.max(240, wrap.clientHeight || 320);
  // 记录真实布局尺寸，供 K线↔成交 来回切换时跳过重绘
  if (wrap.clientWidth > 0 && wrap.clientHeight > 0) {
    lcSurfacePaint.w = Math.round(wrap.clientWidth);
    lcSurfacePaint.h = Math.round(wrap.clientHeight);
  }
  canvas.width = Math.floor(cssW * dpr);
  canvas.height = Math.floor(cssH * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const colors = chartColors();
  paintChartFrame(ctx, cssW, cssH, colors);
  const items = lcChartState.items || [];
  if (!items.length) {
    return;
  }

  const metric = lcComboMetricState;
  const fundflow = metric === "fundflow";
  const margin = metric === "margin";
  const compare = metric === "compare";
  const adx = metric === "adx";
  const kdj = metric === "kdj";
  const rsi = metric === "rsi";
  const cci = metric === "cci";
  const natr = metric === "natr";
  const adl = metric === "adl";
  const cmf = metric === "cmf";
  const macdFamily = isLcMacdFamily(metric);
  const maGrid = metric === "none";
  const layout = chartLayout(cssW, cssH, {
    combo: maGrid || lcComboEnabled(metric),
    fundflow: maGrid || fundflow || margin || compare || adx || kdj || rsi || cci || natr || adl || cmf || macdFamily,
  });
  const maBundle = filterLcMaBundle(
    getKlineMaBundle(
      lcChartState.allItems,
      lcChartState.viewStart,
      Number(lcChartState.viewSize) || items.length,
      LC_KLINE_MA_LINES
    )
  );
  const sarAligned = visibleLcSarItems(items);
  const bollAligned = visibleLcBollItems(items);
  drawKlineChart(
    ctx,
    layout,
    items,
    "day",
    colors,
    hoverIndex,
    maBundle,
    chartState.extremaEnabled ? chartState.extrema : [],
    visibleLcSectionSegments(),
    sarAligned,
    bollAligned
  );
  drawLcRangePick(ctx, layout, items);
  scheduleExtremaForVisible();
  scheduleLcSections();
  if (maGrid && layout.pe) {
    const viewSize = Number(lcChartState.viewSize) || items.length;
    drawTechMaGrid(
      ctx,
      { x: 0, y: layout.pe.y, w: cssW, h: layout.pe.h },
      items,
      { start: lcChartState.viewStart, size: viewSize },
      maBundle.full,
      colors,
      hoverIndex,
      layout
    );
    return;
  }
  if (!layout.pe) {
    return;
  }

  const metricColors = {
    accent: cssVar("--accent", "#2ad4b8"),
    muted: colors.muted,
    up: colors.up,
    down: colors.down,
    grid: colors.grid,
    cross: colors.cross,
  };
  const metricPane = {
    price: layout.pe,
    volume: { x: layout.pe.x, y: layout.pe.y + layout.pe.h, w: layout.pe.w, h: 0 },
  };
  if (macdFamily) {
    const macdLabel = lcMacdFamilyLabel(metric);
    const macdItems = alignMetricsToKline(items, lcMacdState.items);
    const painted = drawMacdPane(ctx, metricPane, macdItems, metricColors, hoverIndex);
    if (!painted) {
      drawPaneCenterLabel(
        ctx,
        layout.pe,
        lcMacdState.loading
          ? `${macdLabel} 加载中…`
          : lcMacdState.error || `暂无 ${macdLabel}`,
        metricColors
      );
    }
    return;
  }
  if (adx) {
    const adxItems = alignMetricsToKline(items, lcAdxState.items);
    const painted = drawTechLinePane(ctx, metricPane, adxItems, metricColors, hoverIndex, {
      keys: LC_ADX_KEYS,
      levels: LC_ADX_LEVELS,
    });
    if (!painted) {
      drawPaneCenterLabel(
        ctx,
        layout.pe,
        lcAdxState.loading ? "ADX 加载中…" : lcAdxState.error || "暂无 ADX",
        metricColors
      );
    }
    return;
  }
  if (kdj) {
    const kdjItems = alignMetricsToKline(items, lcKdjState.items);
    const painted = drawTechLinePane(ctx, metricPane, kdjItems, metricColors, hoverIndex, {
      keys: LC_KDJ_KEYS,
      levels: LC_KDJ_LEVELS,
    });
    if (!painted) {
      drawPaneCenterLabel(
        ctx,
        layout.pe,
        lcKdjState.loading ? "KDJ 加载中…" : lcKdjState.error || "暂无 KDJ",
        metricColors
      );
    }
    return;
  }
  if (rsi) {
    const rsiItems = alignMetricsToKline(items, lcRsiState.items);
    const painted = drawTechLinePane(ctx, metricPane, rsiItems, metricColors, hoverIndex, {
      keys: LC_RSI_KEYS,
      levels: LC_RSI_LEVELS,
      fixedMin: LC_RSI_MIN,
      fixedMax: LC_RSI_MAX,
    });
    if (!painted) {
      drawPaneCenterLabel(
        ctx,
        layout.pe,
        lcRsiState.loading ? "RSI 加载中…" : lcRsiState.error || "暂无 RSI",
        metricColors
      );
    }
    return;
  }
  if (cci) {
    const cciItems = alignMetricsToKline(items, lcCciState.items);
    const painted = drawTechLinePane(ctx, metricPane, cciItems, metricColors, hoverIndex, {
      keys: LC_CCI_KEYS,
      levels: LC_CCI_LEVELS,
    });
    if (!painted) {
      drawPaneCenterLabel(
        ctx,
        layout.pe,
        lcCciState.loading ? "CCI 加载中…" : lcCciState.error || "暂无 CCI",
        metricColors
      );
    }
    return;
  }
  if (natr) {
    const natrItems = alignMetricsToKline(items, lcNatrState.items);
    const painted = drawTechLinePane(ctx, metricPane, natrItems, metricColors, hoverIndex, {
      keys: LC_NATR_KEYS,
    });
    if (!painted) {
      drawPaneCenterLabel(
        ctx,
        layout.pe,
        lcNatrState.loading ? "NATR 加载中…" : lcNatrState.error || "暂无 NATR",
        metricColors
      );
    }
    return;
  }
  if (adl) {
    const adlItems = alignMetricsToKline(items, lcAdlState.items);
    const painted = drawTechLinePane(ctx, metricPane, adlItems, metricColors, hoverIndex, {
      keys: LC_ADL_KEYS,
    });
    if (!painted) {
      drawPaneCenterLabel(
        ctx,
        layout.pe,
        lcAdlState.loading ? "ADL 加载中…" : lcAdlState.error || "暂无 ADL",
        metricColors
      );
    }
    return;
  }
  if (cmf) {
    const cmfItems = alignMetricsToKline(items, lcCmfState.items);
    const painted = drawTechLinePane(ctx, metricPane, cmfItems, metricColors, hoverIndex, {
      keys: LC_CMF_KEYS,
      levels: LC_CMF_LEVELS,
      centerZero: true,
    });
    if (!painted) {
      drawPaneCenterLabel(
        ctx,
        layout.pe,
        lcCmfState.loading ? "CMF 加载中…" : lcCmfState.error || "暂无 CMF",
        metricColors
      );
    }
    return;
  }
  if (compare) {
    const cmpItems = window.LineCompare?.paneAligned?.(items) || items.map((d) => ({ time: d.time }));
    const meta = window.LineCompare?.paneMeta?.() || {};
    const painted = drawCompareDifBars(ctx, metricPane, cmpItems, metricColors, hoverIndex);
    if (!painted) {
      drawPaneCenterLabel(
        ctx,
        layout.pe,
        meta.loading ? "股指对比加载中…" : meta.error || "暂无股指差值",
        metricColors
      );
    }
    return;
  }
  if (fundflow) {
    const ffItems = alignFundflowToKline(items, fundflowState.allItems, "day");
    if (hasFundflowData(ffItems)) {
      drawGroupedSignedBars(ctx, metricPane, ffItems, visibleFundflowTiers(), metricColors, hoverIndex, {
        mode: "day",
      });
    } else {
      drawPaneCenterLabel(
        ctx,
        layout.pe,
        fundflowState.loading ? "资金流加载中…" : "暂无资金流数据",
        metricColors
      );
    }
    return;
  }
  if (margin) {
    const mgItems = alignMetricsToKline(items, marginState.allItems);
    if (hasMarginSeriesData(mgItems)) {
      drawPeOverlayChart(ctx, metricPane, mgItems, visibleMarginSeries(), metricColors, hoverIndex, {
        yFormat: fmtVol,
        mode: "day",
        skipHoverHair: true,
      });
    } else {
      drawPaneCenterLabel(
        ctx,
        layout.pe,
        marginState.loading ? "两融加载中…" : "暂无融资融券数据",
        metricColors
      );
    }
    return;
  }
  const peItems = alignMetricsToKline(items, peState.allItems);
  if (hasPeSeriesData(peItems)) {
    drawPeOverlayChart(ctx, metricPane, peItems, visiblePeSeries(), metricColors, hoverIndex, {
      formatLabel: fmtNum,
      mode: "day",
      skipHoverHair: true,
    });
  } else {
    drawPaneCenterLabel(ctx, layout.pe, peState.loading ? "估值加载中…" : "暂无估值", metricColors);
  }
}

function fillLcKlineQuoteCard(absIndex) {
  if (!lcEls.chartHoverCard) return;
  const all = lcChartState.allItems || [];
  if (absIndex == null || absIndex < 0 || absIndex >= all.length) {
    lcEls.chartHoverCard.classList.add("hidden");
    lcEls.chartHoverCard.setAttribute("aria-hidden", "true");
    lcEls.chartHoverCard.innerHTML = "";
    return;
  }
  const d = all[absIndex];
  const row = (label, valueHtml, valueCls = "") =>
    `<span class="chart-hover-item"><span class="k">${escapeHtml(label)}</span><span class="v ${valueCls}">${valueHtml}</span></span>`;
  const pctText = (pct) => {
    if (pct == null || !Number.isFinite(Number(pct))) return null;
    const n = Number(pct);
    const cls = n > 0 ? "change-up" : n < 0 ? "change-down" : "";
    const sign = n > 0 ? "+" : "";
    return { text: `${sign}${n.toFixed(2)}%`, cls: `chart-hover-pct ${cls}` };
  };
  let pct = Number(d.pct_chg);
  if ((!Number.isFinite(pct) || pct === 0) && absIndex > 0) {
    const prevClose = Number(all[absIndex - 1].close);
    const close = Number(d.close);
    if (Number.isFinite(prevClose) && prevClose && Number.isFinite(close)) {
      const calc = ((close - prevClose) / prevClose) * 100;
      if (Number.isFinite(calc) && calc !== 0) pct = calc;
      else if (!Number.isFinite(pct)) pct = calc;
    }
  }
  const closeCls =
    Number.isFinite(pct) && pct > 0
      ? "change-up"
      : Number.isFinite(pct) && pct < 0
        ? "change-down"
        : "";
  const p = pctText(pct);
  const { full: maFull } = getKlineMaBundle(
    lcChartState.allItems,
    lcChartState.viewStart,
    lcChartState.viewSize,
    LC_KLINE_MA_LINES
  );
  const maRows = LC_KLINE_MA_LINES.map((line) => {
    if (!lcMaState.visible.has(line.key)) return "";
    const v = maPoint(maFull[line.key] || [], absIndex);
    if (v == null) return "";
    return row(line.label, `<span style="color:${line.color}">${escapeHtml(fmtNum(v))}</span>`);
  }).filter(Boolean);
  const quoteRows = [
    row("开盘", escapeHtml(fmtNum(d.open))),
    row("最低", escapeHtml(fmtNum(d.low))),
    row("最高", escapeHtml(fmtNum(d.high))),
    row("收盘", escapeHtml(fmtNum(d.close)), closeCls),
    p ? row("涨跌幅", escapeHtml(p.text), p.cls) : "",
    row("成交量", escapeHtml(fmtVol(d.volume))),
  ].filter(Boolean);
  const auxRows = [...maRows];
  if (lcSarState.enabled) {
    const sarHit = alignMetricsToKline([d], lcSarState.items)[0];
    if (sarHit) auxRows.push(...sarHoverRows(sarHit, row));
  }
  if (lcBollState.enabled) {
    const bollHit = alignMetricsToKline([d], lcBollState.items)[0];
    if (bollHit) auxRows.push(...bollHoverRows(bollHit, row));
  }
  if (lcComboMetricState === "fundflow") {
    const ff = fundflowAtTime(d.time);
    if (ff) auxRows.push(...fundflowHoverRows(ff, row));
  } else if (lcComboMetricState === "margin") {
    const mg = marginAtTime(d.time);
    if (mg) auxRows.push(...marginHoverRows(mg, row));
  } else if (lcComboMetricState === "compare") {
    const hit = window.LineCompare?.paneAtDate?.(d.time);
    if (hit) auxRows.push(...compareHoverRows(hit, row));
    auxRows.push(...undulateHoverRows(d.time, row));
  } else if (lcComboMetricState === "adx") {
    const hit = alignMetricsToKline([d], lcAdxState.items)[0];
    if (hit) auxRows.push(...adxHoverRows(hit, row));
  } else if (lcComboMetricState === "kdj") {
    const hit = alignMetricsToKline([d], lcKdjState.items)[0];
    if (hit) auxRows.push(...kdjHoverRows(hit, row));
  } else if (lcComboMetricState === "rsi") {
    const hit = alignMetricsToKline([d], lcRsiState.items)[0];
    if (hit) auxRows.push(...rsiHoverRows(hit, row));
  } else if (lcComboMetricState === "cci") {
    const hit = alignMetricsToKline([d], lcCciState.items)[0];
    if (hit) auxRows.push(...cciHoverRows(hit, row));
  } else if (lcComboMetricState === "natr") {
    const hit = alignMetricsToKline([d], lcNatrState.items)[0];
    if (hit) auxRows.push(...natrHoverRows(hit, row));
  } else if (lcComboMetricState === "adl") {
    const hit = alignMetricsToKline([d], lcAdlState.items)[0];
    if (hit) auxRows.push(...adlHoverRows(hit, row));
  } else if (lcComboMetricState === "cmf") {
    const hit = alignMetricsToKline([d], lcCmfState.items)[0];
    if (hit) auxRows.push(...cmfHoverRows(hit, row));
  } else if (isLcMacdFamily()) {
    const hit = alignMetricsToKline([d], lcMacdState.items)[0];
    if (hit) {
      auxRows.push(
        ...macdHoverRows(hit, row, { histLabel: lcMacdFamilyLabel() })
      );
    }
  } else if (lcComboMetricState === "pe") {
    const peRow = alignMetricsToKline([d], peState.allItems)[0];
    if (peRow) auxRows.push(...peHoverRows(peRow, row));
  }
  const line = (items, withTime = false) =>
    `<div class="chart-hover-card-rows chart-hover-card-rows--inline">${
      withTime ? `<span class="chart-hover-card-time">${escapeHtml(d.time || "")}</span>` : ""
    }${items.join("")}</div>`;
  lcEls.chartHoverCard.innerHTML = `<div class="chart-hover-card-stack">${line(quoteRows, true)}${
    auxRows.length ? line(auxRows) : ""
  }</div>`;
  lcEls.chartHoverCard.classList.remove("hidden");
  lcEls.chartHoverCard.setAttribute("aria-hidden", "false");
}

function hideLcHoverCard() {
  lcChartState.hoverAbsIndex = null;
  const all = lcChartState.allItems || [];
  fillLcKlineQuoteCard(all.length ? all.length - 1 : -1);
  hideLcIndexHoverCard();
}

function updateLcHoverLabel(index) {
  const items = lcChartState.items || [];
  if (index == null || index < 0 || index >= items.length) {
    hideLcHoverCard();
    return;
  }
  lcChartState.hoverAbsIndex = (Number(lcChartState.viewStart) || 0) + index;
  fillLcKlineQuoteCard(lcChartState.hoverAbsIndex);
  /* 左右同窗口：个股悬停时同步指数悬浮卡 */
  updateLcIndexHoverLabel(index);
}

function pointerLcIndex(evt) {
  const canvas = lcEls.priceChart;
  const wrap = lcEls.chartWrap;
  const items = lcChartState.items || [];
  if (!canvas || !wrap || !items.length) return null;
  const rect = canvas.getBoundingClientRect();
  const x = evt.clientX - rect.left;
  const layout = chartLayout(rect.width, rect.height, {
    combo: lcComboMetricState === "none" || lcComboEnabled(),
  });
  if (x < layout.price.x || x > layout.price.x + layout.price.w) return null;
  const t = (x - layout.price.x) / layout.price.w;
  return Math.min(items.length - 1, Math.max(0, Math.floor(t * items.length)));
}

function panLcChartByPixels(dx, canvasWidth) {
  const { size, maxStart } = lcChartViewWindow();
  if (maxStart <= 0 || size <= 0) return false;
  const layout = chartLayout(canvasWidth, 300);
  const barW = layout.price.w / size;
  if (barW <= 0) return false;
  const deltaBars = Math.round(-dx / barW);
  if (!deltaBars) return false;
  setLcChartViewStart(lcChartState.viewStart + deltaBars, { render: true });
  return true;
}

function applyLcComboMetric(metric, { force = false } = {}) {
  if (
    !["none", "pe", "fundflow", "margin", "compare", "macd", "adx", "kdj", "rsi", "cci", "natr", "adl", "cmf"].includes(metric) ||
    (!force && metric === lcComboMetricState)
  ) {
    return;
  }
  lcComboMetricState = metric;
  if (lcEls.comboMetricSelect && lcEls.comboMetricSelect.value !== metric) {
    lcEls.comboMetricSelect.value = metric;
  }
  syncLcCategoryUi();
  syncLcComboLegend();
  if (metric === "fundflow" && !fundflowState.loading && !(fundflowState.allItems || []).length) {
    void loadFundflowChart();
  } else if (metric === "margin" && !marginState.loading && !(marginState.allItems || []).length) {
    void loadMarginChart();
  } else if (metric === "compare") {
    void refreshLcComparePane();
    return;
  } else if (metric === "adx") {
    void refreshLcAdx();
    return;
  } else if (metric === "kdj") {
    void refreshLcKdj();
    return;
  } else if (metric === "rsi") {
    void refreshLcRsi();
    return;
  } else if (metric === "cci") {
    void refreshLcCci();
    return;
  } else if (metric === "natr") {
    void refreshLcNatr();
    return;
  } else if (metric === "adl") {
    void refreshLcAdl();
    return;
  } else if (metric === "cmf") {
    void refreshLcCmf();
    return;
  } else if (isLcMacdFamily(metric)) {
    void refreshLcMacd();
    return;
  }
  renderLcChart();
  hideLcHoverCard();
}

async function loadLcChart({ force = false } = {}) {
  if (!code || !lcEls.priceChart) return;
  lcChartState.mode = "day";
  lcChartState.adjust = "qfq";
  lcChartState.loading = true;
  setLcChartSource("加载中…");
  setLcChartStatus(`正在加载日K…`);
  hideLcHoverCard();
  // 与个股日K并行预拉指数，缩短左栏等待
  void prefetchLcIndexBars({ force });

  try {
    const canReuse =
      !force &&
      chartState.mode === "day" &&
      chartState.adjust === "qfq" &&
      Array.isArray(chartState.allItems) &&
      chartState.allItems.length;
    if (canReuse) {
      resetLcChartViewport(chartState.allItems.slice());
      lcChartState.source = chartState.source || "";
      lcChartState.historyExhausted = Boolean(chartState.historyExhausted);
    } else {
      const conf = CHART_MODES.day;
      const qs = new URLSearchParams({
        code,
        period: "day",
        adjust: "qfq",
        limit: String(conf.limit || 320),
      });
      const json = await api(`/api/stocks/line?${qs.toString()}`);
      const data = json.data || {};
      resetLcChartViewport(data.items || []);
      lcChartState.historyExhausted = Boolean(data.full_history);
      lcChartState.source = data.source || "";
    }

    lcChartState.code = code;
    const count = lcChartState.allItems.length;
    if (!count) {
      abortLcSar();
      lcSarState.items = [];
      lcSarState.key = "";
      lcSarState.error = "";
      lcSarState.loading = false;
      abortLcBoll();
      clearLcBollState();
      clearLcAdxState();
      clearLcKdjState();
      clearLcRsiState();
      clearLcCciState();
      clearLcNatrState();
      clearLcAdlState();
      clearLcCmfState();
      setLcChartSource("");
      setLcChartStatus("暂无走势数据", { empty: true });
      hideLcHoverCard();
      renderLcChart();
      return;
    }
    refreshLcChartWindowStatus();
    syncLcComboLegend();
    hideLcHoverCard();
    // 有日K后立刻对齐指数，不再等 compare/macd 结束
    void ensureLcIndexBars({ force });
    void refreshLcUndulate();
    ensureLcIntradayDefault();
    void refreshLcSar();
    void refreshLcBoll();
    if (lcComboMetricState === "compare") {
      await refreshLcComparePane();
    } else if (lcComboMetricState === "adx") {
      await refreshLcAdx();
    } else if (lcComboMetricState === "kdj") {
      await refreshLcKdj();
    } else if (lcComboMetricState === "rsi") {
      await refreshLcRsi();
    } else if (lcComboMetricState === "cci") {
      await refreshLcCci();
    } else if (lcComboMetricState === "natr") {
      await refreshLcNatr();
    } else if (lcComboMetricState === "adl") {
      await refreshLcAdl();
    } else if (lcComboMetricState === "cmf") {
      await refreshLcCmf();
    } else if (isLcMacdFamily()) {
      await refreshLcMacd();
    } else {
      renderLcChart();
    }
  } catch (err) {
    abortLcSar();
    lcSarState.items = [];
    lcSarState.key = "";
    lcSarState.error = "";
    lcSarState.loading = false;
    abortLcBoll();
    clearLcBollState();
    clearLcAdxState();
    clearLcKdjState();
    clearLcRsiState();
    clearLcCciState();
    clearLcNatrState();
    clearLcAdlState();
    clearLcCmfState();
    resetLcChartViewport([]);
    lcChartState.source = "";
    setLcChartSource("");
    setLcChartStatus(err.message || "走势加载失败", { empty: true });
    hideLcHoverCard();
    renderLcChart();
  } finally {
    lcChartState.loading = false;
  }
}

function refreshLcChartIfVisible() {
  if (!lcChartState.visible || !lcEls.priceChart) return;
  renderLcChart();
}

function setupLcChart() {
  if (!lcEls.priceChart || lcChartState.bound) return;
  lcChartState.bound = true;
  bindLcSigma();

  lcEls.chartStepPrev?.addEventListener("click", () => void stepLcChartByBar(-1));
  lcEls.chartStepNext?.addEventListener("click", () => void stepLcChartByBar(1));

  lcEls.comboMetricSelect?.addEventListener("change", () => {
    applyLcComboMetric(lcEls.comboMetricSelect.value);
  });
  syncLcCategoryUi();
  lcEls.compareIndexSelect?.addEventListener("change", () => {
    const next = String(lcEls.compareIndexSelect.value || "000001").trim() || "000001";
    window.LineCompare?.setPaneIndex?.(next);
    lcIndexFetchPacks.delete(next);
    if (lcComboMetricState === "compare") void refreshLcComparePane({ force: true });
    window.LineCompare?.rerunForPaneIndex?.(next)?.catch?.(() => {});
    void ensureLcIndexBars({ force: true });
    scheduleLcConclusion();
  });
  lcEls.compareFactorSelect?.addEventListener("change", () => {
    const next = String(lcEls.compareFactorSelect.value || "close").trim() || "close";
    window.LineCompare?.setActiveFactor?.(next);
    if (lcComboMetricState !== "compare") return;
    renderLcChart();
    hideLcHoverCard();
  });
  const onLcMacdParamChange = () => {
    if (!isLcMacdFamily()) return;
    void refreshLcMacd({ force: true });
  };
  lcEls.macdPriceSelect?.addEventListener("change", onLcMacdParamChange);
  lcEls.macdParamsSelect?.addEventListener("change", onLcMacdParamChange);
  syncLcMacdParamsUi();
  syncLcSarToggleUi();
  lcEls.sarToggle?.addEventListener("change", () => {
    lcSarState.enabled = Boolean(lcEls.sarToggle.checked);
    void refreshLcSar({ force: true });
  });
  syncLcBollToggleUi();
  lcEls.bollToggle?.addEventListener("change", () => {
    lcBollState.enabled = Boolean(lcEls.bollToggle.checked);
    void refreshLcBoll({ force: true });
  });
  syncLcSectionToggleUi();
  lcEls.sectionToggle?.addEventListener("change", () => {
    lcSectionState.enabled = Boolean(lcEls.sectionToggle.checked);
    if (lcSectionState.enabled) {
      scheduleLcSections();
    } else {
      window.clearTimeout(lcSectionTimer);
      lcSectionTimer = 0;
    }
    refreshLcChartWindowStatus();
    renderLcChart();
    hideLcHoverCard();
  });
  syncLcMaLegendUi();
  lcEls.maLegendWrap
    ?.querySelectorAll(".fundflow-legend-item input[type=checkbox]")
    .forEach((input) => {
      input.addEventListener("change", () => {
        const label = input.closest(".fundflow-legend-item");
        const key = label?.getAttribute("data-series");
        if (!key || !LC_KLINE_MA_LINES.some((line) => line.key === key)) return;
        if (input.checked) lcMaState.visible.add(key);
        else lcMaState.visible.delete(key);
        syncLcMaLegendUi();
        renderLcChart();
        hideLcHoverCard();
      });
    });

  const bindLegend = (wrap, kind) => {
    if (!wrap) return;
    wrap.querySelectorAll(".fundflow-legend-item input[type=checkbox]").forEach((input) => {
      input.addEventListener("change", () => {
        const label = input.closest(".fundflow-legend-item");
        if (kind === "fundflow") {
          const tier = label?.getAttribute("data-tier");
          if (!tier) return;
          if (input.checked) fundflowState.visibleTiers.add(tier);
          else if (fundflowState.visibleTiers.size <= 1) {
            input.checked = true;
            return;
          } else fundflowState.visibleTiers.delete(tier);
          syncFundflowLegendUi();
          syncLcFundflowLegendUi();
        } else if (kind === "pe") {
          const series = label?.getAttribute("data-series");
          if (!series || !PE_SERIES[series]) return;
          if (input.checked) peState.visibleSeries.add(series);
          else if (peState.visibleSeries.size <= 1) {
            input.checked = true;
            return;
          } else peState.visibleSeries.delete(series);
          syncPeLegendUi();
          syncLcPeLegendUi();
        } else if (kind === "margin") {
          const series = label?.getAttribute("data-series");
          if (!series || !MARGIN_SERIES[series]) return;
          if (input.checked) marginState.visibleSeries.add(series);
          else if (marginState.visibleSeries.size <= 1) {
            input.checked = true;
            return;
          } else marginState.visibleSeries.delete(series);
          syncMarginLegendUi();
          syncLcMarginLegendUi();
        }
        renderChart();
        refreshKlineQuoteCard();
        renderLcChart();
        hideLcHoverCard();
      });
    });
  };
  bindLegend(lcEls.fundflowLegendWrap, "fundflow");
  bindLegend(lcEls.peLegendWrap, "pe");
  bindLegend(lcEls.marginLegendWrap, "margin");
  syncLcFundflowLegendUi();
  syncLcPeLegendUi();
  syncLcMarginLegendUi();
  syncLcComboLegend();

  bindChartPaneInteractions({
    canvas: lcEls.priceChart,
    wrap: lcEls.chartWrap,
    scrollBar: lcEls.chartScrollBar,
    hideHover: hideLcHoverCard,
    updateHover: updateLcHoverLabel,
    render: renderLcChart,
    pointerIndexAt: pointerLcIndex,
    panByPixels: panLcChartByPixels,
    viewWindow: lcChartViewWindow,
    setViewStart: setLcChartViewStart,
    zoomViewport: zoomLcChartViewport,
    syncScrollBar: syncLcChartScrollBar,
    onTap: handleLcRangeTap,
  });

  if (lcEls.indexChart) {
    bindChartPaneInteractions({
      canvas: lcEls.indexChart,
      wrap: lcEls.indexChartWrap,
      scrollBar: lcEls.indexChartScrollBar,
      hideHover: hideLcIndexHoverPair,
      updateHover: updateLcIndexHoverPair,
      render: renderLcChart,
      pointerIndexAt: pointerLcIndexOnIndex,
      panByPixels: panLcChartByPixels,
      viewWindow: lcChartViewWindow,
      setViewStart: setLcChartViewStart,
      zoomViewport: zoomLcChartViewport,
      syncScrollBar: syncLcChartScrollBar,
      onTap: handleLcRangeTap,
    });
  }

  bindLcIntradayInteractions();

  if (typeof ResizeObserver !== "undefined" && lcEls.chartWrap) {
    let lcAspectFrame = 0;
    const ro = new ResizeObserver(() => {
      window.cancelAnimationFrame(lcAspectFrame);
      lcAspectFrame = window.requestAnimationFrame(() => {
        if (syncLcIndexCanvasAspect()) {
          renderLcChart();
          renderLcIntradayChart();
        }
      });
    });
    ro.observe(lcEls.chartWrap);
  }
}

function syncLcFundflowLegendUi() {
  if (!lcEls.fundflowLegendWrap) return;
  lcEls.fundflowLegendWrap.querySelectorAll(".fundflow-legend-item").forEach((label) => {
    const tier = label.getAttribute("data-tier");
    const input = label.querySelector("input[type=checkbox]");
    if (!tier || !input) return;
    input.checked = fundflowState.visibleTiers.has(tier);
  });
}

function syncLcPeLegendUi() {
  if (!lcEls.peLegendWrap) return;
  lcEls.peLegendWrap.querySelectorAll(".fundflow-legend-item").forEach((label) => {
    const series = label.getAttribute("data-series");
    const input = label.querySelector("input[type=checkbox]");
    if (!series || !input) return;
    input.checked = peState.visibleSeries.has(series);
  });
}

function syncLcMarginLegendUi() {
  if (!lcEls.marginLegendWrap) return;
  lcEls.marginLegendWrap.querySelectorAll(".fundflow-legend-item").forEach((label) => {
    const series = label.getAttribute("data-series");
    const input = label.querySelector("input[type=checkbox]");
    if (!series || !input) return;
    input.checked = marginState.visibleSeries.has(series);
  });
}

/* -------------------- 技术结论面板（/api/stocks/line-conclusion） -------------------- */
const LC_CONCLUSION_GROUPS = ["基础类", "趋势类", "动量类", "量能类", "波动类", "对比类"];
let lcConclusionTimer = 0;
const lcConclusionState = {
  loading: false,
  error: "",
  pack: null,
  key: "",
  gen: 0,
  open: new Set(),   // 已展开的 "类|指标" 键
  collapsed: false,
  bound: false,
  abort: null,
};

function lcConclusionBoard() {
  return document.querySelector(".line-compare-board");
}

function lcConclusionIndex() {
  const v = String(lcEls.compareIndexSelect?.value || lcIndexState.code || "000300").trim();
  return v || "000300";
}

// ---- 数值 / 方向格式化 ----
function lcFmtNum(v, d = 2) {
  if (v === null || v === undefined || v === "" || !Number.isFinite(Number(v))) return "—";
  return Number(v).toFixed(d).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
}
function lcFmtCompact(v) {
  if (v === null || v === undefined || v === "" || !Number.isFinite(Number(v))) return "—";
  const n = Number(v);
  const abs = Math.abs(n);
  if (abs >= 1e8) return lcFmtNum(n / 1e8, 2) + "亿";
  if (abs >= 1e4) return lcFmtNum(n / 1e4, 2) + "万";
  return lcFmtNum(n, 0);
}
function lcSignTone(v) {
  return v > 0 ? "up" : v < 0 ? "down" : "flat";
}
function lcDirArrow(d) {
  return d === "向上" || d === "上行" ? "↑" : d === "向下" || d === "下行" ? "↓" : "→";
}
function lcDirTone(d) {
  return d === "向上" || d === "上行" ? "up" : d === "向下" || d === "下行" ? "down" : "flat";
}

// ---- 各指标结构化视图：角标(结论) + 关键要素 ----
// 每个函数拿到 result，返回 { text, tone } 或要素数组 { label, value?, tone?, bar?, pct? }。
const LC_METRIC_VIEW = {
  "均线": {
    badge(r) {
      const ds = Object.values(r.direction || {});
      const up = ds.filter((d) => d === "向上").length;
      const down = ds.filter((d) => d === "向下").length;
      if (!ds.length || ds.every((d) => d === "数据不足")) return { text: "数据不足", tone: "flat" };
      if (up === ds.length) return { text: "多头排列", tone: "up" };
      if (down === ds.length) return { text: "空头排列", tone: "down" };
      if (up > down) return { text: "偏多", tone: "up" };
      if (down > up) return { text: "偏空", tone: "down" };
      return { text: "交织", tone: "flat" };
    },
  },
  "价格前低": {
    badge(r) {
      const p = r.percentile?.["240"] ?? r.percentile?.["60"];
      if (p == null) return { text: "—", tone: "flat" };
      if (p >= 0.7) return { text: "近高位", tone: "up" };
      if (p <= 0.3) return { text: "近低位", tone: "down" };
      return { text: "中位", tone: "flat" };
    },
    facts(r) {
      const out = [];
      const near = r.near || {};
      // 当前股价近峰还是近谷（取更贴近的一侧）
      if (near.closer_label) {
        out.push({
          label: "近峰/近谷",
          value: near.closer_label,
          tone: near.closer === "peak" ? "up" : near.closer === "trough" ? "down" : "flat",
        });
      }
      if (near.closer_date || near.closer_price != null) {
        const d = String(near.closer_date || "").slice(5);
        const p = near.closer_price != null ? "@" + lcFmtNum(near.closer_price, 2) : "";
        out.push({ label: "参照", value: `${d} ${p}`.trim(), tone: "flat" });
      }
      // 当前股价位于 3/5/10/20/60/120/240/720 日窗口的排名
      const rank = r.rank || {};
      for (const w of ["3", "5", "10", "20", "60", "120", "240", "720"]) {
        const v = rank[w];
        if (v == null) continue;
        out.push({ label: w + "日排名", value: `第${lcFmtNum(v, 0)}/${w}`, tone: "flat" });
      }
      const pct = r.percentile?.["240"];
      if (pct != null) out.push({ bar: true, label: "240日分位", pct });
      return out;
    },
  },
  "MACD": {
    badge(r) {
      const s = r.signal || "";
      return { text: s, tone: /金叉/.test(s) ? "up" : /死叉/.test(s) ? "down" : "flat" };
    },
    facts(r) {
      return [
        ...(r.date ? [{ label: "开始", value: String(r.date).slice(5), tone: "flat" }] : []),
        ...(r.days != null ? [{ label: "持续", value: r.days + "日", tone: "flat" }] : []),
        { label: "DIF", value: lcFmtNum(r.dif, 3), tone: lcSignTone(r.dif) },
        { label: "DEA", value: lcFmtNum(r.dea, 3), tone: lcSignTone(r.dea) },
      ];
    },
  },
  "ADX": {
    badge(r) {
      const di = r.di_cross?.signal || "";
      if (/转多/.test(di)) return { text: "转多", tone: "up" };
      if (/转空/.test(di)) return { text: "转空", tone: "down" };
      return r.trend_strong ? { text: "趋势强", tone: "up" } : { text: "震荡", tone: "flat" };
    },
    facts(r) {
      const ev = r.di_cross || r.adx_cross || null;
      return [
        ...(ev?.date ? [{ label: "开始", value: String(ev.date).slice(5), tone: "flat" }] : []),
        ...(ev?.days != null ? [{ label: "持续", value: ev.days + "日", tone: "flat" }] : []),
        { label: "ADX", value: lcFmtNum(r.adx, 1), tone: r.trend_strong ? "up" : "flat" },
        ...(r.threshold != null ? [{ label: "阈值", value: lcFmtNum(r.threshold, 0), tone: "flat" }] : []),
      ];
    },
  },
  "SAR": {
    badge(r) { return { text: r.trend > 0 ? "多头" : "空头", tone: r.trend > 0 ? "up" : "down" }; },
    facts(r) {
      return [
        ...(r.date ? [{ label: "开始", value: String(r.date).slice(5), tone: "flat" }] : []),
        ...(r.days != null ? [{ label: "持续", value: r.days + "日", tone: "flat" }] : []),
        ...(r.sar != null ? [{ label: "SAR", value: lcFmtNum(r.sar, 2), tone: "flat" }] : []),
        ...(r.reversal ? [{ label: "当日", value: "翻转", tone: "warn" }] : []),
      ];
    },
  },
  "KDJ": {
    badge(r) {
      const t = r.zone === "高位区" ? "warn" : r.zone === "低位区" ? "down" : "flat";
      return { text: (r.zone || "—").replace("区", ""), tone: t };
    },
    facts(r) {
      return [
        ...(r.cross?.date ? [{ label: "开始", value: String(r.cross.date).slice(5), tone: "flat" }] : []),
        ...(r.cross?.days != null ? [{ label: "持续", value: r.cross.days + "日", tone: "flat" }] : []),
        { label: "K", value: lcFmtNum(r.k, 1), tone: r.k > 80 ? "warn" : r.k < 20 ? "down" : "flat" },
        { label: "D", value: lcFmtNum(r.d, 1), tone: "flat" },
        { label: "J", value: lcFmtNum(r.j, 1), tone: r.j > 100 ? "warn" : r.j < 0 ? "down" : "flat" },
        ...(r.cross ? [{ label: "交叉", value: /金叉/.test(r.cross.signal) ? "金叉" : "死叉", tone: /金叉/.test(r.cross.signal) ? "up" : "down" }] : []),
      ];
    },
  },
  "RSI": {
    badge(r) {
      const t = r.divergence?.type;
      if (t && t !== "none") return { text: t, tone: t === "顶背离" ? "down" : "up" };
      const p = r.percentile_60;
      if (p == null) return { text: "—", tone: "flat" };
      if (p >= 0.7) return { text: "偏高", tone: "warn" };
      if (p <= 0.3) return { text: "偏低", tone: "down" };
      return { text: "中性", tone: "flat" };
    },
    facts(r) {
      return [
        { label: "RSI", value: lcFmtNum(r.rsi, 1), tone: r.rsi > 70 ? "warn" : r.rsi < 30 ? "down" : "flat" },
        ...(r.event?.signal ? [{
          label: "触发",
          value: r.event.signal.replace(/\(.*\)/, "") + (r.event.days != null ? `·${r.event.days}日` : ""),
          tone: /上穿/.test(r.event.signal) ? "up" : "down",
        }] : []),
        ...(r.percentile_60 != null ? [{ bar: true, label: "60日分位", pct: r.percentile_60 }] : []),
        ...(r.percentile_120 != null ? [{ bar: true, label: "120日分位", pct: r.percentile_120 }] : []),
      ];
    },
  },
  "CCI": {
    badge(r) {
      const t = r.zone === "强势区" ? "up" : r.zone === "弱势区" ? "down" : "flat";
      return { text: r.zone || "—", tone: t };
    },
    facts(r) {
      return [
        { label: "CCI", value: lcFmtNum(r.cci, 1), tone: r.cci > 100 ? "up" : r.cci < -100 ? "down" : "flat" },
        ...(r.event?.signal ? [{
          label: "触发",
          value: r.event.signal.replace(/\(.*\)/, "") + (r.event.days != null ? `·${r.event.days}日` : ""),
          tone: /回升|上穿/.test(r.event.signal) ? "up" : "down",
        }] : []),
        ...(r.percentile_60 != null ? [{ bar: true, label: "60日分位", pct: r.percentile_60 }] : []),
      ];
    },
  },
  "BOLL": {
    badge(r) {
      return { text: r.bandwidth_trend || "—", tone: r.bandwidth_trend === "收窄" ? "warn" : "flat" };
    },
    facts(r) {
      return [
        { label: "PB", value: lcFmtNum(r.pb, 2), tone: r.pb > 1 ? "up" : r.pb < 0 ? "down" : "flat" },
        { label: "带宽", value: lcFmtNum(r.bandwidth, 4), tone: "flat" },
        ...(r.bandwidth_percentile_60 != null ? [{ bar: true, label: "60日分位", pct: r.bandwidth_percentile_60 }] : []),
        ...(r.pb_cross?.signal ? [{
          label: "轨道",
          value: r.pb_cross.signal.replace(/\(.*\)/, "") + (r.pb_cross.days != null ? `·${r.pb_cross.days}日` : ""),
          tone: /上穿|突破|回升/.test(r.pb_cross.signal) ? "up" : "down",
        }] : []),
      ];
    },
  },
  "NATR": {
    badge(r) {
      const t = r.trend === "放大" ? "warn" : r.trend === "收敛" ? "down" : "flat";
      return { text: r.trend || "—", tone: t };
    },
    facts(r) {
      return [
        { label: "NATR", value: lcFmtNum(r.natr, 2), tone: "flat" },
        ...(r.percentile_120 != null ? [{ bar: true, label: "120日分位", pct: r.percentile_120 }] : []),
        ...(r.ratio_5_20 != null ? [{ label: "波动比", value: lcFmtNum(r.ratio_5_20, 2), tone: "flat" }] : []),
      ];
    },
  },
  "ADL": {
    badge(r) {
      const t = r.divergence?.type;
      if (t && t !== "none") return { text: t === "顶背离" ? "价量顶背离" : "价量底背离", tone: t === "顶背离" ? "down" : "up" };
      const d = r.trend?.direction || "";
      return { text: d || "—", tone: lcDirTone(d) };
    },
    facts(r) {
      return [
        { label: "ADL", value: lcFmtCompact(r.adl), tone: "flat" },
        ...(r.trend?.direction ? [{ label: "20日", value: lcDirArrow(r.trend.direction), tone: lcDirTone(r.trend.direction) }] : []),
        ...(r.percentile_60 != null ? [{ bar: true, label: "60日分位", pct: r.percentile_60 }] : []),
      ];
    },
  },
  "CMF": {
    badge(r) {
      const m = r.price_match || "";
      const t = /背离/.test(m) ? "warn"
        : /价涨资金流入/.test(m) ? "up"
        : /价跌资金流出/.test(m) ? "down"
        : "flat";
      return { text: m.replace(/\(.*\)/, "") || "—", tone: t };
    },
    facts(r) {
      return [
        { label: "CMF", value: lcFmtNum(r.cmf, 3), tone: lcSignTone(r.cmf) },
        ...(r.zero_cross?.signal ? [{
          label: "0轴",
          value: r.zero_cross.signal.replace(/\(.*\)/, "") + (r.zero_cross.days != null ? `·${r.zero_cross.days}日` : ""),
          tone: /上穿/.test(r.zero_cross.signal) ? "up" : "down",
        }] : []),
        ...(r.mean_20 != null ? [{ label: "20日均", value: lcFmtNum(r.mean_20, 3), tone: lcSignTone(r.mean_20) }] : []),
      ];
    },
  },
  "股指对比": {
    badge(r) {
      const e = r.edge?.["60"];
      if (e == null) return { text: "—", tone: "flat" };
      const nm = r.index_name || "";
      return e > 0 ? { text: "跑赢" + nm, tone: "up" }
        : e < 0 ? { text: "跑输" + nm, tone: "down" }
        : { text: "持平", tone: "flat" };
    },
    facts(r) {
      return Object.entries(r.edge || {}).map(([n, v]) => ({
        label: n + "日", value: (Number(v) > 0 ? "+" : "") + lcFmtNum(v, 2) + "%", tone: lcSignTone(v),
      }));
    },
  },
};

// ---- 展开详情：字段中文标签 + 非标量分组 ----
const LC_LABELS = {
  slope: "斜率", diff: "乖离", direction: "方向", slope_days: "斜率持续(日)", hold: "站稳/跌破",
  near: "参考峰谷", rank: "排名", percentile: "分位",
  date: "起始", days: "持续", dif: "DIF", dea: "DEA", underwater: "水下", zone_now: "当前水位",
  adx: "ADX", trend_strong: "趋势强", threshold: "阈值", di_cross: "DI交叉", adx_cross: "ADX交叉",
  trend: "趋势", reversal: "当日翻转", k: "K", d: "D", j: "J", zone: "区域", cross: "交叉",
  j_extreme: "J极值", state: "状态", j_percentile: "J分位", rsi: "RSI", event: "事件",
  percentile_60: "近60日分位", percentile_120: "近120日分位", divergence: "背离",
  cci: "CCI", pb: "PB", bandwidth: "带宽", pb_cross: "轨道事件",
  bandwidth_percentile_60: "带宽分位", bandwidth_trend: "带宽趋势",
  natr: "NATR", ratio_5_20: "波动比(5/20)", adl: "ADL", cmf: "CMF", zero_cross: "0轴穿越",
  mean_20: "近20日均值", price_match: "量价关系", index: "指数", index_name: "指数名",
  edge: "超额(%)", window: "窗口", type: "类型", signal: "结论",
  closer_label: "贴近", closer_date: "参照日", closer_price: "参照价", gap: "差距", gap_pct: "差距%",
  peak_price: "峰价", trough_price: "谷价", peak_date: "峰日", trough_date: "谷日",
  dist_peak: "距峰", dist_trough: "距谷", span: "峰谷差", span_pct: "峰谷差%", closer: "贴近侧",
};

function lcFmtScalar(v) {
  if (v === null || v === undefined) return "—";
  if (typeof v === "boolean") return v ? "是" : "否";
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : v.toFixed(4).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
  return String(v);
}
function lcDepthValue(v) {
  if (v === null || v === undefined) return "—";
  if (Array.isArray(v)) return v.length ? v.map(lcDepthValue).join("；") : "—";
  if (typeof v === "object") return "—";
  return lcFmtScalar(v);
}
function lcRenderFields(result) {
  const rows = [];
  const groups = [];
  for (const [k, v] of Object.entries(result || {})) {
    if (k === "signal") continue;
    const label = LC_LABELS[k] || k;
    if (v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length) {
      const sub = Object.entries(v)
        .filter(([, sv]) => sv !== null && sv !== undefined && typeof sv !== "object")
        .map(([sk, sv]) => ({ label: LC_LABELS[sk] || sk, value: lcFmtScalar(sv) }));
      if (sub.length) groups.push({ label, rows: sub });
    } else {
      rows.push({ label, value: lcDepthValue(v) });
    }
  }
  let html = result?.signal
    ? `<dl class="lc-detail-row lc-detail-row--signal"><dt>结论</dt><dd>${escapeHtml(result.signal)}</dd></dl>`
    : "";
  for (const r of rows) {
    html += `<dl class="lc-detail-row"><dt>${escapeHtml(r.label)}</dt><dd>${escapeHtml(r.value)}</dd></dl>`;
  }
  for (const g of groups) {
    html += `<details class="lc-detail-group" open><summary>${escapeHtml(g.label)}</summary>` +
      g.rows.map((r) => `<dl class="lc-detail-row"><dt>${escapeHtml(r.label)}</dt><dd>${escapeHtml(r.value)}</dd></dl>`).join("") +
      `</details>`;
  }
  return html || `<p class="lc-empty">无结构化字段</p>`;
}

// ---- 卡片渲染 ----
function lcFactHtml(f) {
  if (f.bar) {
    const pct = Math.max(0, Math.min(1, Number(f.pct) || 0));
    const tone = pct >= 0.7 ? "warn" : pct <= 0.3 ? "down" : "flat";
    return `<span class="lc-fact lc-fact--bar"><em>${escapeHtml(f.label)}</em>` +
      `<span class="lc-bar" data-tone="${tone}"><i style="width:${Math.round(pct * 100)}%"></i></span>` +
      `<b data-tone="${tone}">${Math.round(pct * 100)}%</b></span>`;
  }
  return `<span class="lc-fact"><em>${escapeHtml(f.label)}</em>` +
    `<b data-tone="${f.tone || "flat"}">${escapeHtml(f.value)}</b></span>`;
}

function lcMaTableHtml(r) {
  let periods = Object.keys(r.direction || {});
  if (!periods.length) periods = Object.keys(r.slope || {});
  if (!periods.length) periods = ["3", "5", "10", "20", "60"];
  periods = periods.slice().sort((a, b) => Number(a) - Number(b));
  const dir = r.direction || {};
  const days = r.slope_days || {};
  const hold = r.hold || {};
  const diffCum = r.diff_cum || {};

  const headCells = periods.map((p) => `<th>MA${escapeHtml(p)}</th>`).join("");

  // 第一行：斜率向上 / 向下（含箭头与方向色）
  const dirCells = periods.map((p) => {
    const d = dir[p];
    const arrow = lcDirArrow(d);
    const text = d && d !== "数据不足" ? d : "—";
    return `<td data-tone="${lcDirTone(d)}">${arrow}${escapeHtml(text)}</td>`;
  }).join("");

  // 第二行：斜率当前方向已持续交易日数
  const dayCells = periods.map((p) => {
    const n = Number(days[p]);
    const v = Number.isFinite(n) && n > 0 ? `${n}日` : "—";
    return `<td>${escapeHtml(v)}</td>`;
  }).join("");

  // 「站稳」行：最近 p 个交易日（收盘 − 均线）的累计
  const diffCells = periods.map((p) => {
    const v = Number(diffCum[p]);
    if (!Number.isFinite(v)) return `<td>—</td>`;
    return `<td data-tone="${lcSignTone(v)}">${(v > 0 ? "+" : "") + lcFmtNum(v, 2)}</td>`;
  }).join("");

  // 「最新」行：最新交易日收盘是否站在该均线之上
  const standCells = periods.map((p) => {
    const h = hold[p] || "";
    const tone = h === "站稳" ? "up" : h === "跌破" ? "down" : "flat";
    const text = h === "站稳" ? "✓ 站上" : h === "跌破" ? "✗ 跌破" : "—";
    return `<td data-tone="${tone}">${escapeHtml(text)}</td>`;
  }).join("");

  return `<table class="lc-ma-table">` +
    `<thead><tr><th>均线</th>${headCells}</tr></thead>` +
    `<tbody>` +
    `<tr><th>斜率</th>${dirCells}</tr>` +
    `<tr><th>持续</th>${dayCells}</tr>` +
    `<tr><th>站稳</th>${diffCells}</tr>` +
    `<tr><th>最新</th>${standCells}</tr>` +
    `</tbody></table>`;
}

function lcPriceCardHtml(r) {
  const near = r.near || {};
  const rank = r.rank || {};
  const pct = r.percentile || {};
  const windows = ["3", "5", "10", "20", "60", "120", "240", "720"];

  const tags = [];
  if (near.closer_label) {
    const tone = near.closer === "peak" ? "up" : near.closer === "trough" ? "down" : "flat";
    tags.push(`<span class="lc-price-tag" data-tone="${tone}">更接近 ${escapeHtml(near.closer_label)}</span>`);
  }
  if (near.closer_date || near.closer_price != null) {
    const d = String(near.closer_date || "").slice(5);
    const pr = near.closer_price != null ? " @" + lcFmtNum(near.closer_price, 2) : "";
    tags.push(`<span class="lc-price-tag">参照 ${escapeHtml(d)}${escapeHtml(pr)}</span>`);
  }
  if (near.gap_pct != null && Number.isFinite(Number(near.gap_pct))) {
    const g = Number(near.gap_pct) * 100;
    const side = near.closer === "peak" ? "峰" : "谷";
    tags.push(`<span class="lc-price-tag" data-tone="${lcSignTone(g)}">距${side} ${(g > 0 ? "+" : "") + lcFmtNum(g, 2)}%</span>`);
  }

  const winHeads = [];
  const rankCells = [];
  const pctCells = [];
  for (const w of windows) {
    const rk = rank[w];
    if (rk == null) continue;
    const pc = Number(pct[w]);
    winHeads.push(`<th>${w}日</th>`);
    rankCells.push(`<td>${lcFmtNum(rk, 0)}</td>`);
    const pcText = Number.isFinite(pc) ? lcFmtNum(pc * 100, 0) + "%" : "—";
    const pcTone = Number.isFinite(pc) ? (pc >= 0.7 ? "up" : pc <= 0.3 ? "down" : "flat") : "flat";
    pctCells.push(`<td data-tone="${pcTone}">${escapeHtml(pcText)}</td>`);
  }
  const rankHtml = winHeads.length
    ? `<table class="lc-price-rank">` +
        `<thead><tr><th class="lc-price-rank__lbl">窗口</th>${winHeads.join("")}</tr></thead>` +
        `<tbody>` +
          `<tr><th class="lc-price-rank__lbl">排名</th>${rankCells.join("")}</tr>` +
          `<tr><th class="lc-price-rank__lbl">分位</th>${pctCells.join("")}</tr>` +
        `</tbody>` +
      `</table>`
    : "";

  const recentList = Array.isArray(r.recent) ? r.recent : [];
  let recentHtml = "";
  if (recentList.length) {
    const chgOf = (v) => {
      if (v === null || v === undefined || v === "") return { text: "—", tone: "flat" };
      const n = Number(v);
      if (!Number.isFinite(n)) return { text: "—", tone: "flat" };
      return { text: `${n > 0 ? "+" : ""}${lcFmtNum(n * 100, 2)}%`, tone: n > 0 ? "up" : n < 0 ? "down" : "flat" };
    };
    const spanOf = (v) => {
      if (v === null || v === undefined || v === "") return "—";
      const n = Number(v);
      return Number.isFinite(n) ? `${lcFmtNum(n, 0)}日` : "—";
    };
    const rows = recentList.map((pt) => {
      const d = String(pt.date || "").slice(5);
      const typ = pt.type || "";
      const typTone = typ === "峰" ? "up" : typ === "谷" ? "down" : "flat";
      const dist = chgOf(pt.dist);
      const lc = chgOf(pt.left_chg);
      const rc = chgOf(pt.right_chg);
      return `<tr>` +
        `<td class="lc-peaks__type" data-tone="${typTone}">${escapeHtml(typ)}</td>` +
        `<td class="lc-peaks__date">${escapeHtml(d)}</td>` +
        `<td>${lcFmtNum(pt.price, 2)}</td>` +
        `<td>${escapeHtml(spanOf(pt.left_span))}</td>` +
        `<td data-tone="${lc.tone}">${escapeHtml(lc.text)}</td>` +
        `<td>${escapeHtml(spanOf(pt.right_span))}</td>` +
        `<td data-tone="${rc.tone}">${escapeHtml(rc.text)}</td>` +
        `<td data-tone="${dist.tone}">${escapeHtml(dist.text)}</td>` +
        `</tr>`;
    }).join("");
    recentHtml = `<div class="lc-price-recent">` +
      `<table class="lc-price-peaks">` +
        `<thead><tr><th>类型</th><th>日期</th><th>价格</th><th>左跨</th><th>左涨跌</th><th>右跨</th><th>右涨跌</th><th>距现价</th></tr></thead>` +
        `<tbody>${rows}</tbody>` +
      `</table>` +
      `</div>`;
  }

  return rankHtml +
    `<div class="lc-price-summary">${tags.join("")}</div>` +
    recentHtml;
}

// 各指标「含义 / 怎么看」说明（仅这些分类展示）
const LC_METRIC_DESC = {
  "KDJ": {
    meaning: "随机指标，用 K、D、J 衡量收盘价在近期高低区间中的相对位置。",
    view: "K 上穿 D 为金叉(偏多)、下穿为死叉(偏空)；K/D>80 超买、<20 超卖；J>100 过度超买、J<0 过度超卖。",
  },
  "RSI": {
    meaning: "相对强弱，0~100，衡量近 N 日上涨与下跌力量的对比。",
    view: ">70 偏超买、<30 偏超卖；价格新高而 RSI 不创新高为顶背离、反之底背离，提示可能反转。",
  },
  "CCI": {
    meaning: "顺势指标，衡量价格偏离其统计均值的程度，可突破 ±100。",
    view: "上穿 +100 进入强势、下穿 −100 进入弱势；自 −100 回升常为止跌信号、自 +100 回落为走弱信号。",
  },
  "ADL": {
    meaning: "累积/派发线，用量价配合逐日累积资金净流入或净流出。",
    view: "上行=资金净流入(偏多)、下行=派发(偏空)；与价格背离(价涨量能不跟)常提示拐点。",
  },
  "CMF": {
    meaning: "资金流量(Chaikin)，−1~+1，用成交量与价格衡量买卖资金强弱。",
    view: ">0 资金净流入、<0 净流出；上穿 0 轴转流入、下穿转流出；>0.1 明显流入、<−0.1 明显流出。",
  },
  "BOLL": {
    meaning: "布林带，中轨为均线，上下轨为中轨 ± 若干倍标准差，刻画波动区间。",
    view: "贴下轨偏超卖/弱势、贴上轨偏超买/强势；带宽收窄预示变盘、扩张表示波动加大；%b 越接近 1 越靠上轨。",
  },
  "NATR": {
    meaning: "归一化波幅(ATR ÷ 收盘价)，衡量相对波动率大小。",
    view: "数值越大波动越剧烈、越小越平稳；看分位知当前波动在历史区间的高低；波动比(短/长)>1 表示波动在放大。",
  },
};

function lcCardHtml(cat, name, wrapped, open) {
  const view = LC_METRIC_VIEW[name] || {};
  const dataAttrs = `data-cat="${escapeHtml(cat)}" data-name="${escapeHtml(name)}"`;
  if (!wrapped || !wrapped.ok) {
    return `<article class="lc-card is-error" ${dataAttrs}>` +
      `<header class="lc-card__head"><span class="lc-card__name">${escapeHtml(name)}</span>` +
      `<span class="lc-card__badge" data-tone="flat">失败</span></header>` +
      `<p class="lc-card__signal">${escapeHtml(wrapped?.error || "计算失败")}</p></article>`;
  }
  const r = wrapped.result || {};
  const badge = (view.badge ? view.badge(r) : { text: "", tone: "flat" }) || {};
  const STATIC_CATS = ["趋势类", "动量类", "量能类", "波动类", "对比类"];
  const isStatic = name === "均线" || name === "价格前低" || STATIC_CATS.includes(cat);
  const facts = (view.facts ? view.facts(r) : []) || [];
  const factsHtml = facts.map(lcFactHtml).join("");
  let bodyHtml;
  if (name === "均线") bodyHtml = lcMaTableHtml(r);
  else if (name === "价格前低") bodyHtml = lcPriceCardHtml(r);
  else bodyHtml = factsHtml
    ? `<div class="lc-card__facts">${factsHtml}</div>`
    : `<p class="lc-card__signal">${escapeHtml(r.signal || "—")}</p>`;
  const desc = LC_METRIC_DESC[name];
  const descHtml = desc
    ? `<div class="lc-card__desc">` +
        `<p><b>含义</b>${escapeHtml(desc.meaning)}</p>` +
        `<p><b>怎么看</b>${escapeHtml(desc.view)}</p>` +
      `</div>`
    : "";
  return `<article class="lc-card${open && !isStatic ? " is-open" : ""}${isStatic ? " lc-card--static" : ""}" data-tone="${badge.tone || "flat"}" ${dataAttrs}>` +
    `<header class="lc-card__head">` +
      `<span class="lc-card__name">${escapeHtml(name)}</span>` +
      (badge.text ? `<span class="lc-card__badge" data-tone="${badge.tone || "flat"}">${escapeHtml(badge.text)}</span>` : "") +
      (isStatic ? "" : `<span class="lc-card__caret" aria-hidden="true">▾</span>`) +
    `</header>` +
    bodyHtml +
    descHtml +
    (isStatic ? "" : `<div class="lc-card__more">${lcRenderFields(r)}</div>`) +
    `</article>`;
}

function renderLcConclusion() {
  const list = lcEls.conclusionList;
  if (!list) return;
  const pack = lcConclusionState.pack;

  if (lcConclusionState.error) {
    if (lcEls.conclusionError) {
      lcEls.conclusionError.textContent = lcConclusionState.error;
      lcEls.conclusionError.classList.remove("hidden");
    }
  } else if (lcEls.conclusionError) {
    lcEls.conclusionError.textContent = "";
    lcEls.conclusionError.classList.add("hidden");
  }

  const meta = pack?.meta || {};
  if (lcEls.conclusionMeta) {
    if (lcConclusionState.loading && !pack) {
      lcEls.conclusionMeta.textContent = "加载中…";
    } else if (pack) {
      lcEls.conclusionMeta.textContent = `${meta.beg || "—"} ~ ${meta.end || "—"} · ${meta.trading_days ?? "—"} 交易日`;
    } else {
      lcEls.conclusionMeta.textContent = "区间 · 交易日";
    }
  }

  if (!pack) {
    if (lcConclusionState.loading) list.innerHTML = `<p class="lc-empty">加载技术指标…</p>`;
    else if (lcConclusionState.error) list.innerHTML = "";
    else list.innerHTML = `<p class="lc-empty">暂无技术指标</p>`;
    return;
  }

  const cats = pack.categories || {};
  const order = LC_CONCLUSION_GROUPS.concat(
    Object.keys(cats).filter((cat) => !LC_CONCLUSION_GROUPS.includes(cat))
  );
  const html = order.map((cat) => {
    const metrics = cats[cat] || {};
    const names = Object.keys(metrics);
    if (!names.length) return "";
    const cards = names.map((name) =>
      lcCardHtml(cat, name, metrics[name], lcConclusionState.open.has(`${cat}|${name}`))
    ).join("");
    return `<section class="lc-cat">` +
      `<header class="lc-cat__head"><span class="lc-cat__dot"></span>` +
      `<h4 class="lc-cat__name">${escapeHtml(cat)}</h4>` +
      `<span class="lc-cat__count">${names.length}</span></header>` +
      `<div class="lc-cards">${cards}</div></section>`;
  }).join("");
  list.innerHTML = html || `<p class="lc-empty">暂无技术指标</p>`;
}

async function loadLcConclusion({ force = false } = {}) {
  if (!lcChartState.visible || !code) return;
  if (!document.getElementById("lcConclusionBox")) return;
  if (lcConclusionState.collapsed && !force) return;
  const range = lcVisibleWindowRange();
  if (!range) return;
  const index = lcConclusionIndex();
  const key = `${code}|${range.beg}|${range.end}|${index}`;
  if (!force && key === lcConclusionState.key && lcConclusionState.pack) return;

  const gen = ++lcConclusionState.gen;
  lcConclusionState.loading = true;
  lcConclusionState.error = "";
  renderLcConclusion();

  const qs = new URLSearchParams({ code, beg: range.beg, end: range.end, adjust: "qfq", index });
  try {
    const resp = await fetch(`/api/stocks/line-conclusion?${qs}`, { signal: lcConclusionState.abort?.signal });
    const json = await resp.json();
    if (gen !== lcConclusionState.gen) return;
    if (!json.ok) throw new Error(json.error || "结论加载失败");
    lcConclusionState.pack = json.data || null;
    lcConclusionState.key = key;
  } catch (err) {
    if (gen !== lcConclusionState.gen) return;
    lcConclusionState.error = String(err?.message || err);
  } finally {
    if (gen === lcConclusionState.gen) {
      lcConclusionState.loading = false;
      renderLcConclusion();
    }
  }
}

function scheduleLcConclusion(delay = 360) {
  if (!lcChartState.visible || lcConclusionState.collapsed) return;
  if (!document.getElementById("lcConclusionBox")) return;
  window.clearTimeout(lcConclusionTimer);
  lcConclusionTimer = window.setTimeout(() => void loadLcConclusion(), delay);
}

function bindLcConclusion() {
  if (!lcEls.conclusionBox || lcConclusionState.bound) return;
  lcConclusionState.bound = true;

  lcEls.conclusionList?.addEventListener("click", (ev) => {
    const card = ev.target.closest?.(".lc-card");
    if (!card || card.classList.contains("is-error") || card.classList.contains("lc-card--static")) return;
    const key = `${card.getAttribute("data-cat") || ""}|${card.getAttribute("data-name") || ""}`;
    if (lcConclusionState.open.has(key)) lcConclusionState.open.delete(key);
    else lcConclusionState.open.add(key);
    card.classList.toggle("is-open", lcConclusionState.open.has(key));
  });

  lcEls.conclusionRefresh?.addEventListener("click", () => {
    void loadLcConclusion({ force: true });
  });

  lcEls.conclusionToggle?.addEventListener("click", () => {
    const board = lcConclusionBoard();
    lcConclusionState.collapsed = !lcConclusionState.collapsed;
    board?.classList.toggle("is-conclusion-collapsed", lcConclusionState.collapsed);
    if (lcEls.conclusionToggle) {
      lcEls.conclusionToggle.textContent = lcConclusionState.collapsed ? "⇥" : "⇔";
      lcEls.conclusionToggle.title = lcConclusionState.collapsed ? "展开结论面板" : "折叠结论面板";
    }
    if (!lcConclusionState.collapsed) void loadLcConclusion();
  });
}

function abortLcConclusion() {
  window.clearTimeout(lcConclusionTimer);
  try { lcConclusionState.abort?.abort(); } catch { /* ignore */ }
  lcConclusionState.abort = new AbortController();
  lcConclusionState.gen += 1;
  lcConclusionState.loading = false;
}

function lcVisibleWindowRange() {
  const all = lcChartState.allItems || [];
  if (!all.length) return null;
  const win = lcChartViewWindow();
  if (!win.items.length) return null;
  const beg = String(win.items[0]?.time || "").slice(0, 10);
  const end = String(win.items[win.items.length - 1]?.time || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(beg) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) return null;
  return { beg, end };
}

window.CompanyLcKline = {
  show(identity = {}) {
    lcChartState.visible = true;
    const sameCode = String(lcChartState.code || "") === String(code || "");
    const loaded = sameCode && (lcChartState.allItems || []).length > 0;
    syncLcComboLegend();
    bindLcIntradayInteractions();
    if (loaded) {
      // 再次进入：尺寸未变则完全跳过重绘（canvas bitmap 仍在）；变了再拆帧补画
      return Promise.resolve().then(() => {
        requestAnimationFrame(() => {
          if (!lcChartState.visible) return;
          ensureLcIntradayDefault();
          const wrap = lcEls.chartWrap;
          const w = Math.round(wrap?.clientWidth || 0);
          const h = Math.round(wrap?.clientHeight || 0);
          if (
            w &&
            h &&
            dealPaintSizeClose(lcSurfacePaint.w, w) &&
            dealPaintSizeClose(lcSurfacePaint.h, h)
          ) {
            syncLcChartScrollBar();
            renderLcIntradayChart();
            return;
          }
          // 刚从停泊态出来尺寸可能仍是 0，再等一帧
          if (!w || !h) {
            requestAnimationFrame(() => {
              if (!lcChartState.visible) return;
              const w2 = Math.round(lcEls.chartWrap?.clientWidth || 0);
              const h2 = Math.round(lcEls.chartWrap?.clientHeight || 0);
              if (
                w2 &&
                h2 &&
                dealPaintSizeClose(lcSurfacePaint.w, w2) &&
                dealPaintSizeClose(lcSurfacePaint.h, h2)
              ) {
                syncLcChartScrollBar();
                renderLcIntradayChart();
                return;
              }
              syncLcChartScrollBar();
              renderLcChart();
              renderLcIntradayChart();
              requestAnimationFrame(() => {
                if (!lcChartState.visible) return;
                renderLcEvaluate();
                renderLcPvAxes();
              });
            });
            return;
          }
          syncLcChartScrollBar();
          renderLcChart();
          renderLcIntradayChart();
          requestAnimationFrame(() => {
            if (!lcChartState.visible) return;
            renderLcEvaluate();
            renderLcPvAxes();
          });
        });
      });
    }
    clearLcSections();
    clearLcRangePick({ silent: true });
    return loadLcChart().then(() => {
      requestAnimationFrame(() => {
        renderLcChart();
        // loadLcChart 已按当前底部指标 await 过 refreshLcComparePane / refreshLcMacd / refreshLcAdx / refreshLcKdj / refreshLcRsi / refreshLcCci / refreshLcNatr / refreshLcAdl / refreshLcCmf，
        // 这里不再重复触发，避免同一次进入 K线分析时重复渲染多次
        void refreshLcPvAxes();
        void refreshLcEvaluate();
        bindLcConclusion();
        void loadLcConclusion();
        scheduleExtremaForVisible();
        scheduleLcSections();
        renderLcIntradayChart();
      });
    });
  },
  hide() {
    lcChartState.visible = false;
    window.clearTimeout(lcUndulateTimer);
    window.clearTimeout(lcEvaluateTimer);
    abortLcConclusion();
    abortLcMacd();
    lcMacdState.gen += 1;
    lcMacdState.loading = false;
    abortLcBoll();
    lcBollState.gen += 1;
    lcBollState.loading = false;
    abortLcAdx();
    lcAdxState.gen += 1;
    lcAdxState.loading = false;
    abortLcKdj();
    lcKdjState.gen += 1;
    lcKdjState.loading = false;
    abortLcRsi();
    lcRsiState.gen += 1;
    lcRsiState.loading = false;
    abortLcCci();
    lcCciState.gen += 1;
    lcCciState.loading = false;
    abortLcNatr();
    lcNatrState.gen += 1;
    lcNatrState.loading = false;
    abortLcAdl();
    lcAdlState.gen += 1;
    lcAdlState.loading = false;
    abortLcCmf();
    lcCmfState.gen += 1;
    lcCmfState.loading = false;
    // 保留 section / range 缓存，来回切换成交分析时不必重建
  },
  sync() {
    if (!lcChartState.visible) return Promise.resolve();
    clearLcSections();
    clearLcRangePick({ silent: true });
    lcIntradayState.code = "";
    return loadLcChart({ force: true }).then((res) => {
      void loadLcConclusion({ force: true });
      return res;
    });
  },
  render: refreshLcChartIfVisible,
  renderUndulate: renderLcUndulate,
  renderExtremum: renderLcPvAxes,
  refreshExtremum: refreshLcEvaluate,
  refreshEvaluate: refreshLcEvaluate,
  refreshPvAxes: refreshLcPvAxes,
  refreshConclusion: loadLcConclusion,
  renderConclusion: renderLcConclusion,
  visibleWindowRange: lcVisibleWindowRange,
  clearRangePick: clearLcRangePick,
};

function setupChart() {
  if (!els.chartModeSelect || !els.priceChart) return;

  els.chartModeSelect.addEventListener("change", () => {
    const mode = els.chartModeSelect.value;
    if (!mode || mode === chartState.mode) return;
    loadChart(mode);
  });

  els.chartAdjustSelect?.addEventListener("change", () => {
    if (!isAdjustableKline(chartState.mode)) return;
    const adjust = els.chartAdjustSelect.value;
    if (!adjust || adjust === chartState.adjust) return;
    if (!["none", "qfq", "hfq"].includes(adjust)) return;
    chartState.adjust = adjust;
    syncChartAdjustUi();
    loadChart(chartState.mode);
  });

  syncChartModeSelect();
  syncChartAdjustUi();

  bindChartPaneInteractions({
    canvas: els.priceChart,
    wrap: els.chartWrap,
    scrollBar: els.chartScrollBar,
    hideHover: hideHoverCard,
    updateHover: updateHoverLabel,
    render: renderChart,
    pointerIndexAt: pointerIndex,
    panByPixels: panChartByPixels,
    viewWindow: chartViewWindow,
    setViewStart: setChartViewStart,
    zoomViewport: zoomChartViewport,
    syncScrollBar: syncChartScrollBar,
    onTap: handleKlineDayTap,
  });
}

function setupTicksChart() {
  if (!els.ticksChart) return;

  bindTapeChartLink();
  bindDealTicksSurface();
  bindChartPaneInteractions({
    canvas: els.ticksChart,
    wrap: els.ticksChartWrap,
    scrollBar: els.ticksChartScrollBar,
    hideHover: () => {
      if (isDealTicksDaySurface()) hideDealDayHover();
      else hideTicksHoverCard();
    },
    updateHover: (idx, evt) => {
      if (isDealTicksDaySurface()) updateDealDayHover(idx, evt);
      else updateTicksHoverLabel(idx, evt);
    },
    render: renderTicksChart,
    pointerIndexAt: (evt) =>
      isDealTicksDaySurface() ? pointerDealDayIndex(evt) : ticksPointerIndex(evt),
    panByPixels: (dx, w) =>
      isDealTicksDaySurface() ? panDealDayByPixels(dx, w) : panTicksChartByPixels(dx, w),
    viewWindow: () =>
      isDealTicksDaySurface() ? dealDayViewWindow() : ticksSessionViewWindow(),
    setViewStart: (v, opts) =>
      isDealTicksDaySurface() ? setDealDayViewStart(v, opts) : setTicksChartViewStart(v, opts),
    zoomViewport: (a, f, opts) =>
      isDealTicksDaySurface() ? zoomDealDayViewport(a, f, opts) : zoomTicksChartViewport(a, f, opts),
    syncScrollBar: () => {
      if (isDealTicksDaySurface()) syncDealDayScrollBar();
      else syncTicksChartScrollBar();
    },
    layoutPctAxis: () =>
      isDealTicksDaySurface()
        ? false
        : Number.isFinite(ticksState.preClose) && ticksState.preClose,
    layoutCompact: true,
    layoutTicksCombo: () => !isDealTicksDaySurface(),
    enablePanZoom: true,
    onTap: (idx) => {
      if (isDealTicksDaySurface()) handleDealDayRangeTap(idx);
    },
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    if (cnMarketPhase() === "live") {
      // 从后台回来：全量补当日逐笔 + 强制刷日K，避免午休挂起后只靠增量对不齐
      if (els.ticksChart && !isTicksHistoryView()) {
        void loadTicksChart({ silent: true, refresh: true });
      }
      void pollProfileLive();
      void pollKlineLive({ force: true });
    }
  });
  window.setInterval(onTicksMarketClock, 1000);
  onTicksMarketClock();
}

/* ---------- 市盈率曲线 ---------- */

const PE_SERIES = {
  dyn: { key: "pe_dyn", label: "市盈率动", color: "#f4a261" },
  ttm: { key: "pe_ttm", label: "市盈率TTM", color: "#2ad4b8" },
  static: { key: "pe_static", label: "市盈率静", color: "#7aa2f7" },
  pb: { key: "pb", label: "市净率", color: "#e07a5f" },
};

/** 未跟行情联动时（如分时 K 线）的默认窗口，接近日 K 默认 90 根。 */
const METRIC_FALLBACK_VIEW_SIZE = 90;

const peState = {
  series: "ttm",
  loading: false,
  items: [],
  allItems: [],
  viewStart: 0,
  viewSize: METRIC_FALLBACK_VIEW_SIZE,
  source: "",
  visibleSeries: new Set(["dyn", "ttm", "static", "pb"]),
};

function peSeriesConf() {
  return PE_SERIES[peState.series] || PE_SERIES.ttm;
}

function visiblePeSeries() {
  return Object.keys(PE_SERIES)
    .filter((id) => peState.visibleSeries.has(id))
    .map((id) => ({ id, ...PE_SERIES[id] }));
}

function peSeriesValue(d, series) {
  const n = Number(d?.[series?.key]);
  return Number.isFinite(n) ? n : null;
}

function peValue(d) {
  const n = Number(d?.[peSeriesConf().key]);
  return Number.isFinite(n) ? n : null;
}

function hasPeSeriesData(items) {
  const series = visiblePeSeries();
  if (!series.length) return false;
  return (items || []).some((d) => series.some((s) => peSeriesValue(d, s) != null));
}

function quantile(values, q) {
  if (!values.length) return null;
  const s = values.slice().sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const i = Math.floor(pos);
  const f = pos - i;
  const a = s[i];
  const b = s[Math.min(i + 1, s.length - 1)];
  return a + (b - a) * f;
}

function percentileRank(values, x) {
  if (!values.length || !Number.isFinite(x)) return null;
  let n = 0;
  for (const v of values) {
    if (v <= x) n += 1;
  }
  return (n / values.length) * 100;
}

function peEmptyHint() {
  if (peState.series === "pb") return "暂无市净率数据";
  if (peState.series === "dyn") return "暂无动态市盈率（可能长期亏损）";
  if ((peState.allItems || []).length) return "该口径暂无有效市盈率（可能长期亏损）";
  return "暂无估值数据";
}

function setPeStatus(message, { empty = false } = {}) {
  if (els.peChartMeta) els.peChartMeta.textContent = message || "";
  if (els.peChartEmpty) {
    els.peChartEmpty.textContent = empty ? message || peEmptyHint() : "暂无估值数据";
    els.peChartEmpty.classList.toggle("hidden", !empty);
  }
}

function peViewWindow() {
  const all = peState.allItems || [];
  const total = all.length;
  let size = Number(peState.viewSize) || 0;
  if (size <= 0 || size >= total) size = total;
  const maxStart = Math.max(0, total - size);
  const start = Math.min(Math.max(0, Number(peState.viewStart) || 0), maxStart);
  return { total, size, start, maxStart, items: total ? all.slice(start, start + size) : [] };
}

function peMinViewSize(total) {
  if (total <= 1) return Math.max(1, total);
  return Math.min(total, 40);
}

function syncPeScrollBar() {
  const bar = els.peChartScrollBar;
  const wrap = els.peChartAxisScroll;
  if (!bar || !wrap) return;
  const { maxStart, start, total, size } = peViewWindow();
  const disabled = maxStart <= 0;
  wrap.classList.toggle("is-disabled", disabled);
  bar.disabled = disabled;
  bar.min = "0";
  bar.max = String(maxStart);
  bar.value = String(start);
  const ratio = total > 0 ? Math.min(1, size / total) : 1;
  bar.style.setProperty("--thumb-w", `${Math.max(28, Math.round(ratio * 220))}px`);
}

function resetPeViewport(allItems, { preferLinked = true } = {}) {
  peState.allItems = Array.isArray(allItems) ? allItems : [];
  const total = peState.allItems.length;
  const linked = preferLinked && klineJoinsLinkedAxis() ? visibleAxisRange(chartState.items) : null;
  const vp = linked ? viewportFromAxisRange(peState.allItems, linked) : null;
  if (vp) {
    peState.viewStart = vp.viewStart;
    peState.viewSize = vp.viewSize;
  } else {
    let viewSize = METRIC_FALLBACK_VIEW_SIZE;
    if (viewSize <= 0 || viewSize >= total) viewSize = total;
    peState.viewSize = viewSize;
    peState.viewStart = Math.max(0, total - viewSize);
  }
  peState.items = peViewWindow().items;
  syncPeScrollBar();
}

function setPeViewStart(nextStart, { render = true, hoverIndex = null } = {}) {
  const { maxStart } = peViewWindow();
  const start = Math.min(Math.max(0, Math.round(nextStart)), maxStart);
  if (start === peState.viewStart && peState.items.length) {
    syncPeScrollBar();
    if (render) renderPeChart(hoverIndex);
    return start;
  }
  peState.viewStart = start;
  peState.items = peViewWindow().items;
  syncPeScrollBar();
  if (render) {
    refreshPeWindowStatus();
    renderPeChart(hoverIndex);
  }
  propagateLinkedAxis("pe");
  return start;
}

function zoomPeViewport(anchorRatio, factor, { render = true } = {}) {
  const total = (peState.allItems || []).length;
  if (total <= 1) return;
  const win = peViewWindow();
  const minSize = peMinViewSize(total);
  const nextSize = Math.min(total, Math.max(minSize, Math.round(win.size * factor)));
  const anchorIndex = win.start + Math.round(win.size * Math.min(1, Math.max(0, anchorRatio)));
  const nextStart = Math.round(anchorIndex - nextSize * Math.min(1, Math.max(0, anchorRatio)));
  peState.viewSize = nextSize;
  peState.viewStart = nextStart;
  peState.items = peViewWindow().items;
  syncPeScrollBar();
  if (render) {
    refreshPeWindowStatus();
    renderPeChart();
  }
  propagateLinkedAxis("pe");
}

function refreshPeWindowStatus() {
  const { total, size, items } = peViewWindow();
  if (!total) return;
  const series = peSeriesConf();
  const values = items.map(peValue).filter((v) => v != null);
  const last = values.length ? values[values.length - 1] : null;
  const mid = quantile(values, 0.5);
  const lo = values.length ? Math.min(...values) : null;
  const hi = values.length ? Math.max(...values) : null;
  const rank = percentileRank(values, last);
  const src = peState.source ? ` · ${peState.source}` : "";
  const tip =
    size < total
      ? ` · 显示 ${size}/${total}，滚轮缩放 · 拖动/滑动平移`
      : ` · ${total} 日，滚轮可放大`;
  const stats = [
    last != null ? `当前 ${fmtNum(last)}` : "",
    rank != null ? `${Math.round(rank)}%分位` : "",
    mid != null ? `中位 ${fmtNum(mid)}` : "",
    lo != null && hi != null ? `区间 ${fmtNum(lo)}–${fmtNum(hi)}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  setPeStatus(`${series.label}${stats ? ` · ${stats}` : ""}${tip}${src}`);
}

function peChartLayout(w, h) {
  const pad = { top: 8, right: 8, bottom: 22, left: 8 };
  const innerW = Math.max(10, w - pad.left - pad.right);
  const innerH = Math.max(10, h - pad.top - pad.bottom);
  return {
    pad,
    price: { x: pad.left, y: pad.top, w: innerW, h: innerH },
    volume: { x: pad.left, y: pad.top + innerH, w: innerW, h: 0 },
  };
}

function hidePeHoverCard() {
  if (!els.peChartHoverCard) return;
  els.peChartHoverCard.classList.add("hidden");
  els.peChartHoverCard.setAttribute("aria-hidden", "true");
  els.peChartHoverCard.innerHTML = "";
}

function showPeHoverCard() {
  if (!els.peChartHoverCard) return;
  els.peChartHoverCard.classList.remove("hidden");
  els.peChartHoverCard.setAttribute("aria-hidden", "false");
}

function updatePeHoverLabel(index) {
  if (!els.peChartHoverCard) return;
  const items = peState.items || [];
  if (index == null || index < 0 || index >= items.length) {
    hidePeHoverCard();
    return;
  }
  const d = items[index];
  const series = peSeriesConf();
  const pe = peValue(d);
  const values = items.map(peValue).filter((v) => v != null);
  const rank = percentileRank(values, pe);
  const row = (label, valueHtml, valueCls = "") =>
    `<span class="chart-hover-item"><span class="k">${escapeHtml(label)}</span><span class="v ${valueCls}">${valueHtml}</span></span>`;
  const extra =
    peState.series === "dyn" || peState.series === "pb"
      ? Number.isFinite(Number(d.pe_ttm))
        ? row("市盈率(TTM)", escapeHtml(fmtNum(d.pe_ttm)))
        : ""
      : Number.isFinite(Number(d.pe_dyn))
        ? row("市盈率(动)", escapeHtml(fmtNum(d.pe_dyn)))
        : Number.isFinite(Number(d.pb))
          ? row("市净率", escapeHtml(fmtNum(d.pb)))
          : "";
  const rows = [
    row(series.label, escapeHtml(fmtNum(pe))),
    Number.isFinite(Number(d.close)) ? row("收盘", escapeHtml(fmtNum(d.close))) : "",
    rank != null ? row("窗口分位", escapeHtml(`${Math.round(rank)}%`)) : "",
    extra,
  ].filter(Boolean);
  els.peChartHoverCard.innerHTML = `<div class="chart-hover-card-rows chart-hover-card-rows--inline"><span class="chart-hover-card-time">${escapeHtml(d.time || "")}</span>${rows.join("")}</div>`;
  showPeHoverCard();
}

function pePointerIndex(evt) {
  const canvas = els.peChart;
  const wrap = els.peChartWrap;
  const items = peState.items || [];
  if (!canvas || !wrap || !items.length) return null;
  const rect = canvas.getBoundingClientRect();
  const x = evt.clientX - rect.left;
  const layout = peChartLayout(rect.width, rect.height);
  if (x < layout.price.x || x > layout.price.x + layout.price.w) return null;
  const t = (x - layout.price.x) / layout.price.w;
  return Math.min(items.length - 1, Math.max(0, Math.floor(t * items.length)));
}

function panPeByPixels(dx, canvasWidth) {
  const { size, maxStart } = peViewWindow();
  if (maxStart <= 0 || size <= 0) return false;
  const layout = peChartLayout(canvasWidth, 300);
  const barW = layout.price.w / size;
  if (barW <= 0) return false;
  const deltaBars = Math.round(-dx / barW);
  if (!deltaBars) return false;
  setPeViewStart(peState.viewStart + deltaBars, { render: true });
  return true;
}

function drawPeRefLine(ctx, price, y, text, color, align = "right") {
  if (!Number.isFinite(y)) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(price.x, y);
  ctx.lineTo(price.x + price.w, y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = color;
  ctx.font = '10px "JetBrains Mono", Consolas, monospace';
  ctx.textBaseline = "middle";
  if (align === "right") {
    ctx.textAlign = "right";
    ctx.fillText(text, price.x + price.w - 6, y);
  } else {
    ctx.textAlign = "left";
    ctx.fillText(text, price.x + 6, y + 8);
  }
  ctx.restore();
}

function drawMetricChart(ctx, layout, items, getValue, colors, hoverIndex, { formatLabel = fmtNum, yFormat = null, mode = "day", skipTimeLabels = false, skipHoverHair = false, paneLabel = "", compactRefs = false } = {}) {
  const n = items.length;
  if (!n) return;
  const values = items.map(getValue).filter((v) => v != null);
  if (!values.length) return;

  const { price } = layout;
  const q25 = quantile(values, 0.25);
  const q50 = quantile(values, 0.5);
  const q75 = quantile(values, 0.75);
  let minP = Math.min(...values);
  let maxP = Math.max(...values);
  if (q25 != null) minP = Math.min(minP, q25);
  if (q75 != null) maxP = Math.max(maxP, q75);
  const priceScale = buildPriceScale(minP, maxP, {
    tickCount: priceScaleTickCount(price.h),
    padRatio: 0.04,
  });
  const yAt = (p) =>
    price.y + ((priceScale.max - p) / (priceScale.max - priceScale.min || 1)) * price.h;
  const xAt = (i) => price.x + ((i + 0.5) / n) * price.w;

  const yTicks = (priceScale.ticks || []).map(yAt);
  const xTicks = [0, 0.5, 1].map((t) => price.x + price.w * t);
  drawGrid(ctx, price, yTicks, xTicks, colors);

  ctx.save();
  ctx.beginPath();
  ctx.rect(price.x, price.y, price.w, price.h);
  ctx.clip();

  if (q25 != null && q75 != null) {
    const yA = yAt(q25);
    const yB = yAt(q75);
    ctx.fillStyle = "rgba(42, 212, 184, 0.08)";
    ctx.fillRect(price.x, Math.min(yA, yB), price.w, Math.abs(yB - yA));
  }

  ctx.beginPath();
  let started = false;
  for (let i = 0; i < n; i += 1) {
    const v = getValue(items[i]);
    if (v == null) {
      started = false;
      continue;
    }
    const x = xAt(i);
    const y = yAt(v);
    if (!started) {
      ctx.moveTo(x, y);
      started = true;
    } else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = colors.accent;
  ctx.lineWidth = 1.7;
  ctx.stroke();
  ctx.restore();

  if (q50 != null) {
    drawPeRefLine(ctx, price, yAt(q50), `中 ${formatLabel(q50)}`, "rgba(132, 148, 168, 0.85)");
  }
  if (!compactRefs) {
    if (q25 != null) {
      drawPeRefLine(ctx, price, yAt(q25), `25% ${formatLabel(q25)}`, "rgba(61, 214, 140, 0.7)");
    }
    if (q75 != null) {
      drawPeRefLine(ctx, price, yAt(q75), `75% ${formatLabel(q75)}`, "rgba(255, 93, 108, 0.7)");
    }
  }

  const lastIdx = [...items].map(getValue).reduce((acc, v, i) => (v != null ? i : acc), -1);
  if (lastIdx >= 0) {
    const last = getValue(items[lastIdx]);
    ctx.fillStyle = colors.accent;
    ctx.beginPath();
    ctx.arc(xAt(lastIdx), yAt(last), 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  if (hoverIndex != null && hoverIndex >= 0 && hoverIndex < n) {
    const x = xAt(hoverIndex);
    const v = getValue(items[hoverIndex]);
    ctx.save();
    ctx.strokeStyle = colors.cross;
    ctx.setLineDash([3, 3]);
    if (!skipHoverHair) {
      ctx.beginPath();
      ctx.moveTo(x, price.y);
      ctx.lineTo(x, price.y + price.h);
      ctx.stroke();
    }
    if (v != null) {
      const y = yAt(v);
      ctx.beginPath();
      ctx.moveTo(price.x, y);
      ctx.lineTo(price.x + price.w, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = colors.accent;
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  if (paneLabel) drawPaneLabel(ctx, price, paneLabel, colors);
  drawAxesLabels(ctx, layout, priceScale, items, mode, colors, { yFormat, skipTimeLabels });
}

function drawPeOverlayChart(ctx, layout, items, seriesList, colors, hoverIndex, opts = {}) {
  const n = items.length;
  if (!n || !seriesList.length) return false;
  const values = [];
  for (const d of items) {
    for (const series of seriesList) {
      const v = peSeriesValue(d, series);
      if (v != null) values.push(v);
    }
  }
  if (!values.length) return false;

  const { price } = layout;
  let minP = Math.min(...values);
  let maxP = Math.max(...values);
  const priceScale = buildPriceScale(minP, maxP, {
    tickCount: priceScaleTickCount(price.h),
    padRatio: 0.04,
  });
  const yAt = (p) =>
    price.y + ((priceScale.max - p) / (priceScale.max - priceScale.min || 1)) * price.h;
  const xAt = (i) => price.x + ((i + 0.5) / n) * price.w;

  const yTicks = (priceScale.ticks || []).map(yAt);
  const xTicks = [0, 0.5, 1].map((t) => price.x + price.w * t);
  drawGrid(ctx, price, yTicks, xTicks, colors);

  ctx.save();
  ctx.beginPath();
  ctx.rect(price.x, price.y, price.w, price.h);
  ctx.clip();
  for (const series of seriesList) {
    ctx.beginPath();
    let started = false;
    let lastIdx = -1;
    for (let i = 0; i < n; i += 1) {
      const v = peSeriesValue(items[i], series);
      if (v == null) {
        started = false;
        continue;
      }
      const x = xAt(i);
      const y = yAt(v);
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else ctx.lineTo(x, y);
      lastIdx = i;
    }
    ctx.strokeStyle = series.color;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    if (lastIdx >= 0) {
      ctx.fillStyle = series.color;
      ctx.beginPath();
      ctx.arc(xAt(lastIdx), yAt(peSeriesValue(items[lastIdx], series)), 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  if (hoverIndex != null && hoverIndex >= 0 && hoverIndex < n) {
    const x = xAt(hoverIndex);
    ctx.save();
    ctx.strokeStyle = colors.cross;
    ctx.setLineDash([3, 3]);
    if (!opts.skipHoverHair) {
      ctx.beginPath();
      ctx.moveTo(x, price.y);
      ctx.lineTo(x, price.y + price.h);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    for (const series of seriesList) {
      const v = peSeriesValue(items[hoverIndex], series);
      if (v == null) continue;
      ctx.fillStyle = series.color;
      ctx.beginPath();
      ctx.arc(x, yAt(v), 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawAxesLabels(ctx, layout, priceScale, items, opts.mode || "day", colors, {
    yFormat: opts.yFormat,
    skipTimeLabels: opts.skipTimeLabels,
  });
  return true;
}

function drawPeChart(ctx, layout, items, colors, hoverIndex) {
  drawMetricChart(ctx, layout, items, peValue, colors, hoverIndex, { formatLabel: fmtNum, mode: "day" });
}

function renderPeChart(hoverIndex = null) {
  if (els.priceChart) renderChart(hoverIndex);
}

function syncPeSeriesSelect(series = peState.series) {
  if (!els.peSeriesSelect) return;
  if (els.peSeriesSelect.value !== series) els.peSeriesSelect.value = series;
}

function setupPeChart() {
  if (!els.peSeriesSelect) return;
  els.peSeriesSelect.addEventListener("change", () => {
    applyPeSeries(els.peSeriesSelect.value);
  });
  syncPeSeriesSelect();
}

function applyPeSeries(series) {
  if (!PE_SERIES[series] || series === peState.series) return;
  peState.series = series;
  syncPeSeriesSelect(series);
  hidePeHoverCard();
  const hasValue = (peState.items || []).some((d) => peValue(d) != null);
  if (!hasValue) {
    setPeStatus(peEmptyHint(), { empty: true });
    renderPeChart();
    refreshKlineQuoteCard();
    return;
  }
  setPeStatus("");
  refreshPeWindowStatus();
  renderPeChart();
  refreshKlineQuoteCard();
}

async function loadPeChart() {
  if (!code) return;
  peState.loading = true;
  setPeStatus("正在加载估值…");
  hidePeHoverCard();
  try {
    const qs = new URLSearchParams({ code, limit: "2500" });
    const json = await api(`/api/stocks/pe?${qs.toString()}`);
    const data = json.data || {};
    peState.source = data.source || "";
    resetPeViewport(data.items || []);
    const hasValue = hasPeSeriesData(peState.items);
    if (!peState.allItems.length || !hasValue) {
      setPeStatus(peEmptyHint(), { empty: true });
      renderPeChart();
      refreshKlineQuoteCard();
      refreshLcChartIfVisible();
      return;
    }
    setPeStatus("");
    refreshPeWindowStatus();
    renderPeChart();
    refreshKlineQuoteCard();
    refreshLcChartIfVisible();
  } catch (err) {
    resetPeViewport([]);
    setPeStatus(err.message || "估值加载失败", { empty: true });
    renderPeChart();
  } finally {
    peState.loading = false;
    renderFundamentals();
  }
}

function fundflowViewWindow() {
  const all = fundflowState.allItems || [];
  const total = all.length;
  let size = Number(fundflowState.viewSize) || 0;
  if (size <= 0 || size >= total) size = total;
  const maxStart = Math.max(0, total - size);
  const start = Math.min(Math.max(0, Number(fundflowState.viewStart) || 0), maxStart);
  return { total, size, start, maxStart, items: total ? all.slice(start, start + size) : [] };
}

function resetFundflowViewport(allItems, { preferLinked = true } = {}) {
  fundflowState.allItems = Array.isArray(allItems) ? allItems : [];
  const total = fundflowState.allItems.length;
  const linked = preferLinked && klineJoinsLinkedAxis() ? visibleAxisRange(chartState.items) : null;
  const vp = linked ? viewportFromAxisRange(fundflowState.allItems, linked) : null;
  if (vp) {
    fundflowState.viewStart = vp.viewStart;
    fundflowState.viewSize = vp.viewSize;
  } else {
    let viewSize = METRIC_FALLBACK_VIEW_SIZE;
    if (viewSize <= 0 || viewSize >= total) viewSize = total;
    fundflowState.viewSize = viewSize;
    fundflowState.viewStart = Math.max(0, total - viewSize);
  }
  fundflowState.items = fundflowViewWindow().items;
}

function marginViewWindow() {
  const all = marginState.allItems || [];
  const total = all.length;
  let size = Number(marginState.viewSize) || 0;
  if (size <= 0 || size >= total) size = total;
  const maxStart = Math.max(0, total - size);
  const start = Math.min(Math.max(0, Number(marginState.viewStart) || 0), maxStart);
  return { total, size, start, maxStart, items: total ? all.slice(start, start + size) : [] };
}

function resetMarginViewport(allItems, { preferLinked = true } = {}) {
  marginState.allItems = Array.isArray(allItems) ? allItems : [];
  const total = marginState.allItems.length;
  const linked = preferLinked && klineJoinsLinkedAxis() ? visibleAxisRange(chartState.items) : null;
  const vp = linked ? viewportFromAxisRange(marginState.allItems, linked) : null;
  if (vp) {
    marginState.viewStart = vp.viewStart;
    marginState.viewSize = vp.viewSize;
  } else {
    let viewSize = METRIC_FALLBACK_VIEW_SIZE;
    if (viewSize <= 0 || viewSize >= total) viewSize = total;
    marginState.viewSize = viewSize;
    marginState.viewStart = Math.max(0, total - viewSize);
  }
  marginState.items = marginViewWindow().items;
}

function syncComboMetricSelect(metric = comboMetricState) {
  if (!els.comboMetricSelect) return;
  if (els.comboMetricSelect.value !== metric) els.comboMetricSelect.value = metric;
}

function applyComboMetric(metric) {
  if (!["pe", "fundflow", "margin"].includes(metric) || metric === comboMetricState) return;
  comboMetricState = metric;
  syncComboMetricSelect(metric);
  syncComboLegend();
  if (metric === "fundflow" && !fundflowState.loading && !(fundflowState.allItems || []).length) {
    void loadFundflowChart();
    return;
  }
  if (metric === "margin" && !marginState.loading && !(marginState.allItems || []).length) {
    void loadMarginChart();
    return;
  }
  renderChart();
  refreshKlineQuoteCard();
}

function syncFundflowLegendUi() {
  if (!els.fundflowLegendWrap) return;
  els.fundflowLegendWrap.querySelectorAll(".fundflow-legend-item").forEach((label) => {
    const tier = label.getAttribute("data-tier");
    const input = label.querySelector("input[type=checkbox]");
    if (!tier || !input) return;
    input.checked = fundflowState.visibleTiers.has(tier);
  });
}

function syncPeLegendUi() {
  if (!els.peLegendWrap) return;
  els.peLegendWrap.querySelectorAll(".fundflow-legend-item").forEach((label) => {
    const series = label.getAttribute("data-series");
    const input = label.querySelector("input[type=checkbox]");
    if (!series || !input) return;
    input.checked = peState.visibleSeries.has(series);
  });
}

function syncMarginLegendUi() {
  if (!els.marginLegendWrap) return;
  els.marginLegendWrap.querySelectorAll(".fundflow-legend-item").forEach((label) => {
    const series = label.getAttribute("data-series");
    const input = label.querySelector("input[type=checkbox]");
    if (!series || !input) return;
    input.checked = marginState.visibleSeries.has(series);
  });
}

function setupComboMetric() {
  if (els.comboMetricSelect) {
    els.comboMetricSelect.addEventListener("change", () => {
      applyComboMetric(els.comboMetricSelect.value);
    });
    syncComboMetricSelect();
  }
  if (els.fundflowLegendWrap) {
    els.fundflowLegendWrap.querySelectorAll(".fundflow-legend-item input[type=checkbox]").forEach((input) => {
      input.addEventListener("change", () => {
        const label = input.closest(".fundflow-legend-item");
        const tier = label?.getAttribute("data-tier");
        if (!tier) return;
        if (input.checked) {
          fundflowState.visibleTiers.add(tier);
        } else if (fundflowState.visibleTiers.size <= 1) {
          input.checked = true;
          return;
        } else {
          fundflowState.visibleTiers.delete(tier);
        }
        syncFundflowLegendUi();
        syncLcFundflowLegendUi();
        renderChart();
        refreshKlineQuoteCard();
        refreshLcChartIfVisible();
      });
    });
    syncFundflowLegendUi();
  }
  if (els.peLegendWrap) {
    els.peLegendWrap.querySelectorAll(".fundflow-legend-item input[type=checkbox]").forEach((input) => {
      input.addEventListener("change", () => {
        const label = input.closest(".fundflow-legend-item");
        const series = label?.getAttribute("data-series");
        if (!series || !PE_SERIES[series]) return;
        if (input.checked) {
          peState.visibleSeries.add(series);
        } else if (peState.visibleSeries.size <= 1) {
          input.checked = true;
          return;
        } else {
          peState.visibleSeries.delete(series);
        }
        syncPeLegendUi();
        syncLcPeLegendUi();
        renderChart();
        refreshKlineQuoteCard();
        refreshLcChartIfVisible();
      });
    });
    syncPeLegendUi();
  }
  if (els.marginLegendWrap) {
    els.marginLegendWrap.querySelectorAll(".fundflow-legend-item input[type=checkbox]").forEach((input) => {
      input.addEventListener("change", () => {
        const label = input.closest(".fundflow-legend-item");
        const series = label?.getAttribute("data-series");
        if (!series || !MARGIN_SERIES[series]) return;
        if (input.checked) {
          marginState.visibleSeries.add(series);
        } else if (marginState.visibleSeries.size <= 1) {
          input.checked = true;
          return;
        } else {
          marginState.visibleSeries.delete(series);
        }
        syncMarginLegendUi();
        syncLcMarginLegendUi();
        renderChart();
        refreshKlineQuoteCard();
        refreshLcChartIfVisible();
      });
    });
    syncMarginLegendUi();
  }
  syncComboLegend();
}

async function fetchFundflowPayload({ refresh = false } = {}) {
  const qs = new URLSearchParams({ code, scope: "daily", limit: "120" });
  if (refresh) qs.set("refresh", "1");
  const json = await api(`/api/stocks/fund-flow?${qs.toString()}`);
  return json.data || {};
}

async function loadFundflowChart() {
  if (!code) return;
  fundflowState.loading = true;
  renderChart();
  try {
    let data = { items: [] };
    for (let attempt = 0; attempt < 3; attempt += 1) {
      data = await fetchFundflowPayload({ refresh: attempt > 0 });
      if (Array.isArray(data.items) && data.items.length > 1) break;
      if (attempt < 2) {
        await new Promise((resolve) => {
          window.setTimeout(resolve, 450 * (attempt + 1));
        });
      }
    }
    fundflowState.source = data.source || "";
    resetFundflowViewport(data.items || []);
  } catch {
    resetFundflowViewport([]);
    fundflowState.source = "";
  } finally {
    fundflowState.loading = false;
    renderChart();
    refreshKlineQuoteCard();
    refreshLcChartIfVisible();
  }
}

async function fetchMarginPayload({ refresh = false } = {}) {
  const qs = new URLSearchParams({ code, limit: "1500" });
  if (refresh) qs.set("refresh", "1");
  const json = await api(`/api/stocks/margin-trading?${qs.toString()}`);
  return json.data || {};
}

async function loadMarginChart() {
  if (!code) return;
  marginState.loading = true;
  renderChart();
  try {
    let data = { items: [] };
    for (let attempt = 0; attempt < 3; attempt += 1) {
      data = await fetchMarginPayload({ refresh: attempt > 0 });
      if (Array.isArray(data.items) && data.items.length > 1) break;
      if (attempt < 2) {
        await new Promise((resolve) => {
          window.setTimeout(resolve, 450 * (attempt + 1));
        });
      }
    }
    marginState.source = data.source || "";
    resetMarginViewport(data.items || []);
  } catch {
    resetMarginViewport([]);
    marginState.source = "";
  } finally {
    marginState.loading = false;
    renderChart();
    refreshKlineQuoteCard();
    refreshLcChartIfVisible();
  }
}

els.refreshNewsBtn.addEventListener("click", () =>
  loadAllNews({ refresh: true })
);
async function refreshQuotesNow() {
  if (window.__refreshingQuotes) { console.log("[quotes] 刷新进行中，忽略重复点击"); return; }
  window.__refreshingQuotes = true;
  const btn = (typeof els !== "undefined" && els.refreshQuotesBtn) || document.getElementById("refreshQuotesBtn");
  console.log("[quotes] 手动刷新行情…");
  if (btn) { btn.disabled = true; btn.dataset.label = btn.textContent; btn.textContent = "刷新中…"; }
  let settled = false;
  const safety = setTimeout(() => {
    if (settled) return;
    console.warn("[quotes] 90s 兜底：强制恢复按钮");
    window.__refreshingQuotes = false;
    if (btn) { btn.disabled = false; if (btn.dataset.label) btn.textContent = btn.dataset.label; }
  }, 90000);
  const mark = (s) => { try { document.title = "[刷新]" + s + " · " + document.title.replace(/^\[刷新\][^·]*·\s*/, ""); } catch (e) {} };
  mark("开始");
  try {
    const withTimeout = (p, label) => {
      let done = false;
      const timer = new Promise((_, reject) => setTimeout(() => {
        if (done) return;
        mark(label + "超时");
        reject(new Error(label + "超时(40s)，已跳过"));
      }, 40000));
      return Promise.race([p, timer]).finally(() => { done = true; });
    };
    const failed = [];
    const runStep = async (label, p) => {
      mark(label + "…");
      try { await withTimeout(p, label); mark(label + "完成"); }
      catch (e) { mark(label + "失败"); failed.push(label + ":" + (e?.message || e)); }
    };
    await runStep("盘口", loadProfile({ silent: true, refresh: true }));
    await runStep("K线", loadChart(chartState.mode, { refresh: true }));
    await runStep("实时", loadTicksChart({ silent: true, refresh: true }));
    await runStep("大单", (async () => { void loadBigDeals({ refresh: true }); void loadBigDealChart({ refresh: true }); })());
    if (dealAnalysisVisible() && dealModeIsStats()) {
      await runStep("统计", loadDealStatsPack({ refresh: true }));
    }
    if (dealAnalysisVisible() && dealModeIsChip()) {
      await runStep("筹码", loadDealChip({ refresh: true }));
    }
    mark("完成");
    if (failed.length) setError("部分刷新失败：" + failed.join("；"));
  } catch (err) {
    console.warn("[quotes] 刷新失败", err);
    mark("异常");
    setError(err?.message || String(err));
  } finally {
    settled = true;
    clearTimeout(safety);
    window.__refreshingQuotes = false;
    if (btn) { btn.disabled = false; if (btn.dataset.label) btn.textContent = btn.dataset.label; }
  }
}
window.refreshQuotesNow = refreshQuotesNow;
if (els.refreshQuotesBtn) {
  els.refreshQuotesBtn.addEventListener("click", () => refreshQuotesNow());
}
if (els.refreshEmotionBtn) {
  els.refreshEmotionBtn.addEventListener("click", () =>
    loadAllEmotion({ refresh: true })
  );
}
if (els.refreshListBtn) {
  els.refreshListBtn.addEventListener("click", () =>
    loadCompanyList({ refresh: true })
  );
}
if (els.refreshHoldersBtn) {
  els.refreshHoldersBtn.addEventListener("click", () => {
    loadHolders({ refresh: true });
    loadHolderNum({ refresh: true });
    loadFundHolders({ refresh: true });
  });
}
if (els.refreshFinancialsBtn) {
  els.refreshFinancialsBtn.addEventListener("click", () =>
    loadFinancials({ refresh: true })
  );
}
function setupChartsViewport() {
  const relayout = () => {
    fitChartsToViewport();
    syncNewsHubLayout();
    syncEmotionHubLayout();
  };
  window.addEventListener("resize", relayout);
  if (typeof ResizeObserver !== "undefined") {
    const stage = document.querySelector(".app-stage");
    if (stage) new ResizeObserver(relayout).observe(stage);
  }
  syncChartsViewportClass();
  syncNewsGroupUi();
  syncEmotionSourceUi();
  syncOthersSubTabUi();
  syncJudgmentSubTabUi();
  const tabRaw = (params.get("tab") || "").trim();
  const othersRaw = (params.get("others") || "").trim().toLowerCase();
  let tab = normalizeMainPanel(tabRaw);
  if (!tab && (NEWS_FINANCIALS_ALIASES.has(othersRaw) || NEWS_REPORTS_ALIASES.has(othersRaw))) tab = "news";
  if (tab === "others" && (NEWS_FINANCIALS_ALIASES.has(othersRaw) || NEWS_REPORTS_ALIASES.has(othersRaw))) {
    tab = "news";
  }
  // 无 tab 时默认进入研判 · K线分析（activeMainPanel 初值 quotes，确保 switch 会 bootstrap）
  if (!tab) tab = "judgment";
  switchMainPanel(tab);
  fitChartsToViewport();
}

setupBackLink();
setupExchangeBox();
setupPressBox();
setupPlatformBoxes();
setupCninfoBox();
setupPeriodicBox();
setupEmotionBox();
setupHoldersBox();
setupFundHoldersBox();
setupFinancialsBox();
setupCompanyListBox();
setupOthersSubTabs();
setupJudgmentSubTabs();
setupNewsFolding();
setupMainTabs();
setupChartsViewport();
setupMetricTips();
bindFundamentalsFold();
applyDealMainFold(readDealMainFolded());
setupChart();
setupLcChart();
setupTicksChart();
setupPeChart();
setupComboMetric();
window.OrbitMineAdd?.bindRoot(document);
syncAddGroupBtn();
(async () => {
  await loadProfile();
  await loadChart("day");
  window.OrbitPrefetch?.boot("company", { from: fromPage, industry, code });
  await Promise.all([
    loadTicksChart(),
    loadPeChart(),
    loadFundflowChart(),
    loadMarginChart(),
    loadNewsGroup(newsGroup, { refresh: false }),
  ]);
  propagateLinkedAxis("kline");
  if (isTicksSurfaceActive()) refreshChartsLayout();
  const lcBegEl = document.getElementById("lcBeg");
  if (lcBegEl) {
    lcBegEl.addEventListener("input", () => {
      chartState.extremaRangeBeg = "";
      chartState.extremaRangeEnd = "";
      chartState.extremaFetching = false;
      renderChart();
      if (lcChartState.visible) renderLcChart();
      scheduleExtremaForVisible();
    });
  }
  lcEls.extremaToggle?.addEventListener("change", () => {
    chartState.extremaEnabled = Boolean(lcEls.extremaToggle.checked);
    chartState.extrema = [];
    chartState.peakScores = [];
    chartState.troughScores = [];
    chartState.extremaRangeBeg = "";
    chartState.extremaRangeEnd = "";
    chartState.extremaRangeLayer = 0;
    chartState.extremaFetching = false;
    if (lcEls.extremaLayerSelect) lcEls.extremaLayerSelect.disabled = !chartState.extremaEnabled;
    renderChart();
    if (lcChartState.visible) {
      renderLcChart();
      renderLcPvAxes();
      void refreshLcEvaluate({ force: true });
    }
    scheduleExtremaForVisible();
  });
  const lcLayerEl = lcEls.extremaLayerSelect;
  if (lcLayerEl) {
    lcLayerEl.addEventListener("change", () => {
      chartState.extrema = [];
      chartState.peakScores = [];
      chartState.troughScores = [];
      chartState.extremaRangeBeg = "";
      chartState.extremaRangeEnd = "";
      chartState.extremaRangeLayer = 0;
      chartState.extremaFetching = false;
      renderChart();
      if (lcChartState.visible) {
        renderLcChart();
        renderLcPvAxes();
        void refreshLcEvaluate({ force: true });
      }
      scheduleExtremaForVisible();
    });
  }

})();
