(() => {
  const POLL_MS = 1200;
  const WEEK = "日一二三四五六";
  const PAGE_SUB_INDUSTRY =
    "按交易日复盘申万三级行业轮动：上涨/待涨/领涨均按所选交易日切片；行情与主力净流入（当日/5日/10日）回溯至该日。点击行业进入行情树";
  const PAGE_SUB_SHARES =
    "按区间回测 MACD 水下金叉 / 即将水下金叉：涨跌截至 DIF≥DEA 后首个 DIF<DEA；即将金叉未成立则标无效；评分=旧 prior 30%+结构 70%（峰谷距/炒作/收盘排名/近谷）；峰谷区间计涨停/炸板，金叉日收盘看近 480 日排名；点击股票进入公司详情";
  const PAGE_SUB_SAR =
    "按区间回测 SAR 翻多 / 即将翻多：涨跌截至翻多后首个翻空；即将翻多后续未真正翻多则标无效；评分=旧 prior 30%+结构 70%（峰谷距/炒作/收盘排名/近谷）；峰谷区间计涨停/炸板，信号日收盘看近 480 日排名；点击股票进入公司详情";
  const PAGE_SUB_MA =
    "按区间回测均线减速贴线 / 即将减速贴线：仅在信号新出现或即将→减速贴线升级日入选；涨跌截至首次 slope≥0（无则最新日）；即将减速贴线后续未真正到位则标无效；峰谷区间计涨停/炸板，信号日收盘看近 480 日排名；点击股票进入公司详情";
  const PAGE_SUB_ADX =
    "按区间回测 ADX +DI/−DI 多头交叉 / 即将多头交叉：涨跌截至 +DI 占优后首个 −DI 占优；即将交叉后续未真正交叉则标无效；评分=旧 prior 30%+结构 70%（峰谷距/炒作/收盘排名/近谷）；峰谷区间计涨停/炸板，信号日收盘看近 480 日排名；点击股票进入公司详情";
  const PAGE_SUB_VOLUME =
    "按区间扫描成交量异常：相对近 window 日均值/标准差算 z；分开列出 z>阈值（放量）与 z<-阈值（缩量）；命中日附当日涨跌、往前峰谷、收盘排名与后期涨跌（默认到最新交易日）；点击股票进入公司详情";
  const PAGE_SUB_LIMIT =
    "行=申万一/二/三级，列=交易日；格内为当日涨停/跌停简要（绿炒作、红退潮、琥珀交织）。点击色块，右侧展示该行业当日个股明细";
  const PAGE_SUB_LOWEST =
    "按区间逐日扫描前低/前高贴近：须先过门控（前低/前高真实间隔≥60），再算三年窗三级峰谷；相对价距≤阈值入选。贴谷看收盘/最低，贴峰看收盘/最高；极值日可等于判定日。点击股票进入公司详情";
  const SHARE_MACD_PRESETS = [
    { key: "10,20,7", fast: 10, slow: 20, signal: 7 },
    { key: "12,26,9", fast: 12, slow: 26, signal: 9 },
  ];
  const SHARE_MACD_DEFAULT = SHARE_MACD_PRESETS[0];
  const SAR_AF_PRESETS = [{ key: "0.02,0.2", acceleration: 0.02, maximum: 0.2 }];
  const SAR_AF_DEFAULT = SAR_AF_PRESETS[0];
  const MA_SLOPE_PRESETS = [5, 10, 20];
  const MA_SLOPE_DEFAULT = MA_SLOPE_PRESETS[0];
  const ADX_PERIOD_PRESETS = [14, 10, 20];
  const ADX_PERIOD_DEFAULT = ADX_PERIOD_PRESETS[0];
  const VOLUME_WINDOW_DEFAULT = 60;
  const VOLUME_THRESHOLD_DEFAULT = 3;
  const LOWEST_THRESHOLD_DEFAULT = 0.03;
  const LOWEST_SIDE_DEFAULT = "all";
  const LIMIT_DAYS_DEFAULT = 60;

  /** @type {"industry"|"shares"|"sar"|"ma"|"adx"|"volume"|"limit"|"lowest"} */
  let analysisMode = "industry";

  const industry = {
    days: 20,
    status: "idle",
    dayRows: [],
    selectedDate: "",
    untouched: [],
    ranking: [],
    universe: 0,
    coveredCount: 0,
    untouchedCount: 0,
    note: "",
    updatedAt: "",
    errors: [],
    pollTimer: 0,
    fetching: false,
    started: false,
    error: "",
    message: "",
  };

  const shares = {
    status: "idle",
    start: "",
    end: "",
    dayRows: [],
    selectedDate: "",
    sort: "default",
    macdKey: SHARE_MACD_DEFAULT.key,
    fast: SHARE_MACD_DEFAULT.fast,
    slow: SHARE_MACD_DEFAULT.slow,
    signal: SHARE_MACD_DEFAULT.signal,
    nearItems: [],
    underItems: [],
    nearCount: 0,
    underCount: 0,
    loading: false,
    error: "",
    message: "",
    note: "",
    pollTimer: 0,
    fetching: false,
    started: false,
    /** 请求代数：强制重跑时递增，丢弃过期轮询响应 */
    reqGen: 0,
  };

  const sar = {
    status: "idle",
    start: "",
    end: "",
    dayRows: [],
    selectedDate: "",
    sort: "default",
    afKey: SAR_AF_DEFAULT.key,
    acceleration: SAR_AF_DEFAULT.acceleration,
    maximum: SAR_AF_DEFAULT.maximum,
    nearItems: [],
    flipItems: [],
    nearCount: 0,
    flipCount: 0,
    loading: false,
    error: "",
    message: "",
    note: "",
    pollTimer: 0,
    fetching: false,
    started: false,
    reqGen: 0,
  };

  const ma = {
    status: "idle",
    start: "",
    end: "",
    dayRows: [],
    selectedDate: "",
    sort: "default",
    slopePeriod: MA_SLOPE_DEFAULT,
    nearItems: [],
    touchItems: [],
    nearCount: 0,
    touchCount: 0,
    loading: false,
    error: "",
    message: "",
    note: "",
    pollTimer: 0,
    fetching: false,
    started: false,
    reqGen: 0,
  };

  const adx = {
    status: "idle",
    start: "",
    end: "",
    dayRows: [],
    selectedDate: "",
    sort: "default",
    period: ADX_PERIOD_DEFAULT,
    nearItems: [],
    crossItems: [],
    nearCount: 0,
    crossCount: 0,
    loading: false,
    error: "",
    message: "",
    note: "",
    pollTimer: 0,
    fetching: false,
    started: false,
    reqGen: 0,
  };

  const volume = {
    status: "idle",
    start: "",
    end: "",
    dayRows: [],
    selectedDate: "",
    sort: "default",
    window: VOLUME_WINDOW_DEFAULT,
    threshold: VOLUME_THRESHOLD_DEFAULT,
    overItems: [],
    underItems: [],
    overCount: 0,
    underCount: 0,
    loading: false,
    error: "",
    message: "",
    note: "",
    pollTimer: 0,
    fetching: false,
    started: false,
    reqGen: 0,
  };

  const limit = {
    days: LIMIT_DAYS_DEFAULT,
    status: "idle",
    items: [],
    selectedDate: "",
    updatedAt: "",
    note: "",
    errors: [],
    fetching: false,
    started: false,
    error: "",
    message: "",
    tree: [],
    treeLoading: false,
    treeError: "",
    search: "",
    selectedL3: "",
    selectedL3Name: "",
    selectedL1Name: "",
    selectedL2Name: "",
    /** @type {Record<string, any>[]} */
    dayMaps: [],
    detailReq: 0,
  };

  const lowest = {
    status: "idle",
    start: "",
    end: "",
    dayRows: [],
    selectedDate: "",
    sort: "dist_asc",
    threshold: LOWEST_THRESHOLD_DEFAULT,
    side: LOWEST_SIDE_DEFAULT,
    troughItems: [],
    peakItems: [],
    troughCount: 0,
    peakCount: 0,
    hitCount: 0,
    bothCount: 0,
    loading: false,
    error: "",
    message: "",
    note: "",
    pollTimer: 0,
    fetching: false,
    started: false,
    reqGen: 0,
  };

  function isIndustryMode() {
    return analysisMode === "industry";
  }

  function isSharesMode() {
    return analysisMode === "shares";
  }

  function isSarMode() {
    return analysisMode === "sar";
  }

  function isMaMode() {
    return analysisMode === "ma";
  }

  function isAdxMode() {
    return analysisMode === "adx";
  }

  function isVolumeMode() {
    return analysisMode === "volume";
  }

  function isLimitMode() {
    return analysisMode === "limit";
  }

  function isLowestMode() {
    return analysisMode === "lowest";
  }

  function resolveShareMacdPreset(raw) {
    const key = String(raw || "").trim();
    return SHARE_MACD_PRESETS.find((p) => p.key === key) || SHARE_MACD_DEFAULT;
  }

  function applyShareMacdPreset(raw) {
    const preset = resolveShareMacdPreset(raw);
    shares.macdKey = preset.key;
    shares.fast = preset.fast;
    shares.slow = preset.slow;
    shares.signal = preset.signal;
    return preset;
  }

  function resolveSarAfPreset(raw) {
    const key = String(raw || "").trim();
    return SAR_AF_PRESETS.find((p) => p.key === key) || SAR_AF_DEFAULT;
  }

  function applySarAfPreset(raw) {
    const preset = resolveSarAfPreset(raw);
    sar.afKey = preset.key;
    sar.acceleration = preset.acceleration;
    sar.maximum = preset.maximum;
    return preset;
  }

  function resolveMaSlopePreset(raw) {
    const n = Number(raw);
    return MA_SLOPE_PRESETS.includes(n) ? n : MA_SLOPE_DEFAULT;
  }

  function applyMaSlopePreset(raw) {
    ma.slopePeriod = resolveMaSlopePreset(raw);
    return ma.slopePeriod;
  }

  function resolveAdxPeriod(raw) {
    const n = Number(raw);
    return ADX_PERIOD_PRESETS.includes(n) ? n : ADX_PERIOD_DEFAULT;
  }

  function applyAdxPeriod(raw) {
    adx.period = resolveAdxPeriod(raw);
    return adx.period;
  }

  const $ = (id) => document.getElementById(id);

  function esc(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmtNum(value, digits = 1) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "—";
    return n.toFixed(digits);
  }

  function fmtPct(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "—";
    return `${n > 0 ? "+" : ""}${n.toFixed(1)}%`;
  }

  function fmtYi(value) {
    if (value == null || value === "") return "—";
    const n = Number(value);
    if (!Number.isFinite(n)) return "—";
    const abs = Math.abs(n);
    const sign = n < 0 ? "-" : n > 0 ? "+" : "";
    if (abs >= 1e8) return `${sign}${(abs / 1e8).toFixed(2)}亿`;
    if (abs >= 1e4) return `${sign}${(abs / 1e4).toFixed(1)}万`;
    return `${sign}${abs.toFixed(0)}`;
  }

  function fmtScore(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "—";
    return n.toFixed(0);
  }

  function scoreTone(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "flat";
    if (n >= 70) return "up";
    if (n <= 60) return "down";
    return "flat";
  }

  function fmtRank(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "—";
    return n.toFixed(1);
  }

  function tone(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n === 0) return "flat";
    return n > 0 ? "up" : "down";
  }

  function weekday(date) {
    const d = new Date(`${date}T00:00:00`);
    if (Number.isNaN(d.getTime())) return "";
    return `周${WEEK[d.getDay()]}`;
  }

  function fmtMd(date) {
    return String(date || "").slice(5) || "—";
  }

  function fmtShortDate(date) {
    if (!date) return "—";
    const m = String(date).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return date;
    return `${m[2]}月${m[3]}日`;
  }

  function selectedIndustryDay() {
    return (
      industry.dayRows.find((d) => d.date === industry.selectedDate) || industry.dayRows[0] || null
    );
  }

  function setLive(kind) {
    const el = $("liveDot");
    if (!el) return;
    el.dataset.state = kind;
    el.textContent = kind === "live" ? "LIVE" : kind === "busy" ? "SYNC" : "IDLE";
  }

  function showError(message) {
    const box = $("errorBox");
    if (!box) return;
    if (!message) {
      box.classList.add("hidden");
      box.textContent = "";
      return;
    }
    box.textContent = message;
    box.classList.remove("hidden");
  }

  function showLoading(show, text) {
    const el = $("loading");
    if (!el) return;
    el.textContent = text || "正在分析…";
    el.classList.toggle("hidden", !show);
  }

  /** 行业轮动顶栏进度；其它模式下绝不改 liveDot / marketMeta / loading。 */
  function syncIndustryStatusUi() {
    if (!isIndustryMode()) return;
    showError(industry.error || "");
    if (industry.status === "running") {
      showLoading(true, industry.message || "正在分析…");
      setLive("busy");
      const meta = $("marketMeta");
      if (meta) meta.textContent = industry.message || "";
      return;
    }
    showLoading(false);
    if (industry.status === "done") setLive("live");
    else if (industry.status === "error") setLive("idle");
    else setLive(industry.started ? "live" : "idle");
    const meta = $("marketMeta");
    if (meta && industry.status !== "running") meta.textContent = "";
  }

  function syncStatusUi() {
    syncIndustryStatusUi();
  }

  function syncUrl() {
    const url = new URL(location.href);
    url.searchParams.delete("view");
    url.searchParams.delete("mode");
    url.searchParams.delete("code");
    url.searchParams.delete("sort");
    url.searchParams.delete("order");
    url.searchParams.delete("band");
    url.searchParams.delete("index");
    url.searchParams.delete("factor");
    url.searchParams.delete("path");
    url.searchParams.delete("adjust");
    history.replaceState({}, "", url);
  }

  function normalizeAnalysisMode(nextMode) {
    if (nextMode === true || nextMode === "shares") return "shares";
    if (nextMode === "sar") return "sar";
    if (nextMode === "ma") return "ma";
    if (nextMode === "adx") return "adx";
    if (nextMode === "volume") return "volume";
    if (nextMode === "limit") return "limit";
    if (nextMode === "lowest") return "lowest";
    return "industry";
  }

  function hideInlineBox(id) {
    const el = $(id);
    if (!el) return;
    el.classList.add("hidden");
    if (id.endsWith("ErrorBox") || id.endsWith("Err")) el.textContent = "";
  }

  function setAnalysisMode(nextMode) {
    const want = normalizeAnalysisMode(nextMode);
    if (analysisMode === want) return;
    analysisMode = want;
    applyChrome();
    if (isSharesMode()) {
      if (shares.started && shares.status === "running") scheduleSharesPoll();
    } else if (isSarMode()) {
      if (sar.started && sar.status === "running") scheduleSarPoll();
    } else if (isMaMode()) {
      if (ma.started && ma.status === "running") scheduleMaPoll();
    } else if (isAdxMode()) {
      if (adx.started && adx.status === "running") scheduleAdxPoll();
    } else if (isVolumeMode()) {
      if (volume.started && volume.status === "running") scheduleVolumePoll();
    } else if (isLowestMode()) {
      if (lowest.started && lowest.status === "running") scheduleLowestPoll();
    } else if (isLimitMode()) {
      void ensureLimitTree();
      if (!limit.started || !limit.items.length) loadLimit(false);
      else renderLimitAll();
    } else if (industry.status === "running") {
      schedulePoll();
    }
  }

  function applyChrome() {
    document.title = "ORBIT · 行情研判";
    const board = $("rotBoard");
    const limitBoard = $("limitBoard");
    const sharesView = $("sharesView");
    const sarView = $("sarView");
    const maView = $("maView");
    const adxView = $("adxView");
    const volumeView = $("volumeView");
    const lowestView = $("lowestView");
    const pageSub = $("pageSub");
    const mode = analysisMode;
    document.body.dataset.screenMode = mode;
    if (board) board.classList.toggle("hidden", mode !== "industry");
    if (limitBoard) limitBoard.classList.toggle("hidden", mode !== "limit");
    if (sharesView) sharesView.classList.toggle("hidden", mode !== "shares");
    if (sarView) sarView.classList.toggle("hidden", mode !== "sar");
    if (maView) maView.classList.toggle("hidden", mode !== "ma");
    if (adxView) adxView.classList.toggle("hidden", mode !== "adx");
    if (volumeView) volumeView.classList.toggle("hidden", mode !== "volume");
    if (lowestView) lowestView.classList.toggle("hidden", mode !== "lowest");
    document.querySelectorAll("#modeSeg [data-mode]").forEach((btn) => {
      const on = btn.dataset.mode === mode;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-selected", on ? "true" : "false");
    });
    // 工具条分段也靠 data-screen-mode CSS 互斥；这里同步 hidden 作双保险
    document.querySelectorAll(".judgment-industry").forEach((el) => {
      el.classList.toggle("hidden", mode !== "industry");
    });
    document.querySelectorAll(".judgment-limit").forEach((el) => {
      el.classList.toggle("hidden", mode !== "limit");
    });
    const summaryBar = $("summaryBar");
    if (summaryBar && mode !== "industry" && mode !== "limit") {
      summaryBar.innerHTML = "";
    }
    if (pageSub) {
      pageSub.textContent =
        mode === "shares"
          ? PAGE_SUB_SHARES
          : mode === "sar"
            ? PAGE_SUB_SAR
            : mode === "ma"
              ? PAGE_SUB_MA
              : mode === "adx"
              ? PAGE_SUB_ADX
              : mode === "volume"
                ? PAGE_SUB_VOLUME
                : mode === "limit"
                  ? PAGE_SUB_LIMIT
                  : mode === "lowest"
                    ? PAGE_SUB_LOWEST
                    : PAGE_SUB_INDUSTRY;
    }
    if (mode === "shares") {
      stopPoll();
      stopSarPoll();
      stopMaPoll();
      stopAdxPoll();
      stopVolumePoll();
      stopLowestPoll();
      showLoading(false);
      showError("");
      hideInlineBox("sarLoading");
      hideInlineBox("sarErrorBox");
      hideInlineBox("maLoading");
      hideInlineBox("maErrorBox");
      hideInlineBox("adxLoading");
      hideInlineBox("adxErrorBox");
      hideInlineBox("volumeLoading");
      hideInlineBox("volumeErrorBox");
      hideInlineBox("lowestLoading");
      hideInlineBox("lowestErrorBox");
      syncSharesDateInputs();
      renderShareDays();
      renderShareBoards();
      renderShareStatus();
      if (summaryBar) summaryBar.innerHTML = "";
    } else if (mode === "sar") {
      stopPoll();
      stopSharesPoll();
      stopMaPoll();
      stopAdxPoll();
      stopVolumePoll();
      stopLowestPoll();
      showLoading(false);
      showError("");
      hideInlineBox("shareLoading");
      hideInlineBox("shareErrorBox");
      hideInlineBox("maLoading");
      hideInlineBox("maErrorBox");
      hideInlineBox("adxLoading");
      hideInlineBox("adxErrorBox");
      hideInlineBox("volumeLoading");
      hideInlineBox("volumeErrorBox");
      hideInlineBox("lowestLoading");
      hideInlineBox("lowestErrorBox");
      syncSarDateInputs();
      renderSarDays();
      renderSarBoards();
      renderSarStatus();
      if (summaryBar) summaryBar.innerHTML = "";
    } else if (mode === "ma") {
      stopPoll();
      stopSharesPoll();
      stopSarPoll();
      stopAdxPoll();
      stopVolumePoll();
      stopLowestPoll();
      showLoading(false);
      showError("");
      hideInlineBox("shareLoading");
      hideInlineBox("shareErrorBox");
      hideInlineBox("sarLoading");
      hideInlineBox("sarErrorBox");
      hideInlineBox("adxLoading");
      hideInlineBox("adxErrorBox");
      hideInlineBox("volumeLoading");
      hideInlineBox("volumeErrorBox");
      hideInlineBox("lowestLoading");
      hideInlineBox("lowestErrorBox");
      syncMaDateInputs();
      renderMaDays();
      renderMaBoards();
      renderMaStatus();
      if (summaryBar) summaryBar.innerHTML = "";
    } else if (mode === "adx") {
      stopPoll();
      stopSharesPoll();
      stopSarPoll();
      stopMaPoll();
      stopVolumePoll();
      stopLowestPoll();
      showLoading(false);
      showError("");
      hideInlineBox("shareLoading");
      hideInlineBox("shareErrorBox");
      hideInlineBox("sarLoading");
      hideInlineBox("sarErrorBox");
      hideInlineBox("maLoading");
      hideInlineBox("maErrorBox");
      hideInlineBox("volumeLoading");
      hideInlineBox("volumeErrorBox");
      hideInlineBox("lowestLoading");
      hideInlineBox("lowestErrorBox");
      syncAdxDateInputs();
      renderAdxDays();
      renderAdxBoards();
      renderAdxStatus();
      if (summaryBar) summaryBar.innerHTML = "";
    } else if (mode === "volume") {
      stopPoll();
      stopSharesPoll();
      stopSarPoll();
      stopMaPoll();
      stopAdxPoll();
      stopLowestPoll();
      showLoading(false);
      showError("");
      hideInlineBox("shareLoading");
      hideInlineBox("shareErrorBox");
      hideInlineBox("sarLoading");
      hideInlineBox("sarErrorBox");
      hideInlineBox("maLoading");
      hideInlineBox("maErrorBox");
      hideInlineBox("adxLoading");
      hideInlineBox("adxErrorBox");
      hideInlineBox("lowestLoading");
      hideInlineBox("lowestErrorBox");
      syncVolumeDateInputs();
      renderVolumeDays();
      renderVolumeBoards();
      renderVolumeStatus();
      if (summaryBar) summaryBar.innerHTML = "";
    } else if (mode === "lowest") {
      stopPoll();
      stopSharesPoll();
      stopSarPoll();
      stopMaPoll();
      stopAdxPoll();
      stopVolumePoll();
      showLoading(false);
      showError("");
      hideInlineBox("shareLoading");
      hideInlineBox("shareErrorBox");
      hideInlineBox("sarLoading");
      hideInlineBox("sarErrorBox");
      hideInlineBox("maLoading");
      hideInlineBox("maErrorBox");
      hideInlineBox("adxLoading");
      hideInlineBox("adxErrorBox");
      hideInlineBox("volumeLoading");
      hideInlineBox("volumeErrorBox");
      syncLowestDateInputs();
      renderLowestDays();
      renderLowestBoards();
      renderLowestStatus();
      if (summaryBar) summaryBar.innerHTML = "";
    } else if (mode === "limit") {
      stopPoll();
      stopSharesPoll();
      stopSarPoll();
      stopMaPoll();
      stopAdxPoll();
      stopVolumePoll();
      stopLowestPoll();
      hideInlineBox("shareLoading");
      hideInlineBox("shareErrorBox");
      hideInlineBox("sarLoading");
      hideInlineBox("sarErrorBox");
      hideInlineBox("maLoading");
      hideInlineBox("maErrorBox");
      hideInlineBox("adxLoading");
      hideInlineBox("adxErrorBox");
      hideInlineBox("volumeLoading");
      hideInlineBox("volumeErrorBox");
      hideInlineBox("lowestLoading");
      hideInlineBox("lowestErrorBox");
      renderLimitAll();
    } else {
      stopSharesPoll();
      stopSarPoll();
      stopMaPoll();
      stopAdxPoll();
      stopVolumePoll();
      stopLowestPoll();
      hideInlineBox("shareLoading");
      hideInlineBox("shareErrorBox");
      hideInlineBox("sarLoading");
      hideInlineBox("sarErrorBox");
      hideInlineBox("maLoading");
      hideInlineBox("maErrorBox");
      hideInlineBox("adxLoading");
      hideInlineBox("adxErrorBox");
      hideInlineBox("volumeLoading");
      hideInlineBox("volumeErrorBox");
      hideInlineBox("lowestLoading");
      hideInlineBox("lowestErrorBox");
      syncIndustryStatusUi();
      renderAll();
    }
    syncUrl();
  }

  function markSeg(rootId, key, value) {
    const root = $(rootId);
    if (!root) return;
    root.querySelectorAll(`button[data-${key}]`).forEach((btn) => {
      const raw = btn.dataset[key];
      const active = typeof value === "number" ? Number(raw) === value : raw === value;
      btn.classList.toggle("is-active", active);
    });
  }

  function renderSeg() {
    markSeg("industryDaysSeg", "days", industry.days);
    markSeg("limitDaysSeg", "days", limit.days);
  }

  function selectedLimitDay() {
    return (
      limit.items.find((d) => d.date === limit.selectedDate) || limit.items[0] || null
    );
  }

  function fmtLimitPair(count, total) {
    const c = Number(count);
    const t = Number(total);
    const left = Number.isFinite(c) ? String(c) : "0";
    const right = Number.isFinite(t) && t > 0 ? String(t) : "—";
    return `${left}/${right}`;
  }

  function limitBoardLabel(row) {
    const high = String(row.high_days || "").trim();
    if (high) return high;
    const n = Number(row.board_count);
    if (Number.isFinite(n) && n > 0) return `${n}板`;
    return "—";
  }

  function limitTone(up, down) {
    const u = Number(up) || 0;
    const d = Number(down) || 0;
    if (u > 0 && d > 0) return "both";
    if (u > 0) return "hot";
    if (d > 0) return "fade";
    return "calm";
  }

  function limitDayL3Map(day) {
    /** @type {Record<string, {up:number,down:number,total:number,max_board:number,name:string,code:string}>} */
    const map = {};
    const rows = (day && day.speculation && day.speculation.l3) || [];
    const fadeRows = (day && day.fade && day.fade.l3) || [];
    const absorb = (row) => {
      const name = String(row.name || "").trim();
      const code = String(row.code || "").trim();
      if (!name && !code) return;
      const keys = [];
      if (code) keys.push(`c:${code}`);
      if (name) keys.push(`n:${name}`);
      const hit = {
        up: Number(row.up_count) || 0,
        down: Number(row.down_count) || 0,
        total: Number(row.total) || 0,
        max_board: Number(row.max_board) || 0,
        name,
        code,
      };
      for (const key of keys) {
        const prev = map[key];
        if (!prev) {
          map[key] = { ...hit };
          continue;
        }
        prev.up = Math.max(prev.up, hit.up);
        prev.down = Math.max(prev.down, hit.down);
        prev.total = Math.max(prev.total, hit.total);
        prev.max_board = Math.max(prev.max_board, hit.max_board);
      }
    };
    rows.forEach(absorb);
    fadeRows.forEach(absorb);
    return map;
  }

  function rebuildLimitDayMaps() {
    limit.dayMaps = (limit.items || []).map((day) => ({
      date: day.date,
      map: limitDayL3Map(day),
    }));
  }

  function limitLookupL3(map, code, name) {
    if (code && map[`c:${code}`]) return map[`c:${code}`];
    if (name && map[`n:${name}`]) return map[`n:${name}`];
    return null;
  }

  function limitCellText(hit) {
    if (!hit) return "";
    const up = Number(hit.up) || 0;
    const down = Number(hit.down) || 0;
    if (!up && !down) return "";
    if (up && down) return `↑${up} ↓${down}`;
    if (up) return `↑${up}`;
    return `↓${down}`;
  }

  function flattenLimitRows(tree, kw) {
    const rows = [];
    for (const l1 of tree || []) {
      for (const l2 of l1.children || []) {
        for (const l3 of l2.children || []) {
          const pack = {
            l1Name: String(l1.name || ""),
            l1Code: String(l1.code || ""),
            l2Name: String(l2.name || ""),
            l2Code: String(l2.code || ""),
            l3Name: String(l3.name || ""),
            l3Code: String(l3.code || ""),
          };
          if (kw) {
            const hay = `${pack.l1Name} ${pack.l2Name} ${pack.l3Name} ${pack.l1Code} ${pack.l2Code} ${pack.l3Code}`.toLowerCase();
            if (!hay.includes(kw)) continue;
          }
          rows.push(pack);
        }
      }
    }
    return rows;
  }

  function rowHasActivity(row) {
    for (const pack of limit.dayMaps || []) {
      const hit = limitLookupL3(pack.map, row.l3Code, row.l3Name);
      if (hit && ((hit.up || 0) > 0 || (hit.down || 0) > 0)) return true;
    }
    return false;
  }

  function renderLimitStatus() {
    if (!isLimitMode()) return;
    showError(limit.error || limit.treeError || "");
    if (limit.status === "running" || limit.fetching || limit.treeLoading) {
      showLoading(
        true,
        limit.treeLoading ? "正在加载行业树…" : limit.message || "正在分析涨跌停行业…"
      );
      setLive("busy");
      const meta = $("marketMeta");
      if (meta) meta.textContent = limit.message || "";
      return;
    }
    showLoading(false);
    if (limit.status === "done") setLive("live");
    else if (limit.status === "error") setLive("idle");
    else setLive(limit.started ? "live" : "idle");
    const meta = $("marketMeta");
    if (meta) {
      meta.textContent = limit.updatedAt
        ? `${limit.updatedAt}${limit.note ? ` · ${limit.note}` : ""}`
        : limit.message || "";
    }
  }

  function renderLimitSummary(day) {
    const bar = $("summaryBar");
    if (!bar || !isLimitMode()) return;
    if (!day) {
      bar.innerHTML = "";
      return;
    }
    const map = limitDayL3Map(day);
    let hot = 0;
    let fadeN = 0;
    let both = 0;
    const seen = new Set();
    Object.values(map).forEach((hit) => {
      const key = hit.code || hit.name;
      if (!key || seen.has(key)) return;
      seen.add(key);
      const tone = limitTone(hit.up, hit.down);
      if (tone === "hot") hot += 1;
      else if (tone === "fade") fadeN += 1;
      else if (tone === "both") both += 1;
    });
    bar.innerHTML = `
      <span>涨停 <b class="is-up">${Number(day.limit_up_count) || 0}</b></span>
      <span>跌停 <b class="is-down">${Number(day.limit_down_count) || 0}</b></span>
      <span>炒作 <b class="is-up">${hot}</b> 业</span>
      <span>退潮 <b class="is-down">${fadeN}</b> 业</span>
      <span>交织 <b>${both}</b> 业</span>
      <span>窗口 <b>${limit.days} 日</b></span>
    `;
  }

  function renderLimitMatrix() {
    const head = $("limitMatrixHead");
    const body = $("limitMatrixBody");
    const hint = $("limitMatrixHint");
    if (!head || !body) return;
    if (limit.treeLoading) {
      head.innerHTML = "";
      body.innerHTML = `<tr class="is-empty"><td>行业树加载中…</td></tr>`;
      return;
    }
    if (limit.treeError) {
      head.innerHTML = "";
      body.innerHTML = `<tr class="is-empty"><td>${esc(limit.treeError)}</td></tr>`;
      return;
    }
    const dates = (limit.items || []).map((d) => d.date).filter(Boolean);
    if (!dates.length) {
      head.innerHTML = "";
      body.innerHTML = `<tr class="is-empty"><td>暂无交易日数据</td></tr>`;
      if (hint) hint.textContent = "";
      return;
    }
    if (!limit.dayMaps.length) rebuildLimitDayMaps();

    const kw = String(limit.search || "").trim().toLowerCase();
    let rows = flattenLimitRows(limit.tree, kw);
    if (!kw) rows = rows.filter(rowHasActivity);

    head.innerHTML = `<tr>
      <th class="limit-name limit-col-l1">一级</th>
      <th class="limit-name limit-col-l2">二级</th>
      <th class="limit-name limit-col-l3">三级</th>
      ${dates
        .map(
          (date) =>
            `<th class="limit-date-col" title="${esc(date)}"><span>${esc(
              fmtMd(date)
            )}</span><em>${esc(weekday(date))}</em></th>`
        )
        .join("")}
    </tr>`;

    if (!rows.length) {
      body.innerHTML = `<tr class="is-empty"><td colspan="${
        3 + dates.length
      }">${kw ? "无匹配行业" : "窗口内暂无涨跌停行业"}</td></tr>`;
      if (hint) hint.textContent = `${dates.length} 日`;
      return;
    }

    const l1Span = new Array(rows.length).fill(0);
    const l2Span = new Array(rows.length).fill(0);
    for (let i = 0; i < rows.length; ) {
      let j = i + 1;
      while (j < rows.length && rows[j].l1Name === rows[i].l1Name) j += 1;
      l1Span[i] = j - i;
      i = j;
    }
    for (let i = 0; i < rows.length; ) {
      let j = i + 1;
      while (
        j < rows.length &&
        rows[j].l1Name === rows[i].l1Name &&
        rows[j].l2Name === rows[i].l2Name
      ) {
        j += 1;
      }
      l2Span[i] = j - i;
      i = j;
    }

    const selDate = limit.selectedDate || "";
    const selCode = limit.selectedL3 || "";
    const selName = limit.selectedL3Name || "";
    body.innerHTML = rows
      .map((row, idx) => {
        const rowActive =
          (selCode && selCode === row.l3Code) || (selName && selName === row.l3Name);
        const cells = dates
          .map((date, dayIdx) => {
            const pack = limit.dayMaps[dayIdx];
            const hit = pack ? limitLookupL3(pack.map, row.l3Code, row.l3Name) : null;
            const tone = limitTone(hit?.up, hit?.down);
            const text = limitCellText(hit) || "·";
            const active = rowActive && selDate === date ? " is-active" : "";
            return `<td class="limit-cell${active}" data-tone="${tone}" data-date="${esc(
              date
            )}">${esc(text)}</td>`;
          })
          .join("");
        const l1Cell =
          l1Span[idx] > 0
            ? `<td class="limit-name limit-col-l1 limit-span limit-jump" data-jump="l1" rowspan="${l1Span[idx]}" title="打开行情 · ${esc(
                row.l1Name || ""
              )}">${esc(row.l1Name || "—")}</td>`
            : "";
        const l2Cell =
          l2Span[idx] > 0
            ? `<td class="limit-name limit-col-l2 limit-span limit-jump" data-jump="l2" rowspan="${l2Span[idx]}" title="打开行情 · ${esc(
                row.l2Name || ""
              )}">${esc(row.l2Name || "—")}</td>`
            : "";
        return `<tr class="limit-matrix-row" data-code="${esc(row.l3Code)}" data-name="${esc(
          row.l3Name
        )}" data-l1="${esc(row.l1Name)}" data-l2="${esc(row.l2Name)}" data-l1-code="${esc(
          row.l1Code
        )}" data-l2-code="${esc(row.l2Code)}">
          ${l1Cell}
          ${l2Cell}
          <td class="limit-name limit-col-l3 limit-jump" data-jump="l3" title="打开行情 · ${esc(
            row.l3Name || row.l3Code || ""
          )}">${esc(row.l3Name || row.l3Code || "—")}</td>
          ${cells}
        </tr>`;
      })
      .join("");
    if (hint) hint.textContent = `${rows.length} 业 · ${dates.length} 日`;
  }

  function markLimitActiveCell() {
    const body = $("limitMatrixBody");
    if (!body) return;
    const prev = body.querySelector(".limit-cell.is-active");
    if (prev) prev.classList.remove("is-active");
    const date = limit.selectedDate || "";
    const code = limit.selectedL3 || "";
    const name = limit.selectedL3Name || "";
    if (!date || (!code && !name)) return;
    const rows = body.querySelectorAll("tr.limit-matrix-row");
    for (const row of rows) {
      if ((code && row.dataset.code === code) || (name && row.dataset.name === name)) {
        const cell = row.querySelector(`td.limit-cell[data-date="${CSS.escape(date)}"]`);
        if (cell) cell.classList.add("is-active");
        break;
      }
    }
  }

  function limitDayHasDetail(day) {
    return Boolean(day && day.lite !== true && Array.isArray(day.limit_up));
  }

  async function ensureLimitDayDetail(date) {
    const iso = String(date || "").trim();
    if (!iso) return null;
    const day = (limit.items || []).find((d) => d.date === iso) || null;
    if (limitDayHasDetail(day)) return day;
    const qs = new URLSearchParams({ date: iso, refresh: "0" });
    const res = await fetch(`/api/screen/speculation/day?${qs}`, { cache: "no-store" });
    const json = await res.json();
    if (!json.ok) throw new Error(json.error || "明细加载失败");
    const full = json.data || {};
    const cur = (limit.items || []).find((d) => d.date === iso) || day;
    if (cur) {
      Object.assign(cur, full, { lite: false });
      return cur;
    }
    limit.items.push({ ...full, lite: false });
    rebuildLimitDayMaps();
    return full;
  }

  function stockMatchesL3(row, code, name) {
    const c = String(row.l3_code || "").trim();
    const n = String(row.l3_name || "").trim();
    if (code && c && c === code) return true;
    if (name && n && n === name) return true;
    return false;
  }

  function paintLimitDetail(day, code, name) {
    const title = $("limitDetailTitle");
    const hint = $("limitDetailHint");
    const body = $("limitDetailBody");
    if (!body) return;
    const map = limitDayL3Map(day);
    const hit = limitLookupL3(map, code, name);
    if (title) title.textContent = name || code || "明细";
    if (hint) {
      const when = day?.date ? `${fmtMd(day.date)} ${weekday(day.date)}` : "";
      hint.textContent = hit
        ? `${when} · 涨停 ${fmtLimitPair(hit.up, hit.total)} · 跌停 ${fmtLimitPair(
            hit.down,
            hit.total
          )}`
        : `${when} · 当日平静`;
    }
    const ups = ((day && day.limit_up) || []).filter((r) => stockMatchesL3(r, code, name));
    const downs = ((day && day.limit_down) || []).filter((r) =>
      stockMatchesL3(r, code, name)
    );
    const reasonCell = (row) => {
      const text = String(row.reason_type || "").trim();
      if (!text) return `<td class="limit-reason is-blank"></td>`;
      return `<td class="limit-reason" title="${esc(text)}">${esc(text)}</td>`;
    };
    const upRows = ups.length
      ? ups
          .map((row) => {
            return `<tr class="is-row is-clickable" data-code="${esc(row.code || "")}" data-name="${esc(
              row.name || row.code || ""
            )}">
              <td><span class="market-stock-name">${esc(row.name || "")}</span><span class="market-stock-code">${esc(
                row.code || ""
              )}</span></td>
              <td class="num" data-tone="up">${esc(limitBoardLabel(row))}</td>
              ${reasonCell(row)}
            </tr>`;
          })
          .join("")
      : `<tr class="is-empty"><td colspan="3">无涨停</td></tr>`;
    const downRows = downs.length
      ? downs
          .map((row) => {
            return `<tr class="is-row is-clickable" data-code="${esc(row.code || "")}" data-name="${esc(
              row.name || row.code || ""
            )}">
              <td><span class="market-stock-name">${esc(row.name || "")}</span><span class="market-stock-code">${esc(
                row.code || ""
              )}</span></td>
              <td class="num" data-tone="down">${esc(fmtPct(row.change_pct))}</td>
              ${reasonCell(row)}
            </tr>`;
          })
          .join("")
      : `<tr class="is-empty"><td colspan="3">无跌停</td></tr>`;
    body.innerHTML = `
      <h3 class="limit-detail-sec">涨停 ${ups.length}</h3>
      <table class="rot-table limit-table"><thead><tr><th>股票</th><th class="num">连板</th><th>原因</th></tr></thead><tbody>${upRows}</tbody></table>
      <h3 class="limit-detail-sec">跌停 ${downs.length}</h3>
      <table class="rot-table limit-table"><thead><tr><th>股票</th><th class="num">跌幅</th><th>原因</th></tr></thead><tbody>${downRows}</tbody></table>
    `;
  }

  function renderLimitDetail() {
    const title = $("limitDetailTitle");
    const hint = $("limitDetailHint");
    const body = $("limitDetailBody");
    if (!body) return;
    const code = limit.selectedL3;
    const name = limit.selectedL3Name;
    if (!code && !name) {
      if (title) title.textContent = "明细";
      if (hint) hint.textContent = "";
      body.innerHTML =
        `<p class="limit-detail-empty muted">点击矩阵中的色块，查看该行业当日涨停 / 跌停个股</p>`;
      return;
    }
    const date = limit.selectedDate || selectedLimitDay()?.date || "";
    const cached = selectedLimitDay();
    if (limitDayHasDetail(cached)) {
      paintLimitDetail(cached, code, name);
      return;
    }
    if (title) title.textContent = name || code || "明细";
    if (hint) hint.textContent = date ? `${fmtMd(date)} · 加载明细…` : "加载明细…";
    body.innerHTML = `<p class="limit-detail-empty muted">加载个股明细…</p>`;
    const req = ++limit.detailReq;
    ensureLimitDayDetail(date)
      .then((day) => {
        if (req !== limit.detailReq) return;
        if (limit.selectedL3 !== code || limit.selectedL3Name !== name) return;
        paintLimitDetail(day, code, name);
      })
      .catch((err) => {
        if (req !== limit.detailReq) return;
        body.innerHTML = `<p class="limit-detail-empty muted">${esc(
          err.message || String(err)
        )}</p>`;
      });
  }

  function renderLimitBoards() {
    renderLimitSummary(selectedLimitDay());
    renderLimitMatrix();
    renderLimitDetail();
  }

  function renderLimitAll() {
    renderSeg();
    renderLimitBoards();
    renderLimitStatus();
  }

  function applyLimitData(data) {
    const items = Array.isArray(data.items) ? data.items : [];
    limit.items = items;
    limit.updatedAt = data.updated_at || "";
    limit.note = data.note || "";
    limit.errors = Array.isArray(data.errors) ? data.errors : [];
    rebuildLimitDayMaps();
    const valid = limit.items.some((d) => d.date === limit.selectedDate);
    if (!valid) {
      limit.selectedDate = limit.items[0]?.date || "";
    }
  }

  async function ensureLimitTree() {
    if (limit.tree.length || limit.treeLoading) return;
    limit.treeLoading = true;
    limit.treeError = "";
    if (isLimitMode()) renderLimitStatus();
    try {
      const res = await fetch("/api/market/tree?lite=1", { cache: "no-store" });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "行业树加载失败");
      const data = json.data;
      limit.tree = Array.isArray(data) ? data : data?.tree || data?.items || [];
      if (!Array.isArray(limit.tree)) limit.tree = [];
    } catch (err) {
      limit.treeError = err.message || String(err);
      limit.tree = [];
    } finally {
      limit.treeLoading = false;
      if (isLimitMode()) {
        renderLimitMatrix();
        renderLimitStatus();
      }
    }
  }

  async function loadLimit(force) {
    if (limit.fetching && !force) return;
    limit.fetching = true;
    limit.started = true;
    limit.error = "";
    limit.status = "running";
    limit.message = force ? "正在重新拉取涨跌停…" : "正在分析涨跌停行业…";
    if (isLimitMode()) {
      showError("");
      renderLimitStatus();
    }
    void ensureLimitTree();
    const qs = new URLSearchParams({
      days: String(limit.days || LIMIT_DAYS_DEFAULT),
      refresh: force ? "1" : "0",
    });
    try {
      const res = await fetch(`/api/screen/speculation?${qs}`, { cache: "no-store" });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "请求失败");
      applyLimitData(json.data || {});
      limit.status = "done";
      limit.message = "";
      if (limit.errors.length) {
        limit.error = limit.errors.join("；");
      }
      if (isLimitMode()) renderLimitAll();
    } catch (err) {
      limit.status = "error";
      limit.error = err.message || String(err);
      limit.message = "";
      if (isLimitMode()) {
        showLoading(false);
        showError(limit.error);
        setLive("idle");
        renderLimitAll();
      }
    } finally {
      limit.fetching = false;
      if (isLimitMode() && limit.status === "done") renderLimitStatus();
    }
  }

  function persistLimitState() {
    try {
      sessionStorage.setItem(
        "orbit:analysis-limit",
        JSON.stringify({
          days: limit.days,
          selectedDate: limit.selectedDate || "",
          selectedL3: limit.selectedL3 || "",
          selectedL3Name: limit.selectedL3Name || "",
          selectedL1Name: limit.selectedL1Name || "",
          selectedL2Name: limit.selectedL2Name || "",
          search: limit.search || "",
        })
      );
    } catch (_) {}
  }

  function openLimitStock(row, ev) {
    const code = (row.dataset.code || "").trim();
    if (!code) return;
    const name = row.dataset.name || code;
    persistLimitState();
    const url = `/company?${new URLSearchParams({
      code,
      name,
      from: "analysis-limit",
    }).toString()}`;
    if (ev && (ev.metaKey || ev.ctrlKey)) window.open(url, "_blank");
    else window.location.href = url;
  }

  function openLimitIndustry(row, level) {
    const l1 = row.dataset.l1Code || "";
    const l2 = row.dataset.l2Code || "";
    const l3 = row.dataset.code || "";
    const qs = new URLSearchParams();
    if (l1) qs.set("l1", l1);
    if ((level === "l2" || level === "l3") && l2) qs.set("l2", l2);
    if (level === "l3" && l3) qs.set("l3", l3);
    const suffix = qs.toString();
    window.location.href = suffix ? `/market?${suffix}` : "/market";
  }

  function windowLabel(days) {
    const n = Number(days);
    if (n >= 400) return "两年";
    if (n >= 180) return "一年";
    if (n >= 90) return "近半年";
    if (n >= 40) return "近三个月";
    if (n >= 15) return "近一个月";
    return `${n}日`;
  }

  const WATCH_CHANGE_PCT = 2.0;

  function industryChrono() {
    return [...(industry.dayRows || [])].reverse();
  }

  function paintDayQuote(row, quotes, hasQuotes) {
    if (!row) return row;
    if (!hasQuotes) return row;
    const q = row.code && quotes && quotes[row.code];
    const merged = { ...row };
    if (q) {
      Object.assign(merged, q);
    }
    for (const key of ["main_net", "main_net_5d", "main_net_10d"]) {
      merged[key] = q && Object.prototype.hasOwnProperty.call(q, key) ? q[key] : null;
    }
    return merged;
  }

  function updateWaitTableHeaders(day) {
    const table = $("indWaitBody")?.closest("table");
    const ths = table?.querySelectorAll("thead th");
    if (!ths || ths.length < 9) return;
    const latest = industry.dayRows[0]?.date;
    const hist = day && day.date && day.date !== latest;
    ths[3].textContent = hist ? "当日涨跌" : "涨跌";
    ths[6].textContent = hist ? "当日" : "今日";
    ths[7].textContent = hist ? "近5日" : "5日";
    ths[8].textContent = hist ? "近10日" : "10日";
  }

  function untouchedTag(row) {
    const flow5 = row.main_net_5d;
    const flow10 = row.main_net_10d;
    const d5 = row.change_5d;
    const money =
      flow5 != null && Number(flow5) > 0 && flow10 != null && Number(flow10) > 0;
    if (money && (d5 == null || Number(d5) < WATCH_CHANGE_PCT)) {
      return { tag: "资金先行", reason: "窗口内没被点名，但5日和10日资金都在进" };
    }
    if (d5 != null && Number(d5) >= WATCH_CHANGE_PCT) {
      return { tag: "近5日跟上", reason: "窗口内没被点名，近5日已经转强" };
    }
    return { tag: "", reason: "窗口内从未达到轮动分数线" };
  }

  function industryBoardsAsOf(selectedDate) {
    const chrono = industryChrono();
    if (!chrono.length) {
      return { wait: [], ranking: [], coveredCount: 0, untouchedCount: 0 };
    }
    const date = selectedDate || chrono[chrono.length - 1]?.date || "";
    const datePos = {};
    chrono.forEach((d, i) => {
      if (d.date) datePos[d.date] = i;
    });
    const endPos = datePos[date];
    if (endPos === undefined) {
      return { wait: [], ranking: [], coveredCount: 0, untouchedCount: 0 };
    }

    const hitsMap = {};
    for (let i = 0; i <= endPos; i++) {
      const day = chrono[i];
      const risen = [...(day.first || []), ...(day.again || [])];
      for (const item of risen) {
        const code = item.code;
        if (!code) continue;
        if (!hitsMap[code]) hitsMap[code] = [];
        hitsMap[code].push(day.date);
      }
    }

    const selectedDay = chrono[endPos];
    const hasQuotes =
      selectedDay && Object.prototype.hasOwnProperty.call(selectedDay, "quotes");
    const dayQuotes = hasQuotes ? selectedDay.quotes || {} : null;
    const risenToday = new Set(
      [...(selectedDay.first || []), ...(selectedDay.again || [])]
        .map((r) => r.code)
        .filter(Boolean),
    );

    const base =
      industry.ranking && industry.ranking.length
        ? industry.ranking
        : [...(industry.untouched || [])];

    const ranking = base
      .map((row) => {
        const hitDates = hitsMap[row.code] || [];
        return paintDayQuote(
          {
            ...row,
            hits: hitDates.length,
            first_date: hitDates[0] || "",
            last_date: hitDates[hitDates.length - 1] || "",
          },
          dayQuotes,
          hasQuotes,
        );
      })
      .sort((a, b) => {
        const ah = Number(a.hits) || 0;
        const bh = Number(b.hits) || 0;
        if (bh !== ah) return bh - ah;
        const ad = String(a.last_date || "");
        const bd = String(b.last_date || "");
        if (ad !== bd) return bd.localeCompare(ad);
        return String(a.name || "").localeCompare(String(b.name || ""), "zh");
      });

    const coveredCount = ranking.filter((r) => Number(r.hits) > 0).length;

    const wait = ranking
      .filter((row) => !risenToday.has(row.code))
      .map((row) => {
        const last = row.last_date || "";
        let idleDays;
        if (last) {
          idleDays = endPos - (datePos[last] ?? endPos);
        } else {
          idleDays = endPos + 1;
        }
        const { tag, reason } = untouchedTag(row);
        const item = {
          ...row,
          idle_days: idleDays,
          tag: tag || "待涨",
        };
        if (last) {
          item.reason = `距上次上榜 ${idleDays} 个交易日（${last}）${tag ? `；${reason}` : ""}`;
        } else if (!tag) {
          item.reason = "窗口内从未上榜";
        } else {
          item.reason = reason;
        }
        return item;
      })
      .sort((a, b) => {
        const ai = Number(a.idle_days) || 0;
        const bi = Number(b.idle_days) || 0;
        if (bi !== ai) return bi - ai;
        return String(a.last_date || "").localeCompare(String(b.last_date || ""));
      });

    return { wait, ranking, coveredCount, untouchedCount: wait.length };
  }

  function renderIndustrySummary() {
    const boards = industryBoardsAsOf(industry.selectedDate);
    const coveredN = boards.coveredCount || 0;
    const leftN = boards.untouchedCount || 0;
    $("summaryBar").innerHTML = `
      <span>扫描 <b>${industry.universe || 0}</b> 个三级</span>
      <span><b class="is-up">${coveredN}</b> 已上榜</span>
      <span>待涨 <b>${leftN}</b></span>
      <span>窗口 <b>${windowLabel(industry.days)}</b></span>
    `;
    if (isIndustryMode()) {
      const meta = $("marketMeta");
      if (meta && industry.status !== "running") meta.textContent = "";
    }
  }

  function renderRotDays() {
    const rail = $("rotDayRail");
    const hint = $("rotDaysHint");
    if (hint) hint.textContent = industry.dayRows.length ? `${industry.dayRows.length} 天` : "";
    if (!rail) return;
    if (!industry.dayRows.length) {
      rail.innerHTML = `<div class="rot-empty">暂无交易日</div>`;
      return;
    }
    rail.innerHTML = industry.dayRows
      .map((day) => {
        const active = day.date === industry.selectedDate ? " is-active" : "";
        const n =
          day.risen_count ||
          ((day.first || []).length + (day.again || []).length) ||
          0;
        return `<button type="button" class="rot-day${active}" data-date="${esc(day.date)}">
          <span class="rot-day-when">
            <b>${esc(fmtMd(day.date))}</b>
            <em>${esc(weekday(day.date))}</em>
          </span>
          <span class="rot-day-n">${n}</span>
        </button>`;
      })
      .join("");
  }

  function renderIndustryHead(day) {
    const boards = industryBoardsAsOf(industry.selectedDate || day?.date);
    const waitN = boards.untouchedCount;
    const againN = risenList(day).length;
    const rankN = boards.ranking.length;
    const when = day ? `${fmtMd(day.date)} ${weekday(day.date)}` : "";
    const waitHint = $("rotWaitHint");
    const againHint = $("rotAgainHint");
    const rankHint = $("indRankHint");
    if (waitHint) waitHint.textContent = waitN ? `${waitN}` : "";
    if (againHint) againHint.textContent = day ? `${when} · ${againN}` : "";
    if (rankHint) rankHint.textContent = rankN ? `${rankN} 个` : "";
  }

  function tagTone(bucket, tag) {
    const key = String(bucket || tag || "");
    if (key === "首次" || key === "新轮到" || key === "近5日跟上" || key === "may_rotate" || key === "may_turn") return "up";
    if (key === "上涨" || key === "续涨" || key === "risen_hot") return "up";
    if (key === "待涨") return "down";
    if (key === "资金先行" || key === "watch") return "flat";
    if (key === "risen_cool") return "down";
    return "flat";
  }

  function fmtIdle(days, lastDate) {
    if (!lastDate) return "从未";
    const n = Number(days);
    if (!Number.isFinite(n)) return "—";
    return `${n}日`;
  }

  function fmtCountPair(total, limit) {
    const up = Number(total);
    const lim = Number(limit);
    if (!Number.isFinite(up) && !Number.isFinite(lim)) return "—";
    const a = Number.isFinite(up) ? up : 0;
    const b = Number.isFinite(lim) ? lim : 0;
    return `${a}(${b})`;
  }

  function fmtBreadth(up, sample) {
    const a = Number(up);
    const b = Number(sample);
    if (!Number.isFinite(a) || !Number.isFinite(b) || b <= 0) return "—";
    return `${a}/${b}`;
  }

  function breadthTone(up, sample, pct) {
    const a = Number(up);
    const b = Number(sample);
    const ratio = Number.isFinite(a) && Number.isFinite(b) && b > 0 ? a / b : Number(pct) / 100;
    if (!Number.isFinite(ratio)) return "flat";
    if (ratio >= 0.7) return "up";
    if (ratio <= 0.4) return "down";
    return "flat";
  }

  function fmtHits(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "0";
    return String(n);
  }

  function risenList(day) {
    const first = ((day && day.first) || []).map((row) => ({
      ...row,
      tag: "首次",
    }));
    const again = (day && day.again) || [];
    return first.concat(again);
  }

  function industryRows(items, kind) {
    if (!items.length) {
      const cols = kind === "wait" ? 9 : kind === "again" ? 6 : 3;
      const empty =
        kind === "rank"
          ? "还没有领涨行业"
          : kind === "wait"
            ? "没有待涨行业"
            : "这一天没有上涨行业";
      return `<tr class="is-empty"><td colspan="${cols}">${empty}</td></tr>`;
    }
    return items
      .map((n) => {
        const tag = String(n.tag || "").trim() === "续涨" ? "上涨" : String(n.tag || "").trim();
        const showTag = tag === "首次" || (kind === "wait" && tag);
        const tagHtml = showTag
          ? `<span class="rot-tag" data-tone="${tagTone(n.bucket, tag)}">${esc(tag)}</span>`
          : "";
        const tier = kind === "wait" ? "" : String(n.cap_tier || "").trim();
        const tierHtml = tier
          ? `<span class="rot-tag" data-tone="flat">${esc(tier)}</span>`
          : "";
        const sub = [n.l2_name, n.leader].filter(Boolean).join(" · ");
        const strong = n.strong_1d == null ? n.limit_up_1d : n.strong_1d;
        const extra =
          kind === "wait"
            ? `<td class="num">${esc(fmtHits(n.hits))}</td>
          <td class="num" data-tone="${n.tag === "首次" ? "up" : n.last_date ? "flat" : "down"}">${
              n.tag === "首次" ? "当天" : esc(fmtIdle(n.idle_days, n.last_date))
            }</td>
          <td class="num" data-tone="${tone(n.change_1d)}">${fmtPct(n.change_1d)}</td>
          <td class="num" data-tone="up">${esc(fmtCountPair(n.up_1d, n.limit_up_1d))}</td>
          <td class="num" data-tone="down">${esc(fmtCountPair(n.down_1d, n.limit_down_1d))}</td>
          <td class="num" data-tone="${tone(n.main_net)}">${fmtYi(n.main_net)}</td>
          <td class="num" data-tone="${tone(n.main_net_5d)}">${fmtYi(n.main_net_5d)}</td>
          <td class="num" data-tone="${tone(n.main_net_10d)}">${fmtYi(n.main_net_10d)}</td>`
            : kind === "rank"
              ? `<td class="num" data-tone="${Number(n.hits) > 0 ? "up" : "flat"}">${esc(fmtHits(n.hits))}</td>
          <td class="num">${esc(n.last_date ? fmtMd(n.last_date) : "从未")}</td>`
              : `<td class="num">${esc(fmtHits(n.hits))}</td>
          <td class="num" data-tone="${scoreTone(n.score)}">${fmtScore(n.score)}</td>
          <td class="num" data-tone="${tone(n.change_1d)}">${fmtPct(n.change_1d)}</td>
          <td class="num" data-tone="${breadthTone(n.up_1d, n.sample_count, n.breadth)}" title="${esc(
            n.breadth == null ? "上涨家数/样本" : `上涨 ${fmtBreadth(n.up_1d, n.sample_count)} · ${Number(n.breadth).toFixed(0)}%`
          )}">${esc(fmtBreadth(n.up_1d, n.sample_count))}</td>
          <td class="num" data-tone="${Number(strong) > 0 ? "up" : "flat"}">${strong == null ? "—" : esc(strong)}</td>`;
        return `<tr class="is-row" data-code="${esc(n.code || "")}" data-l1="${esc(n.l1_code || "")}" data-l2="${esc(n.l2_code || "")}" title="${esc(n.reason || "")}">
          <td>
            <div class="rot-name"><strong>${esc(n.name || n.code || "—")}</strong>${tagHtml}${tierHtml}</div>
            <div class="rot-sub">${esc(sub)}</div>
          </td>
          ${extra}
        </tr>`;
      })
      .join("");
  }

  function renderIndustry() {
    const day = selectedIndustryDay();
    const boards = industryBoardsAsOf(industry.selectedDate || day?.date);
    const wait = boards.wait;
    const again = risenList(day);
    const ranking = boards.ranking;
    updateWaitTableHeaders(day);
    const waitBody = $("indWaitBody");
    const againBody = $("indAgainBody");
    const rankBody = $("indRankBody");
    if (waitBody) waitBody.innerHTML = industryRows(wait, "wait");
    if (againBody) againBody.innerHTML = industryRows(again, "again");
    if (rankBody) rankBody.innerHTML = industryRows(ranking, "rank");
  }

  function renderAll() {
    renderSeg();
    renderIndustrySummary();
    renderRotDays();
    renderIndustryHead(selectedIndustryDay());
    renderIndustry();
  }

  /* ---------- 个股分析：区间回测（参照涨跌停左右分栏） ---------- */

  function localIso(date) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function syncSharesDateInputs() {
    const now = new Date();
    const today = localIso(now);
    const twoMonthsAgoDate = new Date(now);
    twoMonthsAgoDate.setMonth(twoMonthsAgoDate.getMonth() - 2);
    const twoMonthsAgo = localIso(twoMonthsAgoDate);
    const startEl = $("shareStartDate");
    const endEl = $("shareEndDate");
    if (startEl && shares.start) startEl.value = shares.start;
    else if (startEl && !startEl.value) startEl.value = twoMonthsAgo;
    if (endEl && shares.end) endEl.value = shares.end;
    else if (endEl && !endEl.value) endEl.value = today;
  }

  function fmtGainPct(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "—";
    const pct = n * 100;
    const sign = pct > 0 ? "+" : pct < 0 ? "-" : "";
    return `${sign}${Math.abs(pct).toFixed(1)}%`;
  }

  function isNearSignal(row) {
    const signals = Array.isArray(row.macd_signals) ? row.macd_signals : [];
    const primary = String(row.macd_signal || "");
    return signals.includes("即将水下金叉") || primary === "即将水下金叉";
  }

  function isUnderCross(row) {
    const signals = Array.isArray(row.macd_signals) ? row.macd_signals : [];
    const primary = String(row.macd_signal || "");
    return signals.includes("水下金叉") || primary === "水下金叉";
  }

  function shareSortNumber(value) {
    if (value == null || value === "") return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  function compareShareSortValues(a, b) {
    const av = shareSortNumber(a);
    const bv = shareSortNumber(b);
    if (av == null && bv == null) return 0;
    if (av == null) return 1;
    if (bv == null) return -1;
    return bv - av;
  }

  function sortShareItems(items) {
    const mode = shares.sort || "default";
    if (mode === "default") return items || [];
    const list = [...(items || [])];
    if (mode === "rank_desc") {
      list.sort((a, b) => {
        const diff = compareShareSortValues(a.rank_score, b.rank_score);
        if (diff) return diff;
        return String(a.code || "").localeCompare(String(b.code || ""));
      });
      return list;
    }
    if (mode !== "max_close_gain_desc" && mode !== "max_close_drop_desc") return items || [];
    list.sort((a, b) => {
      let diff = 0;
      if (mode === "max_close_gain_desc") {
        diff = compareShareSortValues(a.max_close_gain, b.max_close_gain);
      } else if (mode === "max_close_drop_desc") {
        const aDrop = shareSortNumber(a.max_close_drop);
        const bDrop = shareSortNumber(b.max_close_drop);
        diff = compareShareSortValues(
          aDrop == null ? null : Math.abs(aDrop),
          bDrop == null ? null : Math.abs(bDrop)
        );
      }
      if (diff) return diff;
      return String(a.code || "").localeCompare(String(b.code || ""));
    });
    return list;
  }

  function partitionShareItems(items) {
    const near = [];
    const under = [];
    for (const row of sortShareItems(items)) {
      if (!row || !row.code) continue;
      if (isNearSignal(row)) near.push(row);
      else if (isUnderCross(row)) under.push(row);
    }
    return { near, under };
  }

  function applySelectedSharesDay() {
    const day = shares.dayRows.find((d) => d.date === shares.selectedDate) || {};
    const parts = partitionShareItems(day.items || []);
    shares.nearItems = parts.near;
    shares.underItems = parts.under;
    shares.nearCount = parts.near.length;
    shares.underCount = parts.under.length;
  }

  function renderShareDays() {
    const list = $("shareDateList");
    if (!list) return;
    if (!shares.dayRows.length) {
      list.innerHTML = `<div class="share-date-empty">暂无交易日</div>`;
      return;
    }
    list.innerHTML = shares.dayRows
      .map((day) => {
        const active = day.date === shares.selectedDate ? " is-active" : "";
        const n = Number(day.found_count || 0);
        return `<button type="button" class="share-day${active}" data-date="${esc(day.date)}">
          <span class="share-day-when">
            <b>${esc(fmtMd(day.date))}</b>
            <em>${esc(weekday(day.date))}</em>
          </span>
          <span class="share-day-n">${n}</span>
        </button>`;
      })
      .join("");
  }

  function renderShareBoard(kind) {
    const bodyId = kind === "near" ? "shareNearBody" : "shareUnderBody";
    const items = kind === "near" ? shares.nearItems : shares.underItems;
    const title = kind === "near" ? "即将水下金叉" : "水下金叉";
    const body = $(bodyId);
    if (!body) return;

    const countEl = body.closest(".judgment-shares-row")?.querySelector(".judgment-shares-row-count");
    if (countEl) countEl.textContent = items.length;

    if (!items.length) {
      body.innerHTML = `<tr class="is-empty"><td colspan="12">今天没有${title}股票</td></tr>`;
      return;
    }

    body.innerHTML = items.map((row) => {
      const invalid = row.valid === false || row.judgment_failed === true;
      const endGain = fmtGainPct(row.end_close_gain);
      const maxGain = fmtGainPct(row.max_close_gain);
      const maxDrop = fmtGainPct(row.max_close_drop);
      const troughDate = row.trough_date ? fmtShortDate(row.trough_date) : "—";
      const troughClose = Number.isFinite(row.trough_close) ? Number(row.trough_close).toFixed(2) : "—";
      const downChg = fmtGainPct(row.down_chg);
      const upChg = fmtGainPct(row.up_chg);
      const downAccel = Number.isFinite(row.down_accel) ? Number(row.down_accel).toFixed(4) : "—";
      const upAccel = Number.isFinite(row.up_accel) ? Number(row.up_accel).toFixed(4) : "—";
      const upEdge = fmtGainPct(row.up_edge);
      const upMad = fmtGainPct(row.up_mean_abs_dif);
      const pxLabel = row.extrema_closer === "peak" ? "近峰" : row.extrema_closer === "trough" ? "近谷" : "—";
      const pxPeak = row.extrema_peak_date
        ? `${fmtShortDate(row.extrema_peak_date)} @ ${Number.isFinite(row.extrema_peak_price) ? Number(row.extrema_peak_price).toFixed(2) : "—"}`
        : "—";
      const pxTrough = row.extrema_trough_date
        ? `${fmtShortDate(row.extrema_trough_date)} @ ${Number.isFinite(row.extrema_trough_price) ? Number(row.extrema_trough_price).toFixed(2) : "—"}`
        : "—";
      const pxGap = fmtGainPct(row.extrema_gap_pct);
      const pxSpan = fmtGainPct(row.extrema_span_pct);
      const pxTone = row.extrema_closer === "trough" ? "up" : row.extrema_closer === "peak" ? "down" : "";
      const boardBeg = row.board_beg ? fmtShortDate(row.board_beg) : "";
      const boardEnd = row.board_end ? fmtShortDate(row.board_end) : "";
      const boardSpan = boardBeg && boardEnd ? `${boardBeg} → ${boardEnd}` : "—";
      const limitUp = Number.isFinite(row.limit_up_count) ? String(row.limit_up_count) : "—";
      const broken = Number.isFinite(row.broken_count) ? String(row.broken_count) : "—";
      const closeRank = Number.isFinite(row.close_rank) ? String(row.close_rank) : "—";
      const closeRankN = Number.isFinite(row.close_rank_n) && row.close_rank_n > 0
        ? String(row.close_rank_n)
        : (Number.isFinite(row.close_rank_bars) ? String(row.close_rank_bars) : "480");
      const endLabel = row.end_date ? fmtShortDate(row.end_date) : "—";
      const asofLabel = row.asof_end_date ? fmtShortDate(row.asof_end_date) : "—";
      const asofMaxGain = fmtGainPct(row.asof_max_close_gain);
      const asofMaxDrop = fmtGainPct(row.asof_max_close_drop);
      const asofEndGain = fmtGainPct(row.asof_end_close_gain);
      const gainCell = invalid
        ? `<span data-tone="down">无效</span><br><span class="muted">金叉未成立</span>`
        : `<span data-tone="${tone(row.max_close_gain)}">涨 ${maxGain}（${esc(row.max_close_date ? fmtShortDate(row.max_close_date) : "—")}）</span><br>
          <span data-tone="${tone(row.max_close_drop)}">跌 ${maxDrop}（${esc(row.max_close_drop_date ? fmtShortDate(row.max_close_drop_date) : "—")}）</span><br>
          <span class="muted">截止 ${endGain}（${esc(endLabel)}）</span>`;
      const finalCell = invalid
        ? `<span class="muted">—</span>`
        : `<span data-tone="${tone(row.asof_max_close_gain)}">涨 ${asofMaxGain}（${esc(row.asof_max_close_date ? fmtShortDate(row.asof_max_close_date) : "—")}）</span><br>
          <span data-tone="${tone(row.asof_max_close_drop)}">跌 ${asofMaxDrop}（${esc(row.asof_max_close_drop_date ? fmtShortDate(row.asof_max_close_drop_date) : "—")}）</span><br>
          <span class="muted">截止 ${asofEndGain}（${esc(asofLabel)}）</span>`;
      return `<tr class="is-row is-clickable${invalid ? " is-invalid" : ""}" data-code="${esc(row.code)}" data-name="${esc(row.name || row.code)}" title="${esc(row.name || row.code)} 点击查看公司详情">
        <td>
          <div class="share-name"><strong>${esc(row.name || row.code)}</strong></div>
          <div class="share-code">${esc(row.code)}</div>
        </td>
        <td class="num" data-tone="${scoreTone(row.rank_score)}"><strong>${fmtRank(row.rank_score)}</strong></td>
        <td class="share-kv">
          <span data-tone="${pxTone}"><strong>${esc(pxLabel)}</strong></span><br>
          <span class="muted">峰 ${esc(pxPeak)}</span><br>
          <span class="muted">谷 ${esc(pxTrough)}</span><br>
          <span class="muted">差 ${esc(pxGap)} · 距 ${esc(pxSpan)}</span>
        </td>
        <td class="num">
          <span>涨停 ${esc(limitUp)}</span><br>
          <span class="muted">炸板 ${esc(broken)}</span><br>
          <span class="muted">${esc(boardSpan)}</span>
        </td>
        <td class="num">
          <strong>${esc(closeRank)}</strong><br>
          <span class="muted">/ ${esc(closeRankN)}</span>
        </td>
        <td>
          <div class="share-kv">${esc(row.beg || "—")} → ${esc(row.end || "—")}</div>
          <div class="share-kv muted">${Number(row.count || 0)} 日</div>
        </td>
        <td class="share-kv">${troughDate}<br>${troughClose}</td>
        <td class="num">
          <span data-tone="${tone(row.down_chg)}">${esc(downChg)}</span><br>
          <span class="muted" data-tone="${tone(row.down_accel)}">加速 ${esc(downAccel)}</span>
        </td>
        <td class="num">
          <span data-tone="${tone(row.up_chg)}">${esc(upChg)}</span><br>
          <span class="muted" data-tone="${tone(row.up_accel)}">加速 ${esc(upAccel)}</span>
        </td>
        <td class="num">
          <span data-tone="${tone(row.up_edge)}">edge ${esc(upEdge)}</span><br>
          <span class="muted">|dif| ${esc(upMad)}</span>
        </td>
        <td class="share-kv">${gainCell}</td>
        <td class="share-kv">${finalCell}</td>
      </tr>`;
    }).join("");
  }

  function renderShareBoards() {
    renderShareBoard("near");
    renderShareBoard("under");
  }

  function renderShareStatus() {
    const box = $("shareErrorBox");
    const loading = $("shareLoading");
    if (box) {
      if (shares.error) {
        box.textContent = shares.error;
        box.classList.remove("hidden");
      } else {
        box.classList.add("hidden");
        box.textContent = "";
      }
    }
    if (loading) {
      if (shares.status === "running") {
        loading.textContent = shares.message || "正在分析…";
        loading.classList.remove("hidden");
      } else {
        loading.classList.add("hidden");
      }
    }
    // 顶栏 liveDot / marketMeta 仅在 MACD 模式下由本函数接管
    if (isSharesMode()) {
      if (shares.status === "running") {
        setLive("busy");
      } else if (shares.status === "done") {
        setLive("live");
      } else if (shares.status === "error") {
        setLive("idle");
      } else {
        setLive(shares.started ? "live" : "idle");
      }
      const meta = $("marketMeta");
      if (meta) meta.textContent = shares.message || "";
    }
    if (shares.note) {
      const hint = $("sharesHint");
      if (hint) hint.textContent = shares.note;
    }
  }

  function stopSharesPoll() {
    if (shares.pollTimer) {
      clearTimeout(shares.pollTimer);
      shares.pollTimer = 0;
    }
  }

  function scheduleSharesPoll() {
    stopSharesPoll();
    shares.pollTimer = setTimeout(() => loadShares(false), POLL_MS);
  }

  async function loadShares(force) {
    // 非强制轮询：已有请求在飞则跳过；强制重跑始终发出并作废旧响应
    if (!force && shares.fetching) return;
    const gen = force ? ++shares.reqGen : shares.reqGen;
    shares.fetching = true;
    shares.started = true;
    shares.error = "";
    if (!boxHidden($("shareErrorBox"))) $("shareErrorBox").classList.add("hidden");

    const qs = new URLSearchParams();
    qs.set("start", shares.start);
    if (shares.end) qs.set("end", shares.end);
    qs.set("fast", String(shares.fast));
    qs.set("slow", String(shares.slow));
    qs.set("signal", String(shares.signal));
    qs.set("cross_type", "under");
    qs.set("refresh", force ? "1" : "0");

    try {
      const res = await fetch(`/api/screen/macd/range?${qs}`, { cache: "no-store" });
      const json = await res.json();
      if (gen !== shares.reqGen) return;
      if (!json.ok) {
        throw new Error(json.error || "请求失败");
      }
      applySharesPayload(json.data || {});
      if (shares.status === "running" && isSharesMode()) scheduleSharesPoll();
      else stopSharesPoll();
    } catch (err) {
      if (gen !== shares.reqGen) return;
      shares.error = err.message || String(err);
      shares.status = "error";
      if (isSharesMode()) renderShareStatus();
      stopSharesPoll();
    } finally {
      if (gen === shares.reqGen) shares.fetching = false;
    }
  }

  function boxHidden(el) {
    return el && el.classList.contains("hidden");
  }

  function applySharesPayload(payload) {
    shares.status = payload.status || "idle";
    if (payload.status === "done" && payload.data) {
      shares.error = "";
      shares.message = "";
      applySharesData(payload.data);
      if (isSharesMode()) {
        renderShareStatus();
        renderShareDays();
        renderShareBoards();
      }
      return;
    }
    if (payload.status === "error") {
      shares.error = payload.error || "分析失败";
      shares.message = "";
      if (isSharesMode()) renderShareStatus();
      return;
    }
    if (payload.status === "running") {
      if (payload.data) applySharesData(payload.data);
      const progress = payload.progress || {};
      const done = Number(progress.done || 0);
      const total = Number(progress.total || 0);
      const hit = (payload.data && payload.data.result_count) || 0;
      shares.message = (progress.phase === "gains"
        ? "正在计算事后最大涨幅…"
        : total
          ? `已分析 ${done}/${total}，命中 ${hit}`
          : "正在准备区间回测…");
      shares.error = "";
      if (!isSharesMode()) return;
      const partial = (shares.dayRows || []).length > 0;
      renderShareStatus();
      if (partial) setLive("live");
      else setLive("busy");
      renderShareDays();
      renderShareBoards();
      if (isSharesMode()) scheduleSharesPoll();
    }
  }

  function applySharesData(data) {
    const dayRows = data.days || [];
    shares.dayRows = dayRows;
    const allItems = [];
    for (const day of dayRows) {
      for (const item of day.items || []) {
        item._signal_day = day.date;
        allItems.push(item);
      }
    }
    // 后期涨跌字段已由接口回填到每行；先按当前排序，再按信号类别分区。
    const parts = partitionShareItems(allItems);
    shares.nearItems = parts.near;
    shares.underItems = parts.under;
    shares.nearCount = parts.near.length;
    shares.underCount = parts.under.length;
    shares.note = data.note || "";
    shares.updatedAt = data.updated_at || "";

    // 保留用户已选日期；仅当无有效选中时给默认值（区间为升序返回）。
    const valid = shares.dayRows.some((d) => d.date === shares.selectedDate);
    if (!valid) {
      const lastDate = shares.dayRows[shares.dayRows.length - 1]?.date || "";
      let chosen = "";
      // 优先选最近一个「非最新交易日」的有命中日期，保证事后涨幅有统计窗口（否则当天信号涨幅必为 0）。
      for (let i = shares.dayRows.length - 1; i >= 0; i--) {
        const d = shares.dayRows[i];
        if (Number(d.found_count || 0) > 0 && d.date !== lastDate) {
          chosen = d.date;
          break;
        }
      }
      if (!chosen) {
        for (let i = shares.dayRows.length - 1; i >= 0; i--) {
          const d = shares.dayRows[i];
          if (Number(d.found_count || 0) > 0) {
            chosen = d.date;
            break;
          }
        }
      }
      if (!chosen) {
        chosen = lastDate;
      }
      shares.selectedDate = chosen;
    }

    applySelectedSharesDay();
  }

  /* ---------- 个股分析 end ---------- */

  /* ---------- SAR：区间回测（多头翻多 / 即将翻多） ---------- */

  function syncSarDateInputs() {
    const now = new Date();
    const today = localIso(now);
    const twoMonthsAgoDate = new Date(now);
    twoMonthsAgoDate.setMonth(twoMonthsAgoDate.getMonth() - 2);
    const twoMonthsAgo = localIso(twoMonthsAgoDate);
    const startEl = $("sarStartDate");
    const endEl = $("sarEndDate");
    if (startEl && sar.start) startEl.value = sar.start;
    else if (startEl && !startEl.value) startEl.value = twoMonthsAgo;
    if (endEl && sar.end) endEl.value = sar.end;
    else if (endEl && !endEl.value) endEl.value = today;
  }

  function isSarNearSignal(row) {
    const signals = Array.isArray(row.sar_signals) ? row.sar_signals : [];
    const primary = String(row.sar_signal || "");
    return signals.includes("即将翻多") || primary === "即将翻多";
  }

  function isSarFlipSignal(row) {
    const signals = Array.isArray(row.sar_signals) ? row.sar_signals : [];
    const primary = String(row.sar_signal || "");
    return signals.includes("翻多") || primary === "翻多";
  }

  function sortSarItems(items) {
    const mode = sar.sort || "default";
    if (mode === "default") return items || [];
    const list = [...(items || [])];
    if (mode === "rank_desc") {
      list.sort((a, b) => {
        const diff = compareShareSortValues(a.rank_score, b.rank_score);
        if (diff) return diff;
        return String(a.code || "").localeCompare(String(b.code || ""));
      });
      return list;
    }
    if (mode !== "max_close_gain_desc" && mode !== "max_close_drop_desc") return items || [];
    list.sort((a, b) => {
      let diff = 0;
      if (mode === "max_close_gain_desc") {
        diff = compareShareSortValues(a.max_close_gain, b.max_close_gain);
      } else if (mode === "max_close_drop_desc") {
        const aDrop = shareSortNumber(a.max_close_drop);
        const bDrop = shareSortNumber(b.max_close_drop);
        diff = compareShareSortValues(
          aDrop == null ? null : Math.abs(aDrop),
          bDrop == null ? null : Math.abs(bDrop)
        );
      }
      if (diff) return diff;
      return String(a.code || "").localeCompare(String(b.code || ""));
    });
    return list;
  }

  function partitionSarItems(items) {
    const near = [];
    const flip = [];
    for (const row of sortSarItems(items)) {
      if (!row || !row.code) continue;
      if (isSarNearSignal(row)) near.push(row);
      else if (isSarFlipSignal(row)) flip.push(row);
    }
    return { near, flip };
  }

  function applySelectedSarDay() {
    const day = sar.dayRows.find((d) => d.date === sar.selectedDate) || {};
    const parts = partitionSarItems(day.items || []);
    sar.nearItems = parts.near;
    sar.flipItems = parts.flip;
    sar.nearCount = parts.near.length;
    sar.flipCount = parts.flip.length;
  }

  function renderSarDays() {
    const list = $("sarDateList");
    if (!list) return;
    if (!sar.dayRows.length) {
      list.innerHTML = `<div class="share-date-empty">暂无交易日</div>`;
      return;
    }
    list.innerHTML = sar.dayRows
      .map((day) => {
        const active = day.date === sar.selectedDate ? " is-active" : "";
        const n = Number(day.found_count || 0);
        return `<button type="button" class="share-day${active}" data-date="${esc(day.date)}">
          <span class="share-day-when">
            <b>${esc(fmtMd(day.date))}</b>
            <em>${esc(weekday(day.date))}</em>
          </span>
          <span class="share-day-n">${n}</span>
        </button>`;
      })
      .join("");
  }

  function renderSarBoard(kind) {
    const bodyId = kind === "near" ? "sarNearBody" : "sarFlipBody";
    const items = kind === "near" ? sar.nearItems : sar.flipItems;
    const title = kind === "near" ? "即将翻多" : "翻多";
    const body = $(bodyId);
    if (!body) return;

    const countEl = body.closest(".judgment-shares-row")?.querySelector(".judgment-shares-row-count");
    if (countEl) countEl.textContent = items.length;

    if (!items.length) {
      body.innerHTML = `<tr class="is-empty"><td colspan="12">今天没有${title}股票</td></tr>`;
      return;
    }

    body.innerHTML = items.map((row) => {
      const invalid = row.valid === false || row.judgment_failed === true;
      const endGain = fmtGainPct(row.end_close_gain);
      const maxGain = fmtGainPct(row.max_close_gain);
      const maxDrop = fmtGainPct(row.max_close_drop);
      const troughDate = row.trough_date ? fmtShortDate(row.trough_date) : "—";
      const troughClose = Number.isFinite(row.trough_close) ? Number(row.trough_close).toFixed(2) : "—";
      const downChg = fmtGainPct(row.down_chg);
      const upChg = fmtGainPct(row.up_chg);
      const downAccel = Number.isFinite(row.down_accel) ? Number(row.down_accel).toFixed(4) : "—";
      const upAccel = Number.isFinite(row.up_accel) ? Number(row.up_accel).toFixed(4) : "—";
      const upEdge = fmtGainPct(row.up_edge);
      const upMad = fmtGainPct(row.up_mean_abs_dif);
      const pxLabel = row.extrema_closer === "peak" ? "近峰" : row.extrema_closer === "trough" ? "近谷" : "—";
      const pxPeak = row.extrema_peak_date
        ? `${fmtShortDate(row.extrema_peak_date)} @ ${Number.isFinite(row.extrema_peak_price) ? Number(row.extrema_peak_price).toFixed(2) : "—"}`
        : "—";
      const pxTrough = row.extrema_trough_date
        ? `${fmtShortDate(row.extrema_trough_date)} @ ${Number.isFinite(row.extrema_trough_price) ? Number(row.extrema_trough_price).toFixed(2) : "—"}`
        : "—";
      const pxGap = fmtGainPct(row.extrema_gap_pct);
      const pxSpan = fmtGainPct(row.extrema_span_pct);
      const pxTone = row.extrema_closer === "trough" ? "up" : row.extrema_closer === "peak" ? "down" : "";
      const boardBeg = row.board_beg ? fmtShortDate(row.board_beg) : "";
      const boardEnd = row.board_end ? fmtShortDate(row.board_end) : "";
      const boardSpan = boardBeg && boardEnd ? `${boardBeg} → ${boardEnd}` : "—";
      const limitUp = Number.isFinite(row.limit_up_count) ? String(row.limit_up_count) : "—";
      const broken = Number.isFinite(row.broken_count) ? String(row.broken_count) : "—";
      const closeRank = Number.isFinite(row.close_rank) ? String(row.close_rank) : "—";
      const closeRankN = Number.isFinite(row.close_rank_n) && row.close_rank_n > 0
        ? String(row.close_rank_n)
        : (Number.isFinite(row.close_rank_bars) ? String(row.close_rank_bars) : "480");
      const endLabel = row.end_date ? fmtShortDate(row.end_date) : "—";
      const asofLabel = row.asof_end_date ? fmtShortDate(row.asof_end_date) : "—";
      const asofMaxGain = fmtGainPct(row.asof_max_close_gain);
      const asofMaxDrop = fmtGainPct(row.asof_max_close_drop);
      const asofEndGain = fmtGainPct(row.asof_end_close_gain);
      const gainCell = invalid
        ? `<span data-tone="down">无效</span><br><span class="muted">翻转未成立</span>`
        : `<span data-tone="${tone(row.max_close_gain)}">涨 ${maxGain}（${esc(row.max_close_date ? fmtShortDate(row.max_close_date) : "—")}）</span><br>
          <span data-tone="${tone(row.max_close_drop)}">跌 ${maxDrop}（${esc(row.max_close_drop_date ? fmtShortDate(row.max_close_drop_date) : "—")}）</span><br>
          <span class="muted">截止 ${endGain}（${esc(endLabel)}）</span>`;
      const finalCell = invalid
        ? `<span class="muted">—</span>`
        : `<span data-tone="${tone(row.asof_max_close_gain)}">涨 ${asofMaxGain}（${esc(row.asof_max_close_date ? fmtShortDate(row.asof_max_close_date) : "—")}）</span><br>
          <span data-tone="${tone(row.asof_max_close_drop)}">跌 ${asofMaxDrop}（${esc(row.asof_max_close_drop_date ? fmtShortDate(row.asof_max_close_drop_date) : "—")}）</span><br>
          <span class="muted">截止 ${asofEndGain}（${esc(asofLabel)}）</span>`;
      return `<tr class="is-row is-clickable${invalid ? " is-invalid" : ""}" data-code="${esc(row.code)}" data-name="${esc(row.name || row.code)}" title="${esc(row.name || row.code)} 点击查看公司详情">
        <td>
          <div class="share-name"><strong>${esc(row.name || row.code)}</strong></div>
          <div class="share-code">${esc(row.code)}</div>
        </td>
        <td class="num" data-tone="${scoreTone(row.rank_score)}"><strong>${fmtRank(row.rank_score)}</strong></td>
        <td class="share-kv">
          <span data-tone="${pxTone}"><strong>${esc(pxLabel)}</strong></span><br>
          <span class="muted">峰 ${esc(pxPeak)}</span><br>
          <span class="muted">谷 ${esc(pxTrough)}</span><br>
          <span class="muted">差 ${esc(pxGap)} · 距 ${esc(pxSpan)}</span>
        </td>
        <td class="num">
          <span>涨停 ${esc(limitUp)}</span><br>
          <span class="muted">炸板 ${esc(broken)}</span><br>
          <span class="muted">${esc(boardSpan)}</span>
        </td>
        <td class="num">
          <strong>${esc(closeRank)}</strong><br>
          <span class="muted">/ ${esc(closeRankN)}</span>
        </td>
        <td>
          <div class="share-kv">${esc(row.beg || "—")} → ${esc(row.end || "—")}</div>
          <div class="share-kv muted">${Number(row.count || 0)} 日</div>
        </td>
        <td class="share-kv">${troughDate}<br>${troughClose}</td>
        <td class="num">
          <span data-tone="${tone(row.down_chg)}">${esc(downChg)}</span><br>
          <span class="muted" data-tone="${tone(row.down_accel)}">加速 ${esc(downAccel)}</span>
        </td>
        <td class="num">
          <span data-tone="${tone(row.up_chg)}">${esc(upChg)}</span><br>
          <span class="muted" data-tone="${tone(row.up_accel)}">加速 ${esc(upAccel)}</span>
        </td>
        <td class="num">
          <span data-tone="${tone(row.up_edge)}">edge ${esc(upEdge)}</span><br>
          <span class="muted">|dif| ${esc(upMad)}</span>
        </td>
        <td class="share-kv">${gainCell}</td>
        <td class="share-kv">${finalCell}</td>
      </tr>`;
    }).join("");
  }

  function renderSarBoards() {
    renderSarBoard("near");
    renderSarBoard("flip");
  }

  function renderSarStatus() {
    const box = $("sarErrorBox");
    const loading = $("sarLoading");
    if (box) {
      if (sar.error) {
        box.textContent = sar.error;
        box.classList.remove("hidden");
      } else {
        box.classList.add("hidden");
        box.textContent = "";
      }
    }
    if (loading) {
      if (sar.status === "running") {
        loading.textContent = sar.message || "正在分析…";
        loading.classList.remove("hidden");
      } else {
        loading.classList.add("hidden");
      }
    }
    if (isSarMode()) {
      if (sar.status === "running") {
        setLive("busy");
      } else if (sar.status === "done") {
        setLive("live");
      } else if (sar.status === "error") {
        setLive("idle");
      } else {
        setLive(sar.started ? "live" : "idle");
      }
      const meta = $("marketMeta");
      if (meta) meta.textContent = sar.message || "";
    }
    if (sar.note) {
      const hint = $("sarHint");
      if (hint) hint.textContent = sar.note;
    }
  }

  function stopSarPoll() {
    if (sar.pollTimer) {
      clearTimeout(sar.pollTimer);
      sar.pollTimer = 0;
    }
  }

  function scheduleSarPoll() {
    stopSarPoll();
    sar.pollTimer = setTimeout(() => loadSar(false), POLL_MS);
  }

  async function loadSar(force) {
    if (!force && sar.fetching) return;
    const gen = force ? ++sar.reqGen : sar.reqGen;
    sar.fetching = true;
    sar.started = true;
    sar.error = "";
    if (!boxHidden($("sarErrorBox"))) $("sarErrorBox").classList.add("hidden");

    const qs = new URLSearchParams();
    qs.set("start", sar.start);
    if (sar.end) qs.set("end", sar.end);
    qs.set("acceleration", String(sar.acceleration));
    qs.set("maximum", String(sar.maximum));
    qs.set("signal_type", "long");
    qs.set("refresh", force ? "1" : "0");

    try {
      const res = await fetch(`/api/screen/sar/range?${qs}`, { cache: "no-store" });
      const json = await res.json();
      if (gen !== sar.reqGen) return;
      if (!json.ok) {
        throw new Error(json.error || "请求失败");
      }
      applySarPayload(json.data || {});
      if (sar.status === "running" && isSarMode()) scheduleSarPoll();
      else stopSarPoll();
    } catch (err) {
      if (gen !== sar.reqGen) return;
      sar.error = err.message || String(err);
      sar.status = "error";
      if (isSarMode()) renderSarStatus();
      stopSarPoll();
    } finally {
      if (gen === sar.reqGen) sar.fetching = false;
    }
  }

  function applySarPayload(payload) {
    sar.status = payload.status || "idle";
    if (payload.status === "done" && payload.data) {
      sar.error = "";
      sar.message = "";
      applySarData(payload.data);
      if (isSarMode()) {
        renderSarStatus();
        renderSarDays();
        renderSarBoards();
      }
      return;
    }
    if (payload.status === "error") {
      sar.error = payload.error || "分析失败";
      sar.message = "";
      if (isSarMode()) renderSarStatus();
      return;
    }
    if (payload.status === "running") {
      if (payload.data) applySarData(payload.data);
      const progress = payload.progress || {};
      const done = Number(progress.done || 0);
      const total = Number(progress.total || 0);
      const hit = (payload.data && payload.data.result_count) || 0;
      sar.message = (progress.phase === "gains"
        ? "正在计算事后最大涨幅…"
        : total
          ? `已分析 ${done}/${total}，命中 ${hit}`
          : "正在准备区间回测…");
      sar.error = "";
      if (!isSarMode()) return;
      const partial = (sar.dayRows || []).length > 0;
      renderSarStatus();
      if (partial) setLive("live");
      else setLive("busy");
      renderSarDays();
      renderSarBoards();
      if (isSarMode()) scheduleSarPoll();
    }
  }

  function applySarData(data) {
    const dayRows = data.days || [];
    sar.dayRows = dayRows;
    const allItems = [];
    for (const day of dayRows) {
      for (const item of day.items || []) {
        item._signal_day = day.date;
        allItems.push(item);
      }
    }
    const parts = partitionSarItems(allItems);
    sar.nearItems = parts.near;
    sar.flipItems = parts.flip;
    sar.nearCount = parts.near.length;
    sar.flipCount = parts.flip.length;
    sar.note = data.note || "";
    sar.updatedAt = data.updated_at || "";

    const valid = sar.dayRows.some((d) => d.date === sar.selectedDate);
    if (!valid) {
      const lastDate = sar.dayRows[sar.dayRows.length - 1]?.date || "";
      let chosen = "";
      for (let i = sar.dayRows.length - 1; i >= 0; i--) {
        const d = sar.dayRows[i];
        if (Number(d.found_count || 0) > 0 && d.date !== lastDate) {
          chosen = d.date;
          break;
        }
      }
      if (!chosen) {
        for (let i = sar.dayRows.length - 1; i >= 0; i--) {
          const d = sar.dayRows[i];
          if (Number(d.found_count || 0) > 0) {
            chosen = d.date;
            break;
          }
        }
      }
      if (!chosen) {
        chosen = lastDate;
      }
      sar.selectedDate = chosen;
    }

    applySelectedSarDay();
  }

  function startSarAnalysis(force) {
    syncSarDateInputs();
    const startEl = $("sarStartDate");
    const endEl = $("sarEndDate");
    const afEl = $("sarAfSelect");
    sar.start = (startEl && startEl.value) || sar.start;
    sar.end = (endEl && endEl.value) || "";
    applySarAfPreset((afEl && afEl.value) || sar.afKey);
    if (!sar.start) {
      sar.error = "请选择起始日";
      renderSarStatus();
      return;
    }
    stopSarPoll();
    sar.error = "";
    if (force) {
      sar.dayRows = [];
      sar.nearItems = [];
      sar.flipItems = [];
      sar.nearCount = 0;
      sar.flipCount = 0;
      sar.selectedDate = "";
      sar.status = "running";
      sar.message = "正在强制重跑…";
      sar.note = "";
      renderSarDays();
      renderSarBoards();
    } else {
      sar.status = sar.dayRows.length ? sar.status : "running";
      sar.message = sar.dayRows.length
        ? "正在确认缓存…"
        : "正在准备区间回测…";
    }
    renderSarStatus();
    loadSar(!!force);
  }

  function restoreSarState() {
    let restore = "";
    try {
      restore = new URLSearchParams(window.location.search).get("restore") || "";
    } catch (_) {
      return false;
    }
    if (restore !== "sar") return false;
    let st = null;
    try {
      st = JSON.parse(sessionStorage.getItem("orbit:analysis-sar") || "null");
    } catch (_) {
      st = null;
    }
    if (!st || typeof st !== "object") return false;
    analysisMode = "sar";
    if (st.start) sar.start = st.start;
    if (st.end) sar.end = st.end;
    if (st.selectedDate) sar.selectedDate = st.selectedDate;
    if (st.afKey) applySarAfPreset(st.afKey);
    if (st.sort) sar.sort = st.sort;
    return true;
  }

  /* ---------- SAR end ---------- */

  /* ---------- 均线：区间回测（减速贴线 / 即将减速贴线） ---------- */

  function syncMaDateInputs() {
    const now = new Date();
    const today = localIso(now);
    const twoMonthsAgoDate = new Date(now);
    twoMonthsAgoDate.setMonth(twoMonthsAgoDate.getMonth() - 2);
    const twoMonthsAgo = localIso(twoMonthsAgoDate);
    const startEl = $("maStartDate");
    const endEl = $("maEndDate");
    if (startEl && ma.start) startEl.value = ma.start;
    else if (startEl && !startEl.value) startEl.value = twoMonthsAgo;
    if (endEl && ma.end) endEl.value = ma.end;
    else if (endEl && !endEl.value) endEl.value = today;
  }

  function isMaNearSignal(row) {
    const signals = Array.isArray(row.ma_signals)
      ? row.ma_signals
      : Array.isArray(row.macd_signals)
        ? row.macd_signals
        : [];
    const primary = String(row.ma_signal || row.macd_signal || "");
    return signals.includes("即将减速贴线") || primary === "即将减速贴线";
  }

  function isMaTouchSignal(row) {
    const signals = Array.isArray(row.ma_signals)
      ? row.ma_signals
      : Array.isArray(row.macd_signals)
        ? row.macd_signals
        : [];
    const primary = String(row.ma_signal || row.macd_signal || "");
    return signals.includes("减速贴线") || primary === "减速贴线";
  }

  function sortMaItems(items) {
    const mode = ma.sort || "default";
    if (mode === "default") return items || [];
    const list = [...(items || [])];
    if (mode !== "max_close_gain_desc" && mode !== "max_close_drop_desc") return items || [];
    list.sort((a, b) => {
      let diff = 0;
      if (mode === "max_close_gain_desc") {
        diff = compareShareSortValues(a.max_close_gain, b.max_close_gain);
      } else if (mode === "max_close_drop_desc") {
        const aDrop = shareSortNumber(a.max_close_drop);
        const bDrop = shareSortNumber(b.max_close_drop);
        diff = compareShareSortValues(
          aDrop == null ? null : Math.abs(aDrop),
          bDrop == null ? null : Math.abs(bDrop)
        );
      }
      if (diff) return diff;
      return String(a.code || "").localeCompare(String(b.code || ""));
    });
    return list;
  }

  function partitionMaItems(items) {
    const near = [];
    const touch = [];
    for (const row of sortMaItems(items)) {
      if (!row || !row.code) continue;
      if (isMaNearSignal(row)) near.push(row);
      else if (isMaTouchSignal(row)) touch.push(row);
    }
    return { near, touch };
  }

  function applySelectedMaDay() {
    const day = ma.dayRows.find((d) => d.date === ma.selectedDate) || {};
    const parts = partitionMaItems(day.items || []);
    ma.nearItems = parts.near;
    ma.touchItems = parts.touch;
    ma.nearCount = parts.near.length;
    ma.touchCount = parts.touch.length;
  }

  function renderMaDays() {
    const list = $("maDateList");
    if (!list) return;
    if (!ma.dayRows.length) {
      list.innerHTML = `<div class="share-date-empty">暂无交易日</div>`;
      return;
    }
    list.innerHTML = ma.dayRows
      .map((day) => {
        const active = day.date === ma.selectedDate ? " is-active" : "";
        const n = Number(day.found_count || 0);
        return `<button type="button" class="share-day${active}" data-date="${esc(day.date)}">
          <span class="share-day-when">
            <b>${esc(fmtMd(day.date))}</b>
            <em>${esc(weekday(day.date))}</em>
          </span>
          <span class="share-day-n">${n}</span>
        </button>`;
      })
      .join("");
  }

  function renderMaBoard(kind) {
    const bodyId = kind === "near" ? "maNearBody" : "maTouchBody";
    const items = kind === "near" ? ma.nearItems : ma.touchItems;
    const title = kind === "near" ? "即将减速贴线" : "减速贴线";
    const body = $(bodyId);
    if (!body) return;

    const countEl = body.closest(".judgment-shares-row")?.querySelector(".judgment-shares-row-count");
    if (countEl) countEl.textContent = items.length;

    if (!items.length) {
      body.innerHTML = `<tr class="is-empty"><td colspan="7">今天没有${title}股票</td></tr>`;
      return;
    }

    body.innerHTML = items.map((row) => {
      const invalid = row.valid === false || row.judgment_failed === true;
      const endGain = fmtGainPct(row.end_close_gain);
      const maxGain = fmtGainPct(row.max_close_gain);
      const maxDrop = fmtGainPct(row.max_close_drop);
      const slopeTxt = Number.isFinite(row.slope) ? Number(row.slope).toFixed(4) : "—";
      const accelTxt = Number.isFinite(row.accel) ? Number(row.accel).toFixed(4) : "—";
      const relDiffTxt = Number.isFinite(row.rel_diff)
        ? `${(Number(row.rel_diff) * 100).toFixed(2)}%`
        : "—";
      const pxLabel = row.extrema_closer === "peak" ? "近峰" : row.extrema_closer === "trough" ? "近谷" : "—";
      const pxPeak = row.extrema_peak_date
        ? `${fmtShortDate(row.extrema_peak_date)} @ ${Number.isFinite(row.extrema_peak_price) ? Number(row.extrema_peak_price).toFixed(2) : "—"}`
        : "—";
      const pxTrough = row.extrema_trough_date
        ? `${fmtShortDate(row.extrema_trough_date)} @ ${Number.isFinite(row.extrema_trough_price) ? Number(row.extrema_trough_price).toFixed(2) : "—"}`
        : "—";
      const pxGap = fmtGainPct(row.extrema_gap_pct);
      const pxSpan = fmtGainPct(row.extrema_span_pct);
      const pxTone = row.extrema_closer === "trough" ? "up" : row.extrema_closer === "peak" ? "down" : "";
      const boardBeg = row.board_beg ? fmtShortDate(row.board_beg) : "";
      const boardEnd = row.board_end ? fmtShortDate(row.board_end) : "";
      const boardSpan = boardBeg && boardEnd ? `${boardBeg} → ${boardEnd}` : "—";
      const limitUp = Number.isFinite(row.limit_up_count) ? String(row.limit_up_count) : "—";
      const broken = Number.isFinite(row.broken_count) ? String(row.broken_count) : "—";
      const closeRank = Number.isFinite(row.close_rank) ? String(row.close_rank) : "—";
      const closeRankN = Number.isFinite(row.close_rank_n) && row.close_rank_n > 0
        ? String(row.close_rank_n)
        : (Number.isFinite(row.close_rank_bars) ? String(row.close_rank_bars) : "480");
      const endLabel = row.end_date ? fmtShortDate(row.end_date) : "—";
      const asofLabel = row.asof_end_date ? fmtShortDate(row.asof_end_date) : "—";
      const asofMaxGain = fmtGainPct(row.asof_max_close_gain);
      const asofMaxDrop = fmtGainPct(row.asof_max_close_drop);
      const asofEndGain = fmtGainPct(row.asof_end_close_gain);
      const gainCell = invalid
        ? `<span data-tone="down">无效</span><br><span class="muted">贴线未成立</span>`
        : `<span data-tone="${tone(row.max_close_gain)}">涨 ${maxGain}（${esc(row.max_close_date ? fmtShortDate(row.max_close_date) : "—")}）</span><br>
          <span data-tone="${tone(row.max_close_drop)}">跌 ${maxDrop}（${esc(row.max_close_drop_date ? fmtShortDate(row.max_close_drop_date) : "—")}）</span><br>
          <span class="muted">截止 ${endGain}（${esc(endLabel)}）</span>`;
      const finalCell = invalid
        ? `<span class="muted">—</span>`
        : `<span data-tone="${tone(row.asof_max_close_gain)}">涨 ${asofMaxGain}（${esc(row.asof_max_close_date ? fmtShortDate(row.asof_max_close_date) : "—")}）</span><br>
          <span data-tone="${tone(row.asof_max_close_drop)}">跌 ${asofMaxDrop}（${esc(row.asof_max_close_drop_date ? fmtShortDate(row.asof_max_close_drop_date) : "—")}）</span><br>
          <span class="muted">截止 ${asofEndGain}（${esc(asofLabel)}）</span>`;
      return `<tr class="is-row is-clickable${invalid ? " is-invalid" : ""}" data-code="${esc(row.code)}" data-name="${esc(row.name || row.code)}" title="${esc(row.name || row.code)} 点击查看公司详情">
        <td>
          <div class="share-name"><strong>${esc(row.name || row.code)}</strong></div>
          <div class="share-code">${esc(row.code)}</div>
        </td>
        <td class="share-kv">
          <span data-tone="${pxTone}"><strong>${esc(pxLabel)}</strong></span><br>
          <span class="muted">峰 ${esc(pxPeak)}</span><br>
          <span class="muted">谷 ${esc(pxTrough)}</span><br>
          <span class="muted">差 ${esc(pxGap)} · 距 ${esc(pxSpan)}</span>
        </td>
        <td class="num">
          <span>涨停 ${esc(limitUp)}</span><br>
          <span class="muted">炸板 ${esc(broken)}</span><br>
          <span class="muted">${esc(boardSpan)}</span>
        </td>
        <td class="num">
          <strong>${esc(closeRank)}</strong><br>
          <span class="muted">/ ${esc(closeRankN)}</span>
        </td>
        <td class="num">
          <span class="share-kv">slope ${esc(slopeTxt)}</span><br>
          <span class="share-kv muted">accel ${esc(accelTxt)}</span><br>
          <span class="share-kv muted">rel ${esc(relDiffTxt)}</span>
        </td>
        <td class="share-kv">${gainCell}</td>
        <td class="share-kv">${finalCell}</td>
      </tr>`;
    }).join("");
  }

  function renderMaBoards() {
    renderMaBoard("near");
    renderMaBoard("touch");
  }

  function renderMaStatus() {
    const box = $("maErrorBox");
    const loading = $("maLoading");
    if (box) {
      if (ma.error) {
        box.textContent = ma.error;
        box.classList.remove("hidden");
      } else {
        box.classList.add("hidden");
        box.textContent = "";
      }
    }
    if (loading) {
      if (ma.status === "running") {
        loading.textContent = ma.message || "正在分析…";
        loading.classList.remove("hidden");
      } else {
        loading.classList.add("hidden");
      }
    }
    if (isMaMode()) {
      if (ma.status === "running") {
        setLive("busy");
      } else if (ma.status === "done") {
        setLive("live");
      } else if (ma.status === "error") {
        setLive("idle");
      } else {
        setLive(ma.started ? "live" : "idle");
      }
      const meta = $("marketMeta");
      if (meta) meta.textContent = ma.message || "";
    }
    if (ma.note) {
      const hint = $("maHint");
      if (hint) hint.textContent = ma.note;
    }
  }

  function stopMaPoll() {
    if (ma.pollTimer) {
      clearTimeout(ma.pollTimer);
      ma.pollTimer = 0;
    }
  }

  function scheduleMaPoll() {
    stopMaPoll();
    ma.pollTimer = setTimeout(() => loadMa(false), POLL_MS);
  }

  async function loadMa(force) {
    if (!force && ma.fetching) return;
    const gen = force ? ++ma.reqGen : ma.reqGen;
    ma.fetching = true;
    ma.started = true;
    ma.error = "";
    if (!boxHidden($("maErrorBox"))) $("maErrorBox").classList.add("hidden");

    const qs = new URLSearchParams();
    qs.set("start", ma.start);
    if (ma.end) qs.set("end", ma.end);
    qs.set("slope_period", String(ma.slopePeriod));
    qs.set("signal_type", "all");
    qs.set("refresh", force ? "1" : "0");

    try {
      const res = await fetch(`/api/screen/average-line/range?${qs}`, { cache: "no-store" });
      const json = await res.json();
      if (gen !== ma.reqGen) return;
      if (!json.ok) {
        throw new Error(json.error || "请求失败");
      }
      applyMaPayload(json.data || {});
      if (ma.status === "running" && isMaMode()) scheduleMaPoll();
      else stopMaPoll();
    } catch (err) {
      if (gen !== ma.reqGen) return;
      ma.error = err.message || String(err);
      ma.status = "error";
      if (isMaMode()) renderMaStatus();
      stopMaPoll();
    } finally {
      if (gen === ma.reqGen) ma.fetching = false;
    }
  }

  function applyMaPayload(payload) {
    ma.status = payload.status || "idle";
    if (payload.status === "done" && payload.data) {
      ma.error = "";
      ma.message = "";
      applyMaData(payload.data);
      if (isMaMode()) {
        renderMaStatus();
        renderMaDays();
        renderMaBoards();
      }
      return;
    }
    if (payload.status === "error") {
      ma.error = payload.error || "分析失败";
      ma.message = "";
      if (isMaMode()) renderMaStatus();
      return;
    }
    if (payload.status === "running") {
      if (payload.data) applyMaData(payload.data);
      const progress = payload.progress || {};
      const done = Number(progress.done || 0);
      const total = Number(progress.total || 0);
      const hit = (payload.data && payload.data.result_count) || 0;
      ma.message = (progress.phase === "gains"
        ? "正在计算事后最大涨幅…"
        : total
          ? `已分析 ${done}/${total}，命中 ${hit}`
          : "正在准备区间回测…");
      ma.error = "";
      if (!isMaMode()) return;
      const partial = (ma.dayRows || []).length > 0;
      renderMaStatus();
      if (partial) setLive("live");
      else setLive("busy");
      renderMaDays();
      renderMaBoards();
      if (isMaMode()) scheduleMaPoll();
    }
  }

  function applyMaData(data) {
    const dayRows = data.days || [];
    ma.dayRows = dayRows;
    const allItems = [];
    for (const day of dayRows) {
      for (const item of day.items || []) {
        item._signal_day = day.date;
        allItems.push(item);
      }
    }
    const parts = partitionMaItems(allItems);
    ma.nearItems = parts.near;
    ma.touchItems = parts.touch;
    ma.nearCount = parts.near.length;
    ma.touchCount = parts.touch.length;
    ma.note = data.note || "";
    ma.updatedAt = data.updated_at || "";

    const valid = ma.dayRows.some((d) => d.date === ma.selectedDate);
    if (!valid) {
      const lastDate = ma.dayRows[ma.dayRows.length - 1]?.date || "";
      let chosen = "";
      for (let i = ma.dayRows.length - 1; i >= 0; i--) {
        const d = ma.dayRows[i];
        if (Number(d.found_count || 0) > 0 && d.date !== lastDate) {
          chosen = d.date;
          break;
        }
      }
      if (!chosen) {
        for (let i = ma.dayRows.length - 1; i >= 0; i--) {
          const d = ma.dayRows[i];
          if (Number(d.found_count || 0) > 0) {
            chosen = d.date;
            break;
          }
        }
      }
      if (!chosen) {
        chosen = lastDate;
      }
      ma.selectedDate = chosen;
    }

    applySelectedMaDay();
  }

  function startMaAnalysis(force) {
    syncMaDateInputs();
    const startEl = $("maStartDate");
    const endEl = $("maEndDate");
    const slopeEl = $("maSlopeSelect");
    ma.start = (startEl && startEl.value) || ma.start;
    ma.end = (endEl && endEl.value) || "";
    applyMaSlopePreset((slopeEl && slopeEl.value) || ma.slopePeriod);
    if (!ma.start) {
      ma.error = "请选择起始日";
      renderMaStatus();
      return;
    }
    stopMaPoll();
    ma.error = "";
    if (force) {
      ma.dayRows = [];
      ma.nearItems = [];
      ma.touchItems = [];
      ma.nearCount = 0;
      ma.touchCount = 0;
      ma.selectedDate = "";
      ma.status = "running";
      ma.message = "正在强制重跑…";
      ma.note = "";
      renderMaDays();
      renderMaBoards();
    } else {
      ma.status = ma.dayRows.length ? ma.status : "running";
      ma.message = ma.dayRows.length
        ? "正在确认缓存…"
        : "正在准备区间回测…";
    }
    renderMaStatus();
    loadMa(!!force);
  }

  function restoreMaState() {
    let restore = "";
    try {
      restore = new URLSearchParams(window.location.search).get("restore") || "";
    } catch (_) {
      return false;
    }
    if (restore !== "ma") return false;
    let st = null;
    try {
      st = JSON.parse(sessionStorage.getItem("orbit:analysis-ma") || "null");
    } catch (_) {
      st = null;
    }
    if (!st || typeof st !== "object") return false;
    analysisMode = "ma";
    if (st.start) ma.start = st.start;
    if (st.end) ma.end = st.end;
    if (st.selectedDate) ma.selectedDate = st.selectedDate;
    if (st.slopePeriod != null) applyMaSlopePreset(st.slopePeriod);
    if (st.sort === "max_close_gain_desc" || st.sort === "max_close_drop_desc") {
      ma.sort = st.sort;
    }
    return true;
  }

  /* ---------- 均线 end ---------- */

  /* ---------- ADX：区间回测（多头交叉 / 即将多头交叉） ---------- */

  function syncAdxDateInputs() {
    const now = new Date();
    const today = localIso(now);
    const twoMonthsAgoDate = new Date(now);
    twoMonthsAgoDate.setMonth(twoMonthsAgoDate.getMonth() - 2);
    const twoMonthsAgo = localIso(twoMonthsAgoDate);
    const startEl = $("adxStartDate");
    const endEl = $("adxEndDate");
    if (startEl && adx.start) startEl.value = adx.start;
    else if (startEl && !startEl.value) startEl.value = twoMonthsAgo;
    if (endEl && adx.end) endEl.value = adx.end;
    else if (endEl && !endEl.value) endEl.value = today;
  }

  function isAdxNearSignal(row) {
    const signals = Array.isArray(row.adx_signals) ? row.adx_signals : [];
    const primary = String(row.adx_signal || "");
    return signals.includes("即将多头交叉") || primary === "即将多头交叉";
  }

  function isAdxCrossSignal(row) {
    const signals = Array.isArray(row.adx_signals) ? row.adx_signals : [];
    const primary = String(row.adx_signal || "");
    return signals.includes("多头交叉") || primary === "多头交叉";
  }

  function sortAdxItems(items) {
    const mode = adx.sort || "default";
    if (mode === "default") return items || [];
    const list = [...(items || [])];
    if (mode === "rank_desc") {
      list.sort((a, b) => {
        const diff = compareShareSortValues(a.rank_score, b.rank_score);
        if (diff) return diff;
        return String(a.code || "").localeCompare(String(b.code || ""));
      });
      return list;
    }
    if (mode !== "max_close_gain_desc" && mode !== "max_close_drop_desc") return items || [];
    list.sort((a, b) => {
      let diff = 0;
      if (mode === "max_close_gain_desc") {
        diff = compareShareSortValues(a.max_close_gain, b.max_close_gain);
      } else if (mode === "max_close_drop_desc") {
        const aDrop = shareSortNumber(a.max_close_drop);
        const bDrop = shareSortNumber(b.max_close_drop);
        diff = compareShareSortValues(
          aDrop == null ? null : Math.abs(aDrop),
          bDrop == null ? null : Math.abs(bDrop)
        );
      }
      if (diff) return diff;
      return String(a.code || "").localeCompare(String(b.code || ""));
    });
    return list;
  }

  function partitionAdxItems(items) {
    const near = [];
    const cross = [];
    for (const row of sortAdxItems(items)) {
      if (!row || !row.code) continue;
      if (isAdxNearSignal(row)) near.push(row);
      else if (isAdxCrossSignal(row)) cross.push(row);
    }
    return { near, cross };
  }

  function applySelectedAdxDay() {
    const day = adx.dayRows.find((d) => d.date === adx.selectedDate) || {};
    const parts = partitionAdxItems(day.items || []);
    adx.nearItems = parts.near;
    adx.crossItems = parts.cross;
    adx.nearCount = parts.near.length;
    adx.crossCount = parts.cross.length;
  }

  function renderAdxDays() {
    const list = $("adxDateList");
    if (!list) return;
    if (!adx.dayRows.length) {
      list.innerHTML = `<div class="share-date-empty">暂无交易日</div>`;
      return;
    }
    list.innerHTML = adx.dayRows
      .map((day) => {
        const active = day.date === adx.selectedDate ? " is-active" : "";
        const n = Number(day.found_count || 0);
        return `<button type="button" class="share-day${active}" data-date="${esc(day.date)}">
          <span class="share-day-when">
            <b>${esc(fmtMd(day.date))}</b>
            <em>${esc(weekday(day.date))}</em>
          </span>
          <span class="share-day-n">${n}</span>
        </button>`;
      })
      .join("");
  }

  function renderAdxBoard(kind) {
    const bodyId = kind === "near" ? "adxNearBody" : "adxCrossBody";
    const items = kind === "near" ? adx.nearItems : adx.crossItems;
    const title = kind === "near" ? "即将多头交叉" : "多头交叉";
    const body = $(bodyId);
    if (!body) return;

    const countEl = body.closest(".judgment-shares-row")?.querySelector(".judgment-shares-row-count");
    if (countEl) countEl.textContent = items.length;

    if (!items.length) {
      body.innerHTML = `<tr class="is-empty"><td colspan="12">今天没有${title}股票</td></tr>`;
      return;
    }

    body.innerHTML = items.map((row) => {
      const invalid = row.valid === false || row.judgment_failed === true;
      const endGain = fmtGainPct(row.end_close_gain);
      const maxGain = fmtGainPct(row.max_close_gain);
      const maxDrop = fmtGainPct(row.max_close_drop);
      const troughDate = row.trough_date ? fmtShortDate(row.trough_date) : "—";
      const troughClose = Number.isFinite(row.trough_close) ? Number(row.trough_close).toFixed(2) : "—";
      const downChg = fmtGainPct(row.down_chg);
      const upChg = fmtGainPct(row.up_chg);
      const downAccel = Number.isFinite(row.down_accel) ? Number(row.down_accel).toFixed(4) : "—";
      const upAccel = Number.isFinite(row.up_accel) ? Number(row.up_accel).toFixed(4) : "—";
      const upEdge = fmtGainPct(row.up_edge);
      const upMad = fmtGainPct(row.up_mean_abs_dif);
      const pxLabel = row.extrema_closer === "peak" ? "近峰" : row.extrema_closer === "trough" ? "近谷" : "—";
      const pxPeak = row.extrema_peak_date
        ? `${fmtShortDate(row.extrema_peak_date)} @ ${Number.isFinite(row.extrema_peak_price) ? Number(row.extrema_peak_price).toFixed(2) : "—"}`
        : "—";
      const pxTrough = row.extrema_trough_date
        ? `${fmtShortDate(row.extrema_trough_date)} @ ${Number.isFinite(row.extrema_trough_price) ? Number(row.extrema_trough_price).toFixed(2) : "—"}`
        : "—";
      const pxGap = fmtGainPct(row.extrema_gap_pct);
      const pxSpan = fmtGainPct(row.extrema_span_pct);
      const pxTone = row.extrema_closer === "trough" ? "up" : row.extrema_closer === "peak" ? "down" : "";
      const boardBeg = row.board_beg ? fmtShortDate(row.board_beg) : "";
      const boardEnd = row.board_end ? fmtShortDate(row.board_end) : "";
      const boardSpan = boardBeg && boardEnd ? `${boardBeg} → ${boardEnd}` : "—";
      const limitUp = Number.isFinite(row.limit_up_count) ? String(row.limit_up_count) : "—";
      const broken = Number.isFinite(row.broken_count) ? String(row.broken_count) : "—";
      const closeRank = Number.isFinite(row.close_rank) ? String(row.close_rank) : "—";
      const closeRankN = Number.isFinite(row.close_rank_n) && row.close_rank_n > 0
        ? String(row.close_rank_n)
        : (Number.isFinite(row.close_rank_bars) ? String(row.close_rank_bars) : "480");
      const endLabel = row.end_date ? fmtShortDate(row.end_date) : "—";
      const asofLabel = row.asof_end_date ? fmtShortDate(row.asof_end_date) : "—";
      const asofMaxGain = fmtGainPct(row.asof_max_close_gain);
      const asofMaxDrop = fmtGainPct(row.asof_max_close_drop);
      const asofEndGain = fmtGainPct(row.asof_end_close_gain);
      const gainCell = invalid
        ? `<span data-tone="down">无效</span><br><span class="muted">交叉未成立</span>`
        : `<span data-tone="${tone(row.max_close_gain)}">涨 ${maxGain}（${esc(row.max_close_date ? fmtShortDate(row.max_close_date) : "—")}）</span><br>
          <span data-tone="${tone(row.max_close_drop)}">跌 ${maxDrop}（${esc(row.max_close_drop_date ? fmtShortDate(row.max_close_drop_date) : "—")}）</span><br>
          <span class="muted">截止 ${endGain}（${esc(endLabel)}）</span>`;
      const finalCell = invalid
        ? `<span class="muted">—</span>`
        : `<span data-tone="${tone(row.asof_max_close_gain)}">涨 ${asofMaxGain}（${esc(row.asof_max_close_date ? fmtShortDate(row.asof_max_close_date) : "—")}）</span><br>
          <span data-tone="${tone(row.asof_max_close_drop)}">跌 ${asofMaxDrop}（${esc(row.asof_max_close_drop_date ? fmtShortDate(row.asof_max_close_drop_date) : "—")}）</span><br>
          <span class="muted">截止 ${asofEndGain}（${esc(asofLabel)}）</span>`;
      return `<tr class="is-row is-clickable${invalid ? " is-invalid" : ""}" data-code="${esc(row.code)}" data-name="${esc(row.name || row.code)}" title="${esc(row.name || row.code)} 点击查看公司详情">
        <td>
          <div class="share-name"><strong>${esc(row.name || row.code)}</strong></div>
          <div class="share-code">${esc(row.code)}</div>
        </td>
        <td class="num" data-tone="${scoreTone(row.rank_score)}"><strong>${fmtRank(row.rank_score)}</strong></td>
        <td class="share-kv">
          <span data-tone="${pxTone}"><strong>${esc(pxLabel)}</strong></span><br>
          <span class="muted">峰 ${esc(pxPeak)}</span><br>
          <span class="muted">谷 ${esc(pxTrough)}</span><br>
          <span class="muted">差 ${esc(pxGap)} · 距 ${esc(pxSpan)}</span>
        </td>
        <td class="num">
          <span>涨停 ${esc(limitUp)}</span><br>
          <span class="muted">炸板 ${esc(broken)}</span><br>
          <span class="muted">${esc(boardSpan)}</span>
        </td>
        <td class="num">
          <strong>${esc(closeRank)}</strong><br>
          <span class="muted">/ ${esc(closeRankN)}</span>
        </td>
        <td>
          <div class="share-kv">${esc(row.beg || "—")} → ${esc(row.end || "—")}</div>
          <div class="share-kv muted">${Number(row.count || 0)} 日</div>
        </td>
        <td class="share-kv">${troughDate}<br>${troughClose}</td>
        <td class="num">
          <span data-tone="${tone(row.down_chg)}">${esc(downChg)}</span><br>
          <span class="muted" data-tone="${tone(row.down_accel)}">加速 ${esc(downAccel)}</span>
        </td>
        <td class="num">
          <span data-tone="${tone(row.up_chg)}">${esc(upChg)}</span><br>
          <span class="muted" data-tone="${tone(row.up_accel)}">加速 ${esc(upAccel)}</span>
        </td>
        <td class="num">
          <span data-tone="${tone(row.up_edge)}">edge ${esc(upEdge)}</span><br>
          <span class="muted">|dif| ${esc(upMad)}</span>
        </td>
        <td class="share-kv">${gainCell}</td>
        <td class="share-kv">${finalCell}</td>
      </tr>`;
    }).join("");
  }

  function renderAdxBoards() {
    renderAdxBoard("near");
    renderAdxBoard("cross");
  }

  function renderAdxStatus() {
    const box = $("adxErrorBox");
    const loading = $("adxLoading");
    if (box) {
      if (adx.error) {
        box.textContent = adx.error;
        box.classList.remove("hidden");
      } else {
        box.classList.add("hidden");
        box.textContent = "";
      }
    }
    if (loading) {
      if (adx.status === "running") {
        loading.textContent = adx.message || "正在分析…";
        loading.classList.remove("hidden");
      } else {
        loading.classList.add("hidden");
      }
    }
    if (isAdxMode()) {
      if (adx.status === "running") {
        setLive("busy");
      } else if (adx.status === "done") {
        setLive("live");
      } else if (adx.status === "error") {
        setLive("idle");
      } else {
        setLive(adx.started ? "live" : "idle");
      }
      const meta = $("marketMeta");
      if (meta) meta.textContent = adx.message || "";
    }
    if (adx.note) {
      const hint = $("adxHint");
      if (hint) hint.textContent = adx.note;
    }
  }

  function stopAdxPoll() {
    if (adx.pollTimer) {
      clearTimeout(adx.pollTimer);
      adx.pollTimer = 0;
    }
  }

  function scheduleAdxPoll() {
    stopAdxPoll();
    adx.pollTimer = setTimeout(() => loadAdx(false), POLL_MS);
  }

  async function loadAdx(force) {
    if (!force && adx.fetching) return;
    const gen = force ? ++adx.reqGen : adx.reqGen;
    adx.fetching = true;
    adx.started = true;
    adx.error = "";
    if (!boxHidden($("adxErrorBox"))) $("adxErrorBox").classList.add("hidden");

    const qs = new URLSearchParams();
    qs.set("start", adx.start);
    if (adx.end) qs.set("end", adx.end);
    qs.set("period", String(adx.period));
    qs.set("signal_type", "long");
    qs.set("refresh", force ? "1" : "0");

    try {
      const res = await fetch(`/api/screen/adx/range?${qs}`, { cache: "no-store" });
      const json = await res.json();
      if (gen !== adx.reqGen) return;
      if (!json.ok) {
        throw new Error(json.error || "请求失败");
      }
      applyAdxPayload(json.data || {});
      if (adx.status === "running" && isAdxMode()) scheduleAdxPoll();
      else stopAdxPoll();
    } catch (err) {
      if (gen !== adx.reqGen) return;
      adx.error = err.message || String(err);
      adx.status = "error";
      if (isAdxMode()) renderAdxStatus();
      stopAdxPoll();
    } finally {
      if (gen === adx.reqGen) adx.fetching = false;
    }
  }

  function applyAdxPayload(payload) {
    adx.status = payload.status || "idle";
    if (payload.status === "done" && payload.data) {
      adx.error = "";
      adx.message = "";
      applyAdxData(payload.data);
      if (isAdxMode()) {
        renderAdxStatus();
        renderAdxDays();
        renderAdxBoards();
      }
      return;
    }
    if (payload.status === "error") {
      adx.error = payload.error || "分析失败";
      adx.message = "";
      if (isAdxMode()) renderAdxStatus();
      return;
    }
    if (payload.status === "running") {
      if (payload.data) applyAdxData(payload.data);
      const progress = payload.progress || {};
      const done = Number(progress.done || 0);
      const total = Number(progress.total || 0);
      const hit = (payload.data && payload.data.result_count) || 0;
      adx.message = (progress.phase === "gains"
        ? "正在计算事后最大涨幅…"
        : total
          ? `已分析 ${done}/${total}，命中 ${hit}`
          : "正在准备区间回测…");
      adx.error = "";
      if (!isAdxMode()) return;
      const partial = (adx.dayRows || []).length > 0;
      renderAdxStatus();
      if (partial) setLive("live");
      else setLive("busy");
      renderAdxDays();
      renderAdxBoards();
      if (isAdxMode()) scheduleAdxPoll();
    }
  }

  function applyAdxData(data) {
    const dayRows = data.days || [];
    adx.dayRows = dayRows;
    const allItems = [];
    for (const day of dayRows) {
      for (const item of day.items || []) {
        item._signal_day = day.date;
        allItems.push(item);
      }
    }
    const parts = partitionAdxItems(allItems);
    adx.nearItems = parts.near;
    adx.crossItems = parts.cross;
    adx.nearCount = parts.near.length;
    adx.crossCount = parts.cross.length;
    adx.note = data.note || "";
    adx.updatedAt = data.updated_at || "";

    const valid = adx.dayRows.some((d) => d.date === adx.selectedDate);
    if (!valid) {
      const lastDate = adx.dayRows[adx.dayRows.length - 1]?.date || "";
      let chosen = "";
      for (let i = adx.dayRows.length - 1; i >= 0; i--) {
        const d = adx.dayRows[i];
        if (Number(d.found_count || 0) > 0 && d.date !== lastDate) {
          chosen = d.date;
          break;
        }
      }
      if (!chosen) {
        for (let i = adx.dayRows.length - 1; i >= 0; i--) {
          const d = adx.dayRows[i];
          if (Number(d.found_count || 0) > 0) {
            chosen = d.date;
            break;
          }
        }
      }
      if (!chosen) {
        chosen = lastDate;
      }
      adx.selectedDate = chosen;
    }

    applySelectedAdxDay();
  }

  function startAdxAnalysis(force) {
    syncAdxDateInputs();
    const startEl = $("adxStartDate");
    const endEl = $("adxEndDate");
    const periodEl = $("adxPeriodSelect");
    adx.start = (startEl && startEl.value) || adx.start;
    adx.end = (endEl && endEl.value) || "";
    applyAdxPeriod((periodEl && periodEl.value) || adx.period);
    if (!adx.start) {
      adx.error = "请选择起始日";
      renderAdxStatus();
      return;
    }
    stopAdxPoll();
    adx.error = "";
    if (force) {
      adx.dayRows = [];
      adx.nearItems = [];
      adx.crossItems = [];
      adx.nearCount = 0;
      adx.crossCount = 0;
      adx.selectedDate = "";
      adx.status = "running";
      adx.message = "正在强制重跑…";
      adx.note = "";
      renderAdxDays();
      renderAdxBoards();
    } else {
      adx.status = adx.dayRows.length ? adx.status : "running";
      adx.message = adx.dayRows.length
        ? "正在确认缓存…"
        : "正在准备区间回测…";
    }
    renderAdxStatus();
    loadAdx(!!force);
  }

  function restoreAdxState() {
    let restore = "";
    try {
      restore = new URLSearchParams(window.location.search).get("restore") || "";
    } catch (_) {
      return false;
    }
    if (restore !== "adx") return false;
    let st = null;
    try {
      st = JSON.parse(sessionStorage.getItem("orbit:analysis-adx") || "null");
    } catch (_) {
      st = null;
    }
    if (!st || typeof st !== "object") return false;
    analysisMode = "adx";
    if (st.start) adx.start = st.start;
    if (st.end) adx.end = st.end;
    if (st.selectedDate) adx.selectedDate = st.selectedDate;
    if (st.period != null) applyAdxPeriod(st.period);
    if (st.sort) adx.sort = st.sort;
    return true;
  }

  /* ---------- ADX end ---------- */

  /* ---------- 成交量异常：区间 z 扫描 ---------- */

  function syncVolumeDateInputs() {
    const now = new Date();
    const today = localIso(now);
    const twoMonthsAgoDate = new Date(now);
    twoMonthsAgoDate.setMonth(twoMonthsAgoDate.getMonth() - 2);
    const twoMonthsAgo = localIso(twoMonthsAgoDate);
    const startEl = $("volumeStartDate");
    const endEl = $("volumeEndDate");
    if (startEl && volume.start) startEl.value = volume.start;
    else if (startEl && !startEl.value) startEl.value = twoMonthsAgo;
    if (endEl && volume.end) endEl.value = volume.end;
    else if (endEl && !endEl.value) endEl.value = today;
  }

  function fmtVolume(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "—";
    return Math.round(n).toLocaleString("zh-CN");
  }

  function fmtZ(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "—";
    return `${n > 0 ? "+" : ""}${n.toFixed(2)}`;
  }

  function sortVolumeItems(items) {
    const mode = volume.sort || "default";
    if (mode === "default") return items || [];
    const list = [...(items || [])];
    if (mode === "z_desc") {
      list.sort((a, b) => {
        const aAbs = Math.abs(shareSortNumber(a.z) ?? 0);
        const bAbs = Math.abs(shareSortNumber(b.z) ?? 0);
        if (bAbs !== aAbs) return bAbs - aAbs;
        return String(a.code || "").localeCompare(String(b.code || ""));
      });
      return list;
    }
    if (mode === "day_chg_desc") {
      list.sort((a, b) => {
        const diff = compareShareSortValues(a.day_chg, b.day_chg);
        if (diff) return diff;
        return String(a.code || "").localeCompare(String(b.code || ""));
      });
      return list;
    }
    if (mode !== "max_close_gain_desc" && mode !== "max_close_drop_desc") return items || [];
    list.sort((a, b) => {
      let diff = 0;
      if (mode === "max_close_gain_desc") {
        diff = compareShareSortValues(a.max_close_gain, b.max_close_gain);
      } else {
        const aDrop = shareSortNumber(a.max_close_drop);
        const bDrop = shareSortNumber(b.max_close_drop);
        diff = compareShareSortValues(
          aDrop == null ? null : Math.abs(aDrop),
          bDrop == null ? null : Math.abs(bDrop)
        );
      }
      if (diff) return diff;
      return String(a.code || "").localeCompare(String(b.code || ""));
    });
    return list;
  }

  function applySelectedVolumeDay() {
    const day = volume.dayRows.find((d) => d.date === volume.selectedDate) || {};
    volume.overItems = sortVolumeItems(day.over || []);
    volume.underItems = sortVolumeItems(day.under || []);
    volume.overCount = volume.overItems.length;
    volume.underCount = volume.underItems.length;
  }

  function renderVolumeDays() {
    const list = $("volumeDateList");
    if (!list) return;
    if (!volume.dayRows.length) {
      list.innerHTML = `<div class="share-date-empty">暂无交易日</div>`;
      return;
    }
    list.innerHTML = volume.dayRows
      .map((day) => {
        const active = day.date === volume.selectedDate ? " is-active" : "";
        const n = Number(day.over_count || 0) + Number(day.under_count || 0);
        return `<button type="button" class="share-day${active}" data-date="${esc(day.date)}">
          <span class="share-day-when">
            <b>${esc(fmtMd(day.date))}</b>
            <em>${esc(weekday(day.date))}</em>
          </span>
          <span class="share-day-n">${n}</span>
        </button>`;
      })
      .join("");
  }

  function renderVolumeBoard(kind) {
    const bodyId = kind === "over" ? "volumeOverBody" : "volumeUnderBody";
    const items = kind === "over" ? volume.overItems : volume.underItems;
    const title = kind === "over" ? "放量异常" : "缩量异常";
    const body = $(bodyId);
    if (!body) return;

    const countEl = body.closest(".judgment-shares-row")?.querySelector(".judgment-shares-row-count");
    if (countEl) countEl.textContent = items.length;

    if (!items.length) {
      body.innerHTML = `<tr class="is-empty"><td colspan="8">今天没有${title}股票</td></tr>`;
      return;
    }

    body.innerHTML = items
      .map((row) => {
        const invalid = row.valid === false;
        const maxGain = fmtGainPct(row.max_close_gain);
        const maxDrop = fmtGainPct(row.max_close_drop);
        const endGain = fmtGainPct(row.end_close_gain);
        const endLabel = row.end_date ? fmtShortDate(row.end_date) : "—";
        const asofLabel = row.asof_end_date ? fmtShortDate(row.asof_end_date) : "—";
        const asofMaxGain = fmtGainPct(row.asof_max_close_gain);
        const asofMaxDrop = fmtGainPct(row.asof_max_close_drop);
        const asofEndGain = fmtGainPct(row.asof_end_close_gain);
        const pxLabel =
          row.extrema_closer === "peak"
            ? "近峰"
            : row.extrema_closer === "trough"
              ? "近谷"
              : row.extrema_closer_label || "—";
        const pxPeak = row.extrema_peak_date
          ? `${fmtShortDate(row.extrema_peak_date)} @ ${
              Number.isFinite(row.extrema_peak_price)
                ? Number(row.extrema_peak_price).toFixed(2)
                : "—"
            }`
          : "—";
        const pxTrough = row.extrema_trough_date
          ? `${fmtShortDate(row.extrema_trough_date)} @ ${
              Number.isFinite(row.extrema_trough_price)
                ? Number(row.extrema_trough_price).toFixed(2)
                : "—"
            }`
          : "—";
        const pxGap = fmtGainPct(row.extrema_gap_pct);
        const pxSpan = fmtGainPct(row.extrema_span_pct);
        const pxTone =
          row.extrema_closer === "trough" ? "up" : row.extrema_closer === "peak" ? "down" : "";
        const closeRank = Number.isFinite(row.close_rank) ? String(row.close_rank) : "—";
        const closeRankN =
          Number.isFinite(row.close_rank_n) && row.close_rank_n > 0
            ? String(row.close_rank_n)
            : Number.isFinite(row.close_rank_bars)
              ? String(row.close_rank_bars)
              : "480";
        const gainCell = invalid
          ? `<span class="muted">—</span>`
          : `<span data-tone="${tone(row.max_close_gain)}">涨 ${maxGain}（${esc(
              row.max_close_date ? fmtShortDate(row.max_close_date) : "—"
            )}）</span><br>
          <span data-tone="${tone(row.max_close_drop)}">跌 ${maxDrop}（${esc(
              row.max_close_drop_date ? fmtShortDate(row.max_close_drop_date) : "—"
            )}）</span><br>
          <span class="muted">截止 ${endGain}（${esc(endLabel)}）</span>`;
        const finalCell = invalid
          ? `<span class="muted">—</span>`
          : `<span data-tone="${tone(row.asof_max_close_gain)}">涨 ${asofMaxGain}（${esc(
              row.asof_max_close_date ? fmtShortDate(row.asof_max_close_date) : "—"
            )}）</span><br>
          <span data-tone="${tone(row.asof_max_close_drop)}">跌 ${asofMaxDrop}（${esc(
              row.asof_max_close_drop_date ? fmtShortDate(row.asof_max_close_drop_date) : "—"
            )}）</span><br>
          <span class="muted">截止 ${asofEndGain}（${esc(asofLabel)}）</span>`;
        return `<tr class="is-row is-clickable" data-code="${esc(row.code)}" data-name="${esc(
          row.name || row.code
        )}" title="${esc(row.name || row.code)} 点击查看公司详情">
        <td>
          <div class="share-name"><strong>${esc(row.name || row.code)}</strong></div>
          <div class="share-code">${esc(row.code)}</div>
        </td>
        <td class="num" data-tone="${tone(row.z)}"><strong>${esc(fmtZ(row.z))}</strong></td>
        <td class="num">${esc(fmtVolume(row.volume))}</td>
        <td class="num" data-tone="${tone(row.day_chg)}">${esc(fmtGainPct(row.day_chg))}</td>
        <td class="share-kv">
          <span data-tone="${pxTone}"><strong>${esc(pxLabel)}</strong></span><br>
          <span class="muted">峰 ${esc(pxPeak)}</span><br>
          <span class="muted">谷 ${esc(pxTrough)}</span><br>
          <span class="muted">差 ${esc(pxGap)} · 距 ${esc(pxSpan)}</span>
        </td>
        <td class="num">
          <strong>${esc(closeRank)}</strong><br>
          <span class="muted">/ ${esc(closeRankN)}</span>
        </td>
        <td class="share-kv">${gainCell}</td>
        <td class="share-kv">${finalCell}</td>
      </tr>`;
      })
      .join("");
  }

  function renderVolumeBoards() {
    renderVolumeBoard("over");
    renderVolumeBoard("under");
  }

  function renderVolumeStatus() {
    const box = $("volumeErrorBox");
    const loading = $("volumeLoading");
    if (box) {
      if (volume.error) {
        box.textContent = volume.error;
        box.classList.remove("hidden");
      } else {
        box.classList.add("hidden");
        box.textContent = "";
      }
    }
    if (loading) {
      if (volume.status === "running") {
        loading.textContent = volume.message || "正在分析…";
        loading.classList.remove("hidden");
      } else {
        loading.classList.add("hidden");
      }
    }
    if (isVolumeMode()) {
      if (volume.status === "running") {
        setLive("busy");
      } else if (volume.status === "done") {
        setLive("live");
      } else if (volume.status === "error") {
        setLive("idle");
      } else {
        setLive(volume.started ? "live" : "idle");
      }
      const meta = $("marketMeta");
      if (meta) meta.textContent = volume.message || "";
    }
    if (volume.note) {
      const hint = $("volumeHint");
      if (hint) hint.textContent = volume.note;
    }
  }

  function stopVolumePoll() {
    if (volume.pollTimer) {
      clearTimeout(volume.pollTimer);
      volume.pollTimer = 0;
    }
  }

  function scheduleVolumePoll() {
    stopVolumePoll();
    volume.pollTimer = setTimeout(() => loadVolume(false), POLL_MS);
  }

  async function loadVolume(force) {
    if (!force && volume.fetching) return;
    const gen = force ? ++volume.reqGen : volume.reqGen;
    volume.fetching = true;
    volume.started = true;
    volume.error = "";
    if (!boxHidden($("volumeErrorBox"))) $("volumeErrorBox").classList.add("hidden");

    const qs = new URLSearchParams();
    qs.set("beg", volume.start);
    if (volume.end) qs.set("end", volume.end);
    qs.set("window", String(volume.window));
    qs.set("threshold", String(volume.threshold));
    qs.set("refresh", force ? "1" : "0");

    try {
      const res = await fetch(`/api/screen/ratio?${qs}`, { cache: "no-store" });
      const json = await res.json();
      if (gen !== volume.reqGen) return;
      if (!json.ok) {
        throw new Error(json.error || "请求失败");
      }
      applyVolumePayload(json.data || {});
      if (volume.status === "running" && isVolumeMode()) scheduleVolumePoll();
      else stopVolumePoll();
    } catch (err) {
      if (gen !== volume.reqGen) return;
      volume.error = err.message || String(err);
      volume.status = "error";
      if (isVolumeMode()) renderVolumeStatus();
      stopVolumePoll();
    } finally {
      if (gen === volume.reqGen) volume.fetching = false;
    }
  }

  function applyVolumePayload(payload) {
    volume.status = payload.status || "idle";
    if (payload.status === "done" && payload.data) {
      volume.error = "";
      volume.message = "";
      applyVolumeData(payload.data);
      if (isVolumeMode()) {
        renderVolumeStatus();
        renderVolumeDays();
        renderVolumeBoards();
      }
      return;
    }
    if (payload.status === "error") {
      volume.error = payload.error || "分析失败";
      volume.message = "";
      if (isVolumeMode()) renderVolumeStatus();
      return;
    }
    if (payload.status === "running") {
      if (payload.data) applyVolumeData(payload.data);
      const progress = payload.progress || {};
      const done = Number(progress.done || 0);
      const total = Number(progress.total || 0);
      const overN = (payload.data && payload.data.over_count) || 0;
      const underN = (payload.data && payload.data.under_count) || 0;
      const thr = volume.threshold;
      volume.message = total
        ? `已分析 ${done}/${total}，z>${thr} 命中 ${overN}，z<-${thr} 命中 ${underN}`
        : "正在准备成交量扫描…";
      volume.error = "";
      if (!isVolumeMode()) return;
      const partial = (volume.dayRows || []).length > 0;
      renderVolumeStatus();
      if (partial) setLive("live");
      else setLive("busy");
      renderVolumeDays();
      renderVolumeBoards();
      if (isVolumeMode()) scheduleVolumePoll();
    }
  }

  function applyVolumeData(data) {
    const dayRows = data.days || [];
    volume.dayRows = dayRows;
    volume.note = data.note || "";
    volume.updatedAt = data.updated_at || "";

    const valid = volume.dayRows.some((d) => d.date === volume.selectedDate);
    if (!valid) {
      const lastDate = volume.dayRows[volume.dayRows.length - 1]?.date || "";
      let chosen = "";
      for (let i = volume.dayRows.length - 1; i >= 0; i--) {
        const d = volume.dayRows[i];
        const n = Number(d.over_count || 0) + Number(d.under_count || 0);
        if (n > 0 && d.date !== lastDate) {
          chosen = d.date;
          break;
        }
      }
      if (!chosen) {
        for (let i = volume.dayRows.length - 1; i >= 0; i--) {
          const d = volume.dayRows[i];
          const n = Number(d.over_count || 0) + Number(d.under_count || 0);
          if (n > 0) {
            chosen = d.date;
            break;
          }
        }
      }
      if (!chosen) chosen = lastDate;
      volume.selectedDate = chosen;
    }

    applySelectedVolumeDay();
  }

  function startVolumeAnalysis(force) {
    syncVolumeDateInputs();
    const startEl = $("volumeStartDate");
    const endEl = $("volumeEndDate");
    const windowEl = $("volumeWindowSelect");
    const thrEl = $("volumeThresholdSelect");
    volume.start = (startEl && startEl.value) || volume.start;
    volume.end = (endEl && endEl.value) || "";
    volume.window = Number((windowEl && windowEl.value) || volume.window) || VOLUME_WINDOW_DEFAULT;
    volume.threshold =
      Number((thrEl && thrEl.value) || volume.threshold) || VOLUME_THRESHOLD_DEFAULT;
    if (!volume.start) {
      volume.error = "请选择起始日";
      renderVolumeStatus();
      return;
    }
    stopVolumePoll();
    volume.error = "";
    if (force) {
      volume.dayRows = [];
      volume.overItems = [];
      volume.underItems = [];
      volume.overCount = 0;
      volume.underCount = 0;
      volume.selectedDate = "";
      volume.status = "running";
      volume.message = "正在强制重跑…";
      volume.note = "";
      renderVolumeDays();
      renderVolumeBoards();
    } else {
      volume.status = volume.dayRows.length ? volume.status : "running";
      volume.message = volume.dayRows.length
        ? "正在确认缓存…"
        : "正在准备成交量扫描…";
    }
    renderVolumeStatus();
    loadVolume(!!force);
  }

  function restoreVolumeState() {
    let restore = "";
    try {
      restore = new URLSearchParams(window.location.search).get("restore") || "";
    } catch (_) {
      return false;
    }
    if (restore !== "volume") return false;
    let st = null;
    try {
      st = JSON.parse(sessionStorage.getItem("orbit:analysis-volume") || "null");
    } catch (_) {
      st = null;
    }
    if (!st || typeof st !== "object") return false;
    analysisMode = "volume";
    if (st.start) volume.start = st.start;
    if (st.end) volume.end = st.end;
    if (st.selectedDate) volume.selectedDate = st.selectedDate;
    if (st.window) volume.window = Number(st.window) || VOLUME_WINDOW_DEFAULT;
    if (st.threshold) volume.threshold = Number(st.threshold) || VOLUME_THRESHOLD_DEFAULT;
    if (st.sort) volume.sort = st.sort;
    return true;
  }

  /* ---------- 前低/前高贴近 ---------- */

  function syncLowestDateInputs() {
    const now = new Date();
    const today = localIso(now);
    const monthAgoDate = new Date(now);
    monthAgoDate.setDate(monthAgoDate.getDate() - 30);
    const monthAgo = localIso(monthAgoDate);
    const startEl = $("lowestStartDate");
    const endEl = $("lowestEndDate");
    if (startEl && lowest.start) startEl.value = lowest.start;
    else if (startEl && !startEl.value) startEl.value = monthAgo;
    if (endEl && lowest.end) endEl.value = lowest.end;
    else if (endEl && !endEl.value) endEl.value = today;
  }

  function fmtDistRel(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "—";
    return `${(n * 100).toFixed(2)}%`;
  }

  function fmtPx(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "—";
    return n.toFixed(2);
  }

  function lowestDetail(row, kind) {
    if (!row) return null;
    const nested = kind === "peak" ? row.peak : row.trough;
    return nested || row;
  }

  /** 取贴谷/贴峰对应侧门控（仅前低/前高间隔） */
  function lowestGateSide(row, kind) {
    const gate = row?.gate || {};
    const side = kind === "peak" ? gate.peak : gate.trough;
    const a = side?.a_prior || {};
    return {
      aPassed: Boolean(a.passed ?? side?.passed),
      sessions: a.sessions,
      noPrior: Boolean(a.no_prior),
      priorDate: a.prior_date || "",
    };
  }

  function fmtGateSessions(info, kind) {
    if (!info?.aPassed) return "—";
    const n = Number(info.sessions);
    if (!Number.isFinite(n)) return "✓";
    const tag = info.noPrior
      ? kind === "peak"
        ? "未见更高"
        : "未见更低"
      : "";
    return tag ? `✓ ${n}日 · ${tag}` : `✓ ${n}日`;
  }

  function gateSessionsTitle(info, kind) {
    if (!info) return "";
    const label = kind === "peak" ? "前高" : "前低";
    if (!info.aPassed) return `未过门控（${label}间隔 ≥ 60）`;
    const n = Number(info.sessions);
    const prior = info.priorDate ? ` · ${label}日 ${info.priorDate}` : "";
    if (info.noPrior) {
      return `门控：样本内未见更${kind === "peak" ? "高" : "低"} · sessions=${n}`;
    }
    return `门控：距最近更${kind === "peak" ? "高" : "低"} ${n} 个交易日${prior}`;
  }

  function sortLowestItems(items, kind) {
    const mode = lowest.sort || "dist_asc";
    const list = [...(items || [])];
    const detailOf = (row) => lowestDetail(row, kind) || row;
    list.sort((a, b) => {
      const da = detailOf(a);
      const db = detailOf(b);
      if (mode === "span_desc") {
        const diff = compareShareSortValues(da.span_days, db.span_days);
        if (diff) return diff;
      } else if (mode === "gap_desc") {
        const diff = compareShareSortValues(da.gap_max, db.gap_max);
        if (diff) return diff;
      } else if (mode === "score_desc") {
        const diff = compareShareSortValues(da.score, db.score);
        if (diff) return diff;
      } else {
        // dist_asc
        const av = shareSortNumber(da.dist_rel);
        const bv = shareSortNumber(db.dist_rel);
        if (av == null && bv == null) {
          /* keep */
        } else if (av == null) return 1;
        else if (bv == null) return -1;
        else if (av !== bv) return av - bv;
      }
      return String(a.code || "").localeCompare(String(b.code || ""));
    });
    return list;
  }

  function applySelectedLowestDay() {
    const day = lowest.dayRows.find((d) => d.date === lowest.selectedDate) || {};
    lowest.troughItems = sortLowestItems(day.trough || [], "trough");
    lowest.peakItems = sortLowestItems(day.peak || [], "peak");
    lowest.troughCount = lowest.troughItems.length;
    lowest.peakCount = lowest.peakItems.length;
    lowest.hitCount = Number(day.hit_count || 0);
    lowest.bothCount = Number(day.both_count || 0);
  }

  function renderLowestDays() {
    const list = $("lowestDateList");
    if (!list) return;
    if (!lowest.dayRows.length) {
      list.innerHTML = `<div class="muted share-day-empty">暂无交易日</div>`;
      return;
    }
    list.innerHTML = lowest.dayRows
      .map((day) => {
        const active = day.date === lowest.selectedDate ? " is-active" : "";
        const n = Number(day.hit_count || 0);
        return `<button type="button" class="share-day${active}" data-date="${esc(
          day.date
        )}" role="option" aria-selected="${day.date === lowest.selectedDate ? "true" : "false"}">
          <span class="share-day-label">
            <b>${esc(fmtMd(day.date))}</b>
            <em>${esc(weekday(day.date))}</em>
          </span>
          <span class="share-day-n">${n}</span>
        </button>`;
      })
      .join("");
  }

  function renderLowestBoard(kind) {
    const bodyId = kind === "peak" ? "lowestPeakBody" : "lowestTroughBody";
    const items = kind === "peak" ? lowest.peakItems : lowest.troughItems;
    const title = kind === "peak" ? "贴峰" : "贴谷";
    const body = $(bodyId);
    if (!body) return;

    const countEl = body.closest(".judgment-shares-row")?.querySelector(".judgment-shares-row-count");
    if (countEl) countEl.textContent = items.length;

    if (!items.length) {
      body.innerHTML = `<tr class="is-empty"><td colspan="8">今天没有${title}股票</td></tr>`;
      return;
    }

    body.innerHTML = items
      .map((row) => {
        const detail = lowestDetail(row, kind) || {};
        const gateInfo = lowestGateSide(row, kind);
        const gateA = fmtGateSessions(gateInfo, kind);
        const ref = detail.ref || row.ref || "—";
        const refPrice = fmtPx(detail.ref_price ?? row.ref_price);
        const exDate = detail.date || row.extrema_date || "";
        const exPrice = fmtPx(detail.price ?? row.extrema_price);
        const dist = fmtDistRel(detail.dist_rel ?? row.dist_rel);
        const leftSpan =
          detail.left_span != null
            ? String(detail.left_span)
            : row.left_span != null
              ? String(row.left_span)
              : "—";
        const rightSpan =
          detail.right_span != null
            ? String(detail.right_span)
            : row.right_span != null
              ? String(row.right_span)
              : "—";
        const leftGap = fmtDistRel(detail.left_gap ?? row.left_gap);
        const rightGap = fmtDistRel(detail.right_gap ?? row.right_gap);
        const leftDate = detail.left_date || row.left_date || "—";
        const rightDate = detail.right_date || row.right_date || "—";
        const score =
          detail.score != null
            ? Number(detail.score).toFixed(1)
            : row.score != null
              ? Number(row.score).toFixed(1)
              : "—";
        const gapTitle = `左对侧 ${leftDate} · 右对侧 ${rightDate}`;
        return `<tr class="is-row is-clickable" data-code="${esc(row.code)}" data-name="${esc(
          row.name || row.code
        )}" title="${esc(row.name || row.code)} 点击查看公司详情">
        <td>
          <div class="share-name"><strong>${esc(row.name || row.code)}</strong></div>
          <div class="share-code">${esc(row.code)}</div>
        </td>
        <td class="num${gateInfo.aPassed ? " is-gate-pass" : " muted"}" title="${esc(
          gateSessionsTitle(gateInfo, kind)
        )}">${esc(gateA)}</td>
        <td class="num"><strong>${esc(dist)}</strong></td>
        <td class="share-kv">
          <strong>${esc(ref)}</strong><br>
          <span class="muted">${esc(refPrice)}</span>
        </td>
        <td class="share-kv">
          <strong>${esc(exDate ? fmtShortDate(exDate) : "—")}</strong><br>
          <span class="muted">${esc(exPrice)}</span>
        </td>
        <td class="num share-kv">
          <span>左 ${esc(leftSpan)}</span><br>
          <span class="muted">右 ${esc(rightSpan)}</span>
        </td>
        <td class="num share-kv" title="${esc(gapTitle)}">
          <span>左 ${esc(leftGap)}</span><br>
          <span class="muted">右 ${esc(rightGap)}</span>
        </td>
        <td class="num">${esc(score)}</td>
      </tr>`;
      })
      .join("");
  }

  function renderLowestBoards() {
    renderLowestBoard("trough");
    renderLowestBoard("peak");
  }

  function renderLowestStatus() {
    const box = $("lowestErrorBox");
    const loading = $("lowestLoading");
    if (box) {
      if (lowest.error) {
        box.textContent = lowest.error;
        box.classList.remove("hidden");
      } else {
        box.classList.add("hidden");
        box.textContent = "";
      }
    }
    if (loading) {
      if (lowest.status === "running") {
        loading.textContent = lowest.message || "正在分析…";
        loading.classList.remove("hidden");
      } else {
        loading.classList.add("hidden");
      }
    }
    if (isLowestMode()) {
      if (lowest.status === "running") {
        setLive("busy");
      } else if (lowest.status === "done") {
        setLive("live");
      } else if (lowest.status === "error") {
        setLive("idle");
      } else {
        setLive(lowest.started ? "live" : "idle");
      }
      const meta = $("marketMeta");
      if (meta) meta.textContent = lowest.message || "";
      const summaryBar = $("summaryBar");
      if (summaryBar && lowest.status === "done") {
        summaryBar.innerHTML = `
          <span>命中 <b>${lowest.hitCount || 0}</b></span>
          <span>贴谷 <b>${lowest.troughCount || 0}</b></span>
          <span>贴峰 <b>${lowest.peakCount || 0}</b></span>
          <span>双贴 <b>${lowest.bothCount || 0}</b></span>`;
      }
    }
    if (lowest.note) {
      const hint = $("lowestHint");
      if (hint) hint.textContent = lowest.note;
    }
  }

  function stopLowestPoll() {
    if (lowest.pollTimer) {
      clearTimeout(lowest.pollTimer);
      lowest.pollTimer = 0;
    }
  }

  function scheduleLowestPoll() {
    stopLowestPoll();
    lowest.pollTimer = setTimeout(() => loadLowest(false), POLL_MS);
  }

  async function loadLowest(force) {
    if (!force && lowest.fetching) return;
    const gen = force ? ++lowest.reqGen : lowest.reqGen;
    lowest.fetching = true;
    lowest.started = true;
    lowest.error = "";
    if (!boxHidden($("lowestErrorBox"))) $("lowestErrorBox").classList.add("hidden");

    const qs = new URLSearchParams();
    qs.set("start", lowest.start);
    if (lowest.end) qs.set("end", lowest.end);
    qs.set("threshold", String(lowest.threshold));
    qs.set("side", String(lowest.side || LOWEST_SIDE_DEFAULT));
    qs.set("refresh", force ? "1" : "0");

    try {
      const res = await fetch(`/api/screen/lowest?${qs}`, { cache: "no-store" });
      const json = await res.json();
      if (gen !== lowest.reqGen) return;
      if (!json.ok) {
        throw new Error(json.error || "请求失败");
      }
      applyLowestPayload(json.data || {});
      if (lowest.status === "running" && isLowestMode()) scheduleLowestPoll();
      else stopLowestPoll();
    } catch (err) {
      if (gen !== lowest.reqGen) return;
      lowest.error = err.message || String(err);
      lowest.status = "error";
      if (isLowestMode()) renderLowestStatus();
      stopLowestPoll();
    } finally {
      if (gen === lowest.reqGen) lowest.fetching = false;
    }
  }

  function applyLowestPayload(payload) {
    lowest.status = payload.status || "idle";
    if (payload.status === "done" && payload.data) {
      lowest.error = "";
      lowest.message = "";
      applyLowestData(payload.data);
      if (isLowestMode()) {
        renderLowestStatus();
        renderLowestDays();
        renderLowestBoards();
      }
      return;
    }
    if (payload.status === "error") {
      lowest.error = payload.error || "分析失败";
      lowest.message = "";
      if (isLowestMode()) renderLowestStatus();
      return;
    }
    if (payload.status === "running") {
      if (payload.data) applyLowestData(payload.data);
      const progress = payload.progress || {};
      const done = Number(progress.done || 0);
      const total = Number(progress.total || 0);
      const hitN = (payload.data && payload.data.hit_count) || 0;
      lowest.message = total
        ? `已分析 ${done}/${total}，命中 ${hitN}`
        : payload.message || "正在准备前低扫描…";
      lowest.error = "";
      if (!isLowestMode()) return;
      const partial = (lowest.dayRows || []).length > 0;
      renderLowestStatus();
      if (partial) setLive("live");
      else setLive("busy");
      renderLowestDays();
      renderLowestBoards();
      if (isLowestMode()) scheduleLowestPoll();
    }
  }

  function applyLowestData(data) {
    const dayRows = data.days || [];
    lowest.dayRows = dayRows;
    lowest.note = data.note || "";
    lowest.updatedAt = data.updated_at || "";

    const valid = lowest.dayRows.some((d) => d.date === lowest.selectedDate);
    if (!valid) {
      let chosen = "";
      for (let i = lowest.dayRows.length - 1; i >= 0; i--) {
        const d = lowest.dayRows[i];
        if (Number(d.hit_count || 0) > 0) {
          chosen = d.date;
          break;
        }
      }
      if (!chosen) {
        chosen = lowest.dayRows[lowest.dayRows.length - 1]?.date || "";
      }
      lowest.selectedDate = chosen;
    }
    applySelectedLowestDay();
  }

  function startLowestAnalysis(force) {
    syncLowestDateInputs();
    const startEl = $("lowestStartDate");
    const endEl = $("lowestEndDate");
    const thrEl = $("lowestThresholdSelect");
    const sideEl = $("lowestSideSelect");
    const sortEl = $("lowestSortSelect");
    lowest.start = (startEl && startEl.value) || lowest.start;
    lowest.end = (endEl && endEl.value) || "";
    lowest.threshold =
      Number((thrEl && thrEl.value) || lowest.threshold) || LOWEST_THRESHOLD_DEFAULT;
    lowest.side = (sideEl && sideEl.value) || lowest.side || LOWEST_SIDE_DEFAULT;
    lowest.sort = (sortEl && sortEl.value) || lowest.sort || "dist_asc";
    if (!lowest.start) {
      lowest.error = "请选择起始日";
      renderLowestStatus();
      return;
    }
    stopLowestPoll();
    lowest.error = "";
    if (force) {
      lowest.dayRows = [];
      lowest.troughItems = [];
      lowest.peakItems = [];
      lowest.troughCount = 0;
      lowest.peakCount = 0;
      lowest.hitCount = 0;
      lowest.bothCount = 0;
      lowest.selectedDate = "";
      lowest.status = "running";
      lowest.message = "正在强制重跑…";
      lowest.note = "";
      renderLowestDays();
      renderLowestBoards();
    } else {
      lowest.status = lowest.dayRows.length ? lowest.status : "running";
      lowest.message = lowest.dayRows.length
        ? "正在确认缓存…"
        : "正在准备区间扫描…";
    }
    renderLowestStatus();
    loadLowest(!!force);
  }

  function restoreLowestState() {
    let restore = "";
    try {
      restore = new URLSearchParams(window.location.search).get("restore") || "";
    } catch (_) {
      return false;
    }
    if (restore !== "lowest") return false;
    let st = null;
    try {
      st = JSON.parse(sessionStorage.getItem("orbit:analysis-lowest") || "null");
    } catch (_) {
      st = null;
    }
    if (!st || typeof st !== "object") return false;
    analysisMode = "lowest";
    if (st.start) lowest.start = st.start;
    if (st.end) lowest.end = st.end;
    if (st.selectedDate) lowest.selectedDate = st.selectedDate;
    if (st.threshold != null) {
      lowest.threshold = Number(st.threshold) || LOWEST_THRESHOLD_DEFAULT;
    }
    if (st.side) lowest.side = st.side;
    if (st.sort) lowest.sort = st.sort;
    return true;
  }

  /* ---------- 前低/前高贴近 end ---------- */

  function applyIndustryData(data) {
    industry.dayRows = data.days || [];
    if (!industry.dayRows.some((d) => d.date === industry.selectedDate)) {
      industry.selectedDate = (industry.dayRows[0] && industry.dayRows[0].date) || "";
    }
    industry.untouched = data.untouched || [];
    industry.ranking = data.ranking || data.covered || [];
    industry.universe = data.universe_count || 0;
    industry.coveredCount = data.covered_count || 0;
    industry.untouchedCount = data.untouched_count || industry.untouched.length;
    industry.note = data.note || "";
    industry.updatedAt = data.updated_at || "";
    industry.errors = data.errors || [];
    industry.error = industry.errors.join("；");
    renderAll();
  }

  function applyPayload(payload) {
    industry.status = payload.status || "idle";
    const progress = payload.progress || {};
    if (progress.total) {
      industry.candidateCount = progress.total;
      industry.analyzedCount = progress.done || 0;
    }

    // MACD/成交量模式下只更新行业状态数据，不碰顶栏/全局 loading（避免进度串台）
    const paint = isIndustryMode();

    if (payload.status === "done" && payload.data) {
      industry.error = "";
      industry.message = "";
      if (paint) applyIndustryData(payload.data);
      else {
        industry.dayRows = payload.data.days || industry.dayRows;
        industry.untouched = payload.data.untouched || industry.untouched;
        industry.ranking = payload.data.ranking || payload.data.covered || industry.ranking;
        industry.universe = payload.data.universe_count || industry.universe;
        industry.coveredCount = payload.data.covered_count || industry.coveredCount;
        industry.untouchedCount =
          payload.data.untouched_count ||
          (payload.data.untouched || []).length ||
          industry.untouchedCount;
        industry.note = payload.data.note || industry.note;
        industry.updatedAt = payload.data.updated_at || industry.updatedAt;
        industry.errors = payload.data.errors || [];
        industry.error = industry.errors.join("；");
      }
      if (paint) {
        showLoading(false);
        showError(industry.error || "");
        setLive("live");
      }
      return;
    }

    if (payload.status === "error") {
      industry.error = payload.error || "分析失败";
      industry.message = "";
      if (paint) {
        showLoading(false);
        showError(industry.error);
        setLive("idle");
      }
      return;
    }

    if (payload.status === "running") {
      if (payload.data) {
        if (paint) applyIndustryData(payload.data);
        else {
          industry.dayRows = payload.data.days || industry.dayRows;
        }
      }
      const elapsed = payload.elapsed_sec ? ` · ${fmtNum(payload.elapsed_sec, 0)}s` : "";
      industry.message = `${payload.message || "正在分析…"}${elapsed}`;
      industry.error = "";
      if (!paint) return;
      const partial = (industry.dayRows || []).length > 0;
      showLoading(!partial, industry.message);
      setLive(partial ? "live" : "busy");
      const meta = $("marketMeta");
      if (meta) meta.textContent = partial ? industry.message : "";
    }
  }

  function stopPoll() {
    if (industry.pollTimer) {
      clearTimeout(industry.pollTimer);
      industry.pollTimer = 0;
    }
  }

  function schedulePoll() {
    stopPoll();
    industry.pollTimer = setTimeout(() => loadIndustry(false), POLL_MS);
  }

  async function loadIndustry(force) {
    if (industry.fetching && !force) return;
    industry.fetching = true;
    industry.started = true;
    industry.error = "";
    showError("");
    if (force) {
      industry.dayRows = [];
      industry.untouched = [];
      industry.ranking = [];
      industry.coveredCount = 0;
      industry.untouchedCount = 0;
      industry.selectedDate = "";
      industry.message = "正在统计每天哪些三级轮到了…";
      if (isIndustryMode()) {
        renderAll();
        showLoading(true, industry.message);
        setLive("busy");
      }
    }

    const qs = new URLSearchParams({
      days: String(industry.days),
      refresh: force ? "1" : "0",
    });

    try {
      const res = await fetch(`/api/screen/rotation?${qs}`, { cache: "no-store" });
      const json = await res.json();
      if (!json.ok) {
        throw new Error(json.error || "请求失败");
      }
      applyPayload(json.data || {});
      if (industry.status === "running" && isIndustryMode()) schedulePoll();
      else stopPoll();
    } catch (err) {
      industry.error = err.message || String(err);
      industry.status = "error";
      if (isIndustryMode()) {
        showLoading(false);
        showError(industry.error);
        setLive("idle");
      }
      stopPoll();
    } finally {
      industry.fetching = false;
    }
  }

  function bindEvents() {
    $("refreshBtn").addEventListener("click", () => {
      if (isSharesMode()) startSharesAnalysis(true);
      else if (isSarMode()) startSarAnalysis(true);
      else if (isMaMode()) startMaAnalysis(true);
      else if (isAdxMode()) startAdxAnalysis(true);
      else if (isVolumeMode()) startVolumeAnalysis(true);
      else if (isLowestMode()) startLowestAnalysis(true);
      else if (isLimitMode()) loadLimit(true);
      else loadIndustry(true);
    });

    $("industryDaysSeg").addEventListener("click", (ev) => {
      const btn = ev.target.closest("button[data-days]");
      if (!btn) return;
      const days = Number(btn.dataset.days);
      if (days === industry.days) return;
      industry.days = days;
      renderSeg();
      loadIndustry(true);
    });

    const limitDaysSeg = $("limitDaysSeg");
    if (limitDaysSeg) {
      limitDaysSeg.addEventListener("click", (ev) => {
        const btn = ev.target.closest("button[data-days]");
        if (!btn) return;
        const days = Number(btn.dataset.days);
        if (days === limit.days) return;
        limit.days = days;
        renderSeg();
        // 走缓存，不要 refresh=1（否则会重拉全部交易日）
        loadLimit(false);
      });
    }

    const limitMatrixBody = $("limitMatrixBody");
    if (limitMatrixBody) {
      limitMatrixBody.addEventListener("click", (ev) => {
        const jump = ev.target.closest("td.limit-jump");
        if (jump) {
          const row = jump.closest("tr.limit-matrix-row");
          if (!row) return;
          openLimitIndustry(row, jump.dataset.jump || "l3");
          return;
        }
        const cell = ev.target.closest("td.limit-cell");
        if (!cell) return;
        const row = cell.closest("tr.limit-matrix-row");
        if (!row) return;
        limit.selectedDate = cell.dataset.date || "";
        limit.selectedL3 = row.dataset.code || "";
        limit.selectedL3Name = row.dataset.name || "";
        limit.selectedL1Name = row.dataset.l1 || "";
        limit.selectedL2Name = row.dataset.l2 || "";
        markLimitActiveCell();
        renderLimitDetail();
        renderLimitSummary(selectedLimitDay());
      });
    }

    const limitTreeSearch = $("limitTreeSearch");
    if (limitTreeSearch) {
      limitTreeSearch.value = limit.search || "";
      limitTreeSearch.addEventListener("input", (ev) => {
        limit.search = ev.target.value || "";
        renderLimitMatrix();
      });
    }

    const limitDetailBody = $("limitDetailBody");
    if (limitDetailBody) {
      limitDetailBody.addEventListener("click", (ev) => {
        const row = ev.target.closest("tr.is-row");
        if (row) openLimitStock(row, ev);
      });
    }

    function openIndustry(row) {
      const l1 = row.dataset.l1 || "";
      const l2 = row.dataset.l2 || "";
      const l3 = row.dataset.code || "";
      const qs = new URLSearchParams();
      if (l1) qs.set("l1", l1);
      if (l2) qs.set("l2", l2);
      if (l3) qs.set("l3", l3);
      const suffix = qs.toString();
      window.location.href = suffix ? `/market?${suffix}` : "/market";
    }

    function onIndustryRowClick(ev) {
      const row = ev.target.closest("tr.is-row[data-code]");
      if (row) openIndustry(row);
    }

    $("indWaitBody").addEventListener("click", onIndustryRowClick);
    $("indAgainBody").addEventListener("click", onIndustryRowClick);
    $("indRankBody").addEventListener("click", onIndustryRowClick);

    $("rotDayRail").addEventListener("click", (ev) => {
      const btn = ev.target.closest("button[data-date]");
      if (!btn) return;
      const date = btn.dataset.date;
      if (!date || date === industry.selectedDate) return;
      industry.selectedDate = date;
      renderAll();
    });

    $("modeSeg").addEventListener("click", (ev) => {
      const btn = ev.target.closest("button[data-mode]");
      if (!btn) return;
      setAnalysisMode(btn.dataset.mode);
    });

    $("shareRefreshBtn").addEventListener("click", () => {
      // 开始分析：有缓存且参数未变则直接返回，否则按参数开跑
      startSharesAnalysis(false);
    });

    $("shareStartDate").addEventListener("change", (ev) => {
      shares.start = ev.target.value || "";
    });
    $("shareEndDate").addEventListener("change", (ev) => {
      shares.end = ev.target.value || "";
    });

    const shareMacdSelect = $("shareMacdSelect");
    if (shareMacdSelect) {
      shareMacdSelect.value = shares.macdKey;
      shareMacdSelect.addEventListener("change", (ev) => {
        applyShareMacdPreset(ev.target.value);
      });
    }

    const shareSortSelect = $("shareSortSelect");
    if (shareSortSelect) {
      shareSortSelect.value = shares.sort;
      shareSortSelect.addEventListener("change", (ev) => {
        shares.sort = ev.target.value || "default";
        applySelectedSharesDay();
        renderShareBoards();
      });
    }

    $("shareDateList").addEventListener("click", (ev) => {
      const btn = ev.target.closest("button[data-date]");
      if (!btn) return;
      const date = btn.dataset.date;
      if (!date || date === shares.selectedDate) return;
      shares.selectedDate = date;
      applySelectedSharesDay();
      renderShareDays();
      renderShareBoards();
    });

    ["shareNearBody", "shareUnderBody"].forEach((id) => {
      const body = $(id);
      if (!body) return;
      body.addEventListener("click", (ev) => {
        const tr = ev.target.closest("tr.is-row");
        if (!tr) return;
        const code = (tr.dataset.code || "").trim();
        if (!code) return;
        const name = tr.dataset.name || code;
        try {
          const sEl = $("shareStartDate");
          const eEl = $("shareEndDate");
          sessionStorage.setItem(
            "orbit:analysis-shares",
            JSON.stringify({
              start: (sEl && sEl.value) || shares.start || "",
              end: (eEl && eEl.value) || shares.end || "",
              selectedDate: shares.selectedDate || "",
              macdKey: shares.macdKey || SHARE_MACD_DEFAULT.key,
              sort: shares.sort || "default",
            })
          );
        } catch (_) {}
        const url = `/company?${new URLSearchParams({ code, name, from: "analysis" }).toString()}`;
        if (ev.metaKey || ev.ctrlKey) window.open(url, "_blank");
        else window.location.href = url;
      });
    });

    const sarRefreshBtn = $("sarRefreshBtn");
    if (sarRefreshBtn) {
      sarRefreshBtn.addEventListener("click", () => {
        startSarAnalysis(false);
      });
    }

    const sarStartDate = $("sarStartDate");
    if (sarStartDate) {
      sarStartDate.addEventListener("change", (ev) => {
        sar.start = ev.target.value || "";
      });
    }
    const sarEndDate = $("sarEndDate");
    if (sarEndDate) {
      sarEndDate.addEventListener("change", (ev) => {
        sar.end = ev.target.value || "";
      });
    }

    const sarAfSelect = $("sarAfSelect");
    if (sarAfSelect) {
      sarAfSelect.value = sar.afKey;
      sarAfSelect.addEventListener("change", (ev) => {
        applySarAfPreset(ev.target.value);
      });
    }

    const sarSortSelect = $("sarSortSelect");
    if (sarSortSelect) {
      sarSortSelect.value = sar.sort;
      sarSortSelect.addEventListener("change", (ev) => {
        sar.sort = ev.target.value || "default";
        applySelectedSarDay();
        renderSarBoards();
      });
    }

    const sarDateList = $("sarDateList");
    if (sarDateList) {
      sarDateList.addEventListener("click", (ev) => {
        const btn = ev.target.closest("button[data-date]");
        if (!btn) return;
        const date = btn.dataset.date;
        if (!date || date === sar.selectedDate) return;
        sar.selectedDate = date;
        applySelectedSarDay();
        renderSarDays();
        renderSarBoards();
      });
    }

    ["sarNearBody", "sarFlipBody"].forEach((id) => {
      const body = $(id);
      if (!body) return;
      body.addEventListener("click", (ev) => {
        const tr = ev.target.closest("tr.is-row");
        if (!tr) return;
        const code = (tr.dataset.code || "").trim();
        if (!code) return;
        const name = tr.dataset.name || code;
        try {
          const sEl = $("sarStartDate");
          const eEl = $("sarEndDate");
          sessionStorage.setItem(
            "orbit:analysis-sar",
            JSON.stringify({
              start: (sEl && sEl.value) || sar.start || "",
              end: (eEl && eEl.value) || sar.end || "",
              selectedDate: sar.selectedDate || "",
              afKey: sar.afKey || SAR_AF_DEFAULT.key,
              sort: sar.sort || "default",
            })
          );
        } catch (_) {}
        const url = `/company?${new URLSearchParams({
          code,
          name,
          from: "analysis-sar",
        }).toString()}`;
        if (ev.metaKey || ev.ctrlKey) window.open(url, "_blank");
        else window.location.href = url;
      });
    });

    const maRefreshBtn = $("maRefreshBtn");
    if (maRefreshBtn) {
      maRefreshBtn.addEventListener("click", () => {
        startMaAnalysis(false);
      });
    }

    const maStartDate = $("maStartDate");
    if (maStartDate) {
      maStartDate.addEventListener("change", (ev) => {
        ma.start = ev.target.value || "";
      });
    }
    const maEndDate = $("maEndDate");
    if (maEndDate) {
      maEndDate.addEventListener("change", (ev) => {
        ma.end = ev.target.value || "";
      });
    }

    const maSlopeSelect = $("maSlopeSelect");
    if (maSlopeSelect) {
      maSlopeSelect.value = String(ma.slopePeriod || MA_SLOPE_DEFAULT);
      maSlopeSelect.addEventListener("change", (ev) => {
        applyMaSlopePreset(ev.target.value);
      });
    }

    const maSortSelect = $("maSortSelect");
    if (maSortSelect) {
      maSortSelect.value = ma.sort;
      maSortSelect.addEventListener("change", (ev) => {
        ma.sort = ev.target.value || "default";
        applySelectedMaDay();
        renderMaBoards();
      });
    }

    const maDateList = $("maDateList");
    if (maDateList) {
      maDateList.addEventListener("click", (ev) => {
        const btn = ev.target.closest("button[data-date]");
        if (!btn) return;
        const date = btn.dataset.date;
        if (!date || date === ma.selectedDate) return;
        ma.selectedDate = date;
        applySelectedMaDay();
        renderMaDays();
        renderMaBoards();
      });
    }

    ["maNearBody", "maTouchBody"].forEach((id) => {
      const body = $(id);
      if (!body) return;
      body.addEventListener("click", (ev) => {
        const tr = ev.target.closest("tr.is-row");
        if (!tr) return;
        const code = (tr.dataset.code || "").trim();
        if (!code) return;
        const name = tr.dataset.name || code;
        try {
          const sEl = $("maStartDate");
          const eEl = $("maEndDate");
          sessionStorage.setItem(
            "orbit:analysis-ma",
            JSON.stringify({
              start: (sEl && sEl.value) || ma.start || "",
              end: (eEl && eEl.value) || ma.end || "",
              selectedDate: ma.selectedDate || "",
              slopePeriod: ma.slopePeriod || MA_SLOPE_DEFAULT,
              sort: ma.sort || "default",
            })
          );
        } catch (_) {}
        const url = `/company?${new URLSearchParams({
          code,
          name,
          from: "analysis-ma",
        }).toString()}`;
        if (ev.metaKey || ev.ctrlKey) window.open(url, "_blank");
        else window.location.href = url;
      });
    });

    const adxRefreshBtn = $("adxRefreshBtn");
    if (adxRefreshBtn) {
      adxRefreshBtn.addEventListener("click", () => {
        startAdxAnalysis(false);
      });
    }

    const adxStartDate = $("adxStartDate");
    if (adxStartDate) {
      adxStartDate.addEventListener("change", (ev) => {
        adx.start = ev.target.value || "";
      });
    }
    const adxEndDate = $("adxEndDate");
    if (adxEndDate) {
      adxEndDate.addEventListener("change", (ev) => {
        adx.end = ev.target.value || "";
      });
    }

    const adxPeriodSelect = $("adxPeriodSelect");
    if (adxPeriodSelect) {
      adxPeriodSelect.value = String(adx.period);
      adxPeriodSelect.addEventListener("change", (ev) => {
        applyAdxPeriod(ev.target.value);
      });
    }

    const adxSortSelect = $("adxSortSelect");
    if (adxSortSelect) {
      adxSortSelect.value = adx.sort;
      adxSortSelect.addEventListener("change", (ev) => {
        adx.sort = ev.target.value || "default";
        applySelectedAdxDay();
        renderAdxBoards();
      });
    }

    const adxDateList = $("adxDateList");
    if (adxDateList) {
      adxDateList.addEventListener("click", (ev) => {
        const btn = ev.target.closest("button[data-date]");
        if (!btn) return;
        const date = btn.dataset.date;
        if (!date || date === adx.selectedDate) return;
        adx.selectedDate = date;
        applySelectedAdxDay();
        renderAdxDays();
        renderAdxBoards();
      });
    }

    ["adxNearBody", "adxCrossBody"].forEach((id) => {
      const body = $(id);
      if (!body) return;
      body.addEventListener("click", (ev) => {
        const tr = ev.target.closest("tr.is-row");
        if (!tr) return;
        const code = (tr.dataset.code || "").trim();
        if (!code) return;
        const name = tr.dataset.name || code;
        try {
          const sEl = $("adxStartDate");
          const eEl = $("adxEndDate");
          sessionStorage.setItem(
            "orbit:analysis-adx",
            JSON.stringify({
              start: (sEl && sEl.value) || adx.start || "",
              end: (eEl && eEl.value) || adx.end || "",
              selectedDate: adx.selectedDate || "",
              period: adx.period || ADX_PERIOD_DEFAULT,
              sort: adx.sort || "default",
            })
          );
        } catch (_) {}
        const url = `/company?${new URLSearchParams({
          code,
          name,
          from: "analysis-adx",
        }).toString()}`;
        if (ev.metaKey || ev.ctrlKey) window.open(url, "_blank");
        else window.location.href = url;
      });
    });

    const volumeRefreshBtn = $("volumeRefreshBtn");
    if (volumeRefreshBtn) {
      volumeRefreshBtn.addEventListener("click", () => {
        startVolumeAnalysis(false);
      });
    }

    const volumeStartDate = $("volumeStartDate");
    if (volumeStartDate) {
      volumeStartDate.addEventListener("change", (ev) => {
        volume.start = ev.target.value || "";
      });
    }
    const volumeEndDate = $("volumeEndDate");
    if (volumeEndDate) {
      volumeEndDate.addEventListener("change", (ev) => {
        volume.end = ev.target.value || "";
      });
    }

    const volumeWindowSelect = $("volumeWindowSelect");
    if (volumeWindowSelect) {
      volumeWindowSelect.value = String(volume.window || VOLUME_WINDOW_DEFAULT);
      volumeWindowSelect.addEventListener("change", (ev) => {
        volume.window = Number(ev.target.value) || VOLUME_WINDOW_DEFAULT;
      });
    }

    const volumeThresholdSelect = $("volumeThresholdSelect");
    if (volumeThresholdSelect) {
      volumeThresholdSelect.value = String(volume.threshold || VOLUME_THRESHOLD_DEFAULT);
      volumeThresholdSelect.addEventListener("change", (ev) => {
        volume.threshold = Number(ev.target.value) || VOLUME_THRESHOLD_DEFAULT;
      });
    }

    const volumeSortSelect = $("volumeSortSelect");
    if (volumeSortSelect) {
      volumeSortSelect.value = volume.sort || "default";
      volumeSortSelect.addEventListener("change", (ev) => {
        volume.sort = ev.target.value || "default";
        applySelectedVolumeDay();
        renderVolumeBoards();
      });
    }

    const volumeDateList = $("volumeDateList");
    if (volumeDateList) {
      volumeDateList.addEventListener("click", (ev) => {
        const btn = ev.target.closest("button[data-date]");
        if (!btn) return;
        const date = btn.dataset.date;
        if (!date || date === volume.selectedDate) return;
        volume.selectedDate = date;
        applySelectedVolumeDay();
        renderVolumeDays();
        renderVolumeBoards();
      });
    }

    ["volumeOverBody", "volumeUnderBody"].forEach((id) => {
      const body = $(id);
      if (!body) return;
      body.addEventListener("click", (ev) => {
        const tr = ev.target.closest("tr.is-row");
        if (!tr) return;
        const code = (tr.dataset.code || "").trim();
        if (!code) return;
        const name = tr.dataset.name || code;
        try {
          const sEl = $("volumeStartDate");
          const eEl = $("volumeEndDate");
          sessionStorage.setItem(
            "orbit:analysis-volume",
            JSON.stringify({
              start: (sEl && sEl.value) || volume.start || "",
              end: (eEl && eEl.value) || volume.end || "",
              selectedDate: volume.selectedDate || "",
              window: volume.window || VOLUME_WINDOW_DEFAULT,
              threshold: volume.threshold || VOLUME_THRESHOLD_DEFAULT,
              sort: volume.sort || "default",
            })
          );
        } catch (_) {}
        const url = `/company?${new URLSearchParams({
          code,
          name,
          from: "analysis-volume",
        }).toString()}`;
        if (ev.metaKey || ev.ctrlKey) window.open(url, "_blank");
        else window.location.href = url;
      });
    });

    const lowestRefreshBtn = $("lowestRefreshBtn");
    if (lowestRefreshBtn) {
      lowestRefreshBtn.addEventListener("click", () => {
        startLowestAnalysis(false);
      });
    }

    const lowestStartDate = $("lowestStartDate");
    if (lowestStartDate) {
      lowestStartDate.addEventListener("change", (ev) => {
        lowest.start = ev.target.value || "";
      });
    }
    const lowestEndDate = $("lowestEndDate");
    if (lowestEndDate) {
      lowestEndDate.addEventListener("change", (ev) => {
        lowest.end = ev.target.value || "";
      });
    }

    const lowestThresholdSelect = $("lowestThresholdSelect");
    if (lowestThresholdSelect) {
      lowestThresholdSelect.value = String(lowest.threshold || LOWEST_THRESHOLD_DEFAULT);
      lowestThresholdSelect.addEventListener("change", (ev) => {
        lowest.threshold =
          Number(ev.target.value) || LOWEST_THRESHOLD_DEFAULT;
      });
    }

    const lowestSideSelect = $("lowestSideSelect");
    if (lowestSideSelect) {
      lowestSideSelect.value = lowest.side || LOWEST_SIDE_DEFAULT;
      lowestSideSelect.addEventListener("change", (ev) => {
        lowest.side = ev.target.value || LOWEST_SIDE_DEFAULT;
      });
    }

    const lowestSortSelect = $("lowestSortSelect");
    if (lowestSortSelect) {
      lowestSortSelect.value = lowest.sort || "dist_asc";
      lowestSortSelect.addEventListener("change", (ev) => {
        lowest.sort = ev.target.value || "dist_asc";
        applySelectedLowestDay();
        renderLowestBoards();
      });
    }

    const lowestDateList = $("lowestDateList");
    if (lowestDateList) {
      lowestDateList.addEventListener("click", (ev) => {
        const btn = ev.target.closest("button[data-date]");
        if (!btn) return;
        const date = btn.dataset.date;
        if (!date || date === lowest.selectedDate) return;
        lowest.selectedDate = date;
        applySelectedLowestDay();
        renderLowestDays();
        renderLowestBoards();
        renderLowestStatus();
      });
    }

    ["lowestTroughBody", "lowestPeakBody"].forEach((id) => {
      const body = $(id);
      if (!body) return;
      body.addEventListener("click", (ev) => {
        const tr = ev.target.closest("tr.is-row");
        if (!tr) return;
        const code = (tr.dataset.code || "").trim();
        if (!code) return;
        const name = tr.dataset.name || code;
        try {
          const sEl = $("lowestStartDate");
          const eEl = $("lowestEndDate");
          sessionStorage.setItem(
            "orbit:analysis-lowest",
            JSON.stringify({
              start: (sEl && sEl.value) || lowest.start || "",
              end: (eEl && eEl.value) || lowest.end || "",
              selectedDate: lowest.selectedDate || "",
              threshold: lowest.threshold || LOWEST_THRESHOLD_DEFAULT,
              side: lowest.side || LOWEST_SIDE_DEFAULT,
              sort: lowest.sort || "dist_asc",
            })
          );
        } catch (_) {}
        const url = `/company?${new URLSearchParams({
          code,
          name,
          from: "analysis-lowest",
        }).toString()}`;
        if (ev.metaKey || ev.ctrlKey) window.open(url, "_blank");
        else window.location.href = url;
      });
    });
  }

  function startSharesAnalysis(force) {
    syncSharesDateInputs();
    const startEl = $("shareStartDate");
    const endEl = $("shareEndDate");
    const macdEl = $("shareMacdSelect");
    shares.start = (startEl && startEl.value) || shares.start;
    shares.end = (endEl && endEl.value) || "";
    applyShareMacdPreset((macdEl && macdEl.value) || shares.macdKey);
    if (!shares.start) {
      shares.error = "请选择起始日";
      renderShareStatus();
      return;
    }
    stopSharesPoll();
    shares.error = "";
    if (force) {
      // 重新分析：清空本地展示，强制后端清缓存重跑
      shares.dayRows = [];
      shares.nearItems = [];
      shares.underItems = [];
      shares.nearCount = 0;
      shares.underCount = 0;
      shares.selectedDate = "";
      shares.status = "running";
      shares.message = "正在强制重跑…";
      shares.note = "";
      renderShareDays();
      renderShareBoards();
    } else {
      // 开始分析：保留已有表格；无数据时显示加载，有缓存则后端直接返回
      shares.status = shares.dayRows.length ? shares.status : "running";
      shares.message = shares.dayRows.length
        ? "正在确认缓存…"
        : "正在准备区间回测…";
    }
    renderShareStatus();
    loadShares(!!force);
  }

  // 从公司详情页返回时，按保存的个股分析状态还原（区间/选中日期），并复用后端缓存。
  function restoreSharesState() {
    let restore = "";
    try {
      restore = new URLSearchParams(window.location.search).get("restore") || "";
    } catch (_) {
      return false;
    }
    if (restore !== "shares") return false;
    let st = null;
    try {
      st = JSON.parse(sessionStorage.getItem("orbit:analysis-shares") || "null");
    } catch (_) {
      st = null;
    }
    if (!st || typeof st !== "object") return false;
    analysisMode = "shares";
    if (st.start) shares.start = st.start;
    if (st.end) shares.end = st.end;
    if (st.selectedDate) shares.selectedDate = st.selectedDate;
    if (st.macdKey) applyShareMacdPreset(st.macdKey);
    if (st.sort) shares.sort = st.sort;
    return true;
  }

  function restoreLimitState() {
    let restore = "";
    try {
      restore = new URLSearchParams(window.location.search).get("restore") || "";
    } catch (_) {
      return false;
    }
    if (restore !== "limit") return false;
    let st = null;
    try {
      st = JSON.parse(sessionStorage.getItem("orbit:analysis-limit") || "null");
    } catch (_) {
      st = null;
    }
    analysisMode = "limit";
    if (st && typeof st === "object") {
      if (Number(st.days) > 0) limit.days = Number(st.days);
      if (st.selectedDate) limit.selectedDate = st.selectedDate;
      if (st.selectedL3) limit.selectedL3 = st.selectedL3;
      if (st.selectedL3Name) limit.selectedL3Name = st.selectedL3Name;
      if (st.selectedL1Name) limit.selectedL1Name = st.selectedL1Name;
      if (st.selectedL2Name) limit.selectedL2Name = st.selectedL2Name;
      if (typeof st.search === "string") limit.search = st.search;
    }
    return true;
  }

  const restoredShares = restoreSharesState();
  const restoredSar = !restoredShares && restoreSarState();
  const restoredMa = !restoredShares && !restoredSar && restoreMaState();
  const restoredAdx = !restoredShares && !restoredSar && !restoredMa && restoreAdxState();
  const restoredVolume =
    !restoredShares && !restoredSar && !restoredMa && !restoredAdx && restoreVolumeState();
  const restoredLowest =
    !restoredShares &&
    !restoredSar &&
    !restoredMa &&
    !restoredAdx &&
    !restoredVolume &&
    restoreLowestState();
  const restoredLimit =
    !restoredShares &&
    !restoredSar &&
    !restoredMa &&
    !restoredAdx &&
    !restoredVolume &&
    !restoredLowest &&
    restoreLimitState();
  applyChrome();
  bindEvents();
  window.OrbitPrefetch?.boot("analysis");
  // MACD / SAR / 均线 / ADX / 成交量 / 前低不自动分析；涨跌停与行业轮动进入即拉
  if (restoredLimit) {
    loadLimit(false);
  } else if (restoredLowest) {
    startLowestAnalysis(false);
  } else if (restoredAdx) {
    startAdxAnalysis(false);
  } else if (restoredMa) {
    startMaAnalysis(false);
  } else if (restoredSar) {
    startSarAnalysis(false);
  } else if (!restoredShares && !restoredVolume) {
    syncStatusUi();
    loadIndustry(false);
  }
})();
