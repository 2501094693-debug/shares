// 资金动向前端主逻辑（结论置顶版）· 由 capital-flow 页面加载
(() => {
  "use strict";
  const API = "/api/money/national-team";
  const UP = "#ff5d6c";
  const DOWN = "#3dd68c";
  const ACCENT = "#2ad4b8";
  const MUTED = "#8494a8";
  const INK = "#e8eef7";
  const GRID = "rgba(70,210,190,0.12)";
  const LINE = "rgba(70,210,190,0.35)";
  const PALETTE = [
    "#2ad4b8", "#5b8def", "#f0b429", "#a06bff", "#ff8f5e",
    "#37c2d9", "#e05e7b", "#8ac926", "#c77dff", "#00b8a9",
  ];
  const $ = (id) => document.getElementById(id);

  function num(v) {
    if (v === null || v === undefined || v === "" || v === "-") return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  function fmtSigned(v, digits) {
    const n = num(v);
    if (n === null) return "—";
    const d = digits === undefined ? 2 : digits;
    return (n > 0 ? "+" : "") + n.toFixed(d);
  }
  function unitLabel(unit) {
    return unit === "shares" ? "亿份" : "亿";
  }
  function fmtVal(v, unit, digits) {
    const s = fmtSigned(v, digits);
    return s === "—" ? s : s + " " + unitLabel(unit);
  }
  function pctStr(pnl, base, digits) {
    const n = num(pnl);
    const b = num(base);
    if (n === null || b === null || b === 0) return "—";
    const d = digits === undefined ? 2 : digits;
    return (n / b > 0 ? "+" : "") + ((n / b) * 100).toFixed(d) + "%";
  }
  function tone(v) {
    const n = num(v);
    if (n === null || n === 0) return "";
    return n > 0 ? "up" : "down";
  }
  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  function labelOf(it) {
    const name = it.name || it.code || "";
    return it.issuer ? name + "（" + it.issuer + "）" : name;
  }
  async function getJson(url) {
    const res = await fetch(url, { cache: "no-store" });
    let body;
    try {
      body = await res.json();
    } catch (e) {
      throw new Error("接口返回非 JSON（" + res.status + "）");
    }
    if (!body || body.ok === false) {
      throw new Error((body && body.error) || "接口错误 " + res.status);
    }
    return body.data;
  }
  function showError(msg) {
    const box = $("cfError");
    if (!box) return;
    box.textContent = msg;
    box.classList.remove("hidden");
  }
  function clearError() {
    const box = $("cfError");
    if (box) box.classList.add("hidden");
  }
  function setLive(text, stateName) {
    const el = $("cfLiveDot");
    if (!el) return;
    el.textContent = text;
    el.dataset.state = stateName === "ok" ? "live" : stateName;
  }
  function renderNotice(data) {
    const box = $("cfNotice");
    if (!box) return;
    if (data && data.__nullHeavy) {
      box.textContent = "部分交易日交易所份额尚未披露，对应点位留空；净申购按相邻已披露交易日差分估算，越早的区间数据可能越稀疏。";
      box.classList.remove("hidden");
    } else {
      box.classList.add("hidden");
      box.textContent = "";
    }
  }

  // ===== 外资龙虎榜席位：三个子模块（高盛 / 瑞银 / 摩根大通） =====
  const FS_API = "/api/money/foreign-seat";
  const FS_ENTITIES = [
    { entity: "gs", label: "高盛", full: "高盛(中国)证券" },
    { entity: "ubs", label: "瑞银", full: "瑞银证券" },
    { entity: "jpm", label: "摩根大通", full: "摩根大通证券(中国)" },
  ];
  const fsState = {
    loaded: false,
    loading: null,
    entity: "gs",
    days: 5,
    overview: null,
    movers: null,
    nationalMeta: undefined,
  };

  function fsToneClass(v) {
    const n = num(v);
    if (n === null || n === 0) return "";
    return n > 0 ? "cf-fs-up" : "cf-fs-down";
  }

  function fsYi(v, digits) {
    const n = num(v);
    if (n === null) return "—";
    const d = digits === undefined ? 3 : digits;
    return fmtSigned(n / 1e8, d);
  }

  function fsYiCell(v, digits) {
    const n = num(v);
    const d = digits === undefined ? 3 : digits;
    const cls = fsToneClass(n);
    return '<td class="num' + (cls ? " " + cls : "") + '">' +
      esc(fmtSigned(n === null ? null : n / 1e8, d)) + "</td>";
  }

  function fsEntityMeta(ent) {
    return FS_ENTITIES.find((x) => x.entity === ent) || { entity: ent, label: ent, full: ent };
  }

  function fsProfileOf(ov, ent) {
    return ((ov && ov.profiles) || []).find((p) => p && p.entity === ent && !p.error) || {};
  }

  function fsSummaryOf(ov, ent) {
    const sums = ((ov && ov.daily) || {}).summary || [];
    return sums.find((s) => s && s.entity === ent) || {};
  }

  function fsRowsOf(ov, ent) {
    const rows = ((ov && ov.daily) || {}).rows || [];
    return rows.filter((r) => r && r.entity === ent);
  }

  const FS_FLOW_KEYS = [
    { key: "pure_buy", label: "基本上纯买" },
    { key: "pure_sell", label: "基本上纯卖" },
    { key: "mixed", label: "买卖都有" },
  ];

  function fsBuckets() {
    return ((fsState.movers || {}).buckets) || {};
  }

  function fsBucketOf(key) {
    return fsBuckets()[key] || {};
  }

  function fsPctTxt(v, digits) {
    const n = num(v);
    if (n === null) return "—";
    const d = digits === undefined ? 2 : digits;
    const sign = n > 0 ? "+" : "";
    return sign + n.toFixed(d) + "%";
  }

  function fsWinRateTxt(v) {
    const n = num(v);
    return n === null ? "—" : n.toFixed(1) + "%";
  }

  function fsFollowOf(p, key) {
    const item = (p.follow_success || {})[key];
    if (!item) return "—";
    const n = num(item.follow_success_rate);
    return n === null ? "—" : n.toFixed(1) + "%";
  }

  function fsFollowCount(p, key) {
    const item = (p.follow_success || {})[key];
    const n = item ? num(item.main_buy_count) : null;
    return n === null ? "" : "（" + n + "次）";
  }

  function fsDaysTabsHtml() {
    const items = [5, 20, 60];
    return '<div class="cf-seg cf-seg-sm" aria-label="统计区间">' +
      items.map((d) => '<button type="button" data-fs-days="' + d + '"' +
        (fsState.days === d ? ' class="is-active"' : "") + ">近" + d + "日</button>").join("") +
      "</div>";
  }

  function fsFlowBucketTable(bucket) {
    const rows = (bucket && bucket.rows) || [];
    return '<div class="cf-fs-table-wrap"><table class="cf-fs-table"><thead><tr>' +
      "<th>日期</th><th>代码</th><th>名称</th>" +
      '<th class="num">买入(亿)</th><th class="num">卖出(亿)</th><th class="num">净额(亿)</th>' +
      '<th class="num">次日涨跌</th>' +
      "</tr></thead><tbody>" +
      (rows.length
        ? rows.map((r) => {
            const d1 = num(r.d1);
            return "<tr>" +
              '<td class="cf-fs-mono">' + esc(r.date || "") + "</td>" +
              '<td class="cf-fs-mono">' + esc(r.code || "") + "</td>" +
              '<td><span class="cf-fs-name">' + esc(r.stock_name || "") + "</span></td>" +
              fsYiCell(r.buy) + fsYiCell(r.sell) + fsYiCell(r.net) +
              '<td class="num' + (fsToneClass(d1) ? " " + fsToneClass(d1) : "") + '">' +
                esc(fsPctTxt(d1)) + "</td>" +
            "</tr>";
          }).join("")
        : '<tr><td colspan="7" class="cf-fs-empty">暂无数据（可点「回补历史」或「刷新数据」）</td></tr>') +
      "</tbody></table></div>";
  }

  function fsFlowSectionHtml() {
    const mv = fsState.movers || {};
    const thr = num(mv.threshold);
    const thrTxt = thr === null ? "90%" : Math.round(thr * 100) + "%";
    const thrLow = thr === null ? "10%" : Math.round((1 - thr) * 100) + "%";
    let total = 0;
    FS_FLOW_KEYS.forEach((x) => { total += num(fsBucketOf(x.key).count) || 0; });
    const hint = "近" + (num(mv.days) || fsState.days) + " 个有落盘交易日 · 共 " + total +
      " 条 · 买占比≥" + thrTxt + " 算纯买 / ≤" + thrLow + " 算纯卖 · 次日买入胜率按 d1>0";

    const cards = '<div class="cf-fs-flow-cards">' +
      FS_FLOW_KEYS.map((x) => {
        const b = fsBucketOf(x.key);
        const win = num(b.win_rate);
        const winCls = win === null ? "" : (win >= 50 ? "cf-fs-up" : "cf-fs-down");
        const winW = win === null ? 0 : Math.max(0, Math.min(100, win));
        return '<div class="cf-fs-flow-card is-' + esc(x.key) + '" data-flow="' + esc(x.key) + '">' +
          '<div class="cf-fs-flow-card-top">' +
            '<div class="cf-fs-flow-label">' + esc(b.label || x.label) + "</div>" +
            '<div class="cf-fs-flow-sub">次日买入胜率</div>' +
          "</div>" +
          '<div class="cf-fs-flow-win-row">' +
            '<div class="cf-fs-flow-win ' + winCls + '">' + esc(fsWinRateTxt(b.win_rate)) + "</div>" +
            '<div class="cf-fs-flow-gauge"><i class="' + winCls + '" style="width:' + winW.toFixed(1) + '%"></i></div>' +
          "</div>" +
          '<div class="cf-fs-flow-metrics">' +
            '<div><span class="k">上榜条数</span><span class="v">' +
              esc(String(num(b.count) || 0)) + "</span></div>" +
            '<div><span class="k">有效样本</span><span class="v">' +
              esc(String(num(b.sample_n) || 0)) +
              (num(b.win_n) !== null ? " / 胜 " + (num(b.win_n) || 0) : "") +
              "</span></div>" +
            '<div><span class="k">平均次日</span><span class="v ' + fsToneClass(b.avg_d1) + '">' +
              esc(fsPctTxt(b.avg_d1, 2)) + "</span></div>" +
          "</div></div>";
      }).join("") +
      "</div>";

    const tables = '<div class="cf-fs-flow-blocks">' +
      FS_FLOW_KEYS.map((x) => {
        const b = fsBucketOf(x.key);
        return '<div class="cf-fs-flow-block is-' + esc(x.key) + '">' +
          '<div class="cf-fs-flow-block-head">' +
            "<strong>" + esc(b.label || x.label) + "</strong>" +
            '<span class="cf-hint">' + esc(String(num(b.count) || 0)) + " 条 · 胜率 " +
              esc(fsWinRateTxt(b.win_rate)) + "</span>" +
          "</div>" +
          fsFlowBucketTable(b) +
        "</div>";
      }).join("") +
      "</div>";

    return { hint: hint, body: cards + tables };
  }

  function fsPanelHtml(ent) {
    const meta = fsEntityMeta(ent);
    const ov = fsState.overview || {};
    const daily = ov.daily || {};
    const p = fsProfileOf(ov, ent);
    const s = fsSummaryOf(ov, ent);
    const rows = fsRowsOf(ov, ent);
    const dayHint = daily.date || "";
    const org = p.orgcode || "";
    const dept = p.department_name || "";
    const heroNote = dept
      ? "营业部：" + esc(dept) + (org ? "（" + esc(org) + "）" : "")
      : (org ? "orgcode：" + esc(org) : "");
    const dailyMatched = num(daily.matched) || 0;
    const flow = fsFlowSectionHtml();

    const hero =
      '<div class="cf-fs-hero">' +
        '<div class="cf-fs-hero-main ' + fsToneClass(s.net_amt) + '">' +
          '<div class="cf-fs-hero-head">' +
            '<span class="cf-fs-hero-kicker">当日净额</span>' +
            (dayHint ? '<span class="cf-fs-hero-date">' + esc(dayHint) + '</span>' : "") +
          "</div>" +
          '<div class="cf-fs-net ' + fsToneClass(s.net_amt) + '">' + esc(fsYi(s.net_amt, 3)) +
            '<span class="cf-fs-unit">亿</span></div>' +
          '<div class="cf-fs-hero-pills">' +
            '<span class="cf-fs-pill">命中 <b>' + esc(String(num(s.hit_count) || 0)) + '</b> 条</span>' +
            '<span class="cf-fs-pill"><b>' + esc(String(num(s.stock_count) || 0)) + '</b> 只个股</span>' +
          "</div>" +
        "</div>" +
        '<div class="cf-fs-stats">' +
          '<div class="cf-fs-stat"><span class="cf-fs-stat-k">近1年上榜次数</span><span class="cf-fs-stat-v">' +
            esc(num(p.year_list_count) === null ? "—" : String(p.year_list_count)) + "</span></div>" +
          '<div class="cf-fs-stat"><span class="cf-fs-stat-k">跟买成功率(近1年)</span><span class="cf-fs-stat-v">' +
            esc(fsFollowOf(p, "1y")) + esc(fsFollowCount(p, "1y")) + "</span></div>" +
          '<div class="cf-fs-stat"><span class="cf-fs-stat-k">跟买成功率(近3月)</span><span class="cf-fs-stat-v">' +
            esc(fsFollowOf(p, "3m")) + esc(fsFollowCount(p, "3m")) + "</span></div>" +
        "</div>" +
      "</div>";

    const dailyTable =
      '<div class="cf-fs-table-wrap"><table class="cf-fs-table"><thead><tr>' +
        "<th>代码</th><th>名称</th><th>行业</th><th>席位营业部</th><th>方向</th>" +
        '<th class="num">买入(亿)</th><th class="num">卖出(亿)</th><th class="num">净额(亿)</th><th>上榜原因</th>' +
      "</tr></thead><tbody>" +
      (rows.length
        ? rows.map((r) => {
            const sideTxt = r.side === "buy" ? "买入榜" : "卖出榜";
            const sideCls = r.side === "buy" ? "buy" : "sell";
            return '<tr class="cf-fs-tr is-' + sideCls + '">' +
              '<td class="cf-fs-mono">' + esc(r.code || "") + "</td>" +
              '<td><span class="cf-fs-name">' + esc(r.stock_name || "") + "</span></td>" +
              "<td>" + esc(r.industry || "—") + "</td>" +
              '<td class="cf-fs-dept">' + esc(r.dept || "") + "</td>" +
              '<td><span class="cf-fs-badge ' + sideCls + '">' + sideTxt + "</span></td>" +
              fsYiCell(r.buy) + fsYiCell(r.sell) + fsYiCell(r.net) +
              '<td class="cf-fs-reason">' + esc(r.reason || "") + "</td>" +
            "</tr>";
          }).join("")
        : '<tr><td colspan="9" class="cf-fs-empty">' +
          esc(dailyMatched === 0 ? "当日暂无命中（非交易日或龙虎榜尚未披露）" : "该实体当日无命中记录") +
          "</td></tr>") +
      "</tbody></table></div>";

    return "" +
      '<section class="cf-panel cf-fs-panel">' +
        '<header class="cf-sec-head">' +
          '<div class="cf-sec-title"><h2>' + esc(meta.full) + " · 龙虎榜席位</h2>" +
            '<span class="cf-hint">' + heroNote + " · 仅近似追踪该外资券商营业部通道，非机构本体持仓，仅供参考</span></div>" +
        "</header>" +
        hero +
      "</section>" +
      '<section class="cf-panel cf-fs-panel">' +
        '<header class="cf-sec-head"><div class="cf-sec-title"><h2>当日命中明细</h2>' +
          '<span class="cf-hint">' + esc(dayHint || "最新交易日") + " · 命中 " + rows.length + " 条</span></div></header>" +
        dailyTable +
      "</section>" +
      '<section class="cf-panel cf-fs-panel">' +
        '<header class="cf-sec-head"><div class="cf-sec-title"><h2>龙虎榜 · 三分类 + 次日买入胜率</h2>' +
          '<span class="cf-hint">' + esc(flow.hint) + "</span></div>" +
          '<div class="cf-net-tools">' + fsDaysTabsHtml() +
            '<button class="btn cf-fs-backfill" type="button" title="按交易日回补东财龙虎榜命中（单次最多 10 日，可能较慢）">回补历史</button>' +
          "</div></header>" +
        '<div class="cf-fs-flow-body">' + flow.body + "</div>" +
      "</section>";
  }

  function fsRenderSubTabs() {
    const tabs = $("cfForeignSubTabs");
    if (!tabs) return;
    tabs.querySelectorAll("button[data-fs-entity]").forEach((b) => {
      b.classList.toggle("is-active", (b.dataset.fsEntity || "") === fsState.entity);
    });
  }

  function fsRenderAll() {
    fsRenderSubTabs();
    const box = $("cfForeignBody");
    if (!box) return;
    if (!fsState.overview) {
      box.innerHTML = '<div class="cf-fs-empty">加载中…</div>';
      return;
    }
    box.innerHTML = fsPanelHtml(fsState.entity);
  }

  function fsRenderMeta() {
    const ov = fsState.overview || {};
    const daily = ov.daily || {};
    const metaEl = $("cfMeta");
    if (!metaEl) return;
    const bits = ["外资席位 · " + fsEntityMeta(fsState.entity).label];
    if (daily.date) bits.unshift("交易日 " + daily.date);
    metaEl.textContent = bits.join(" · ");
  }

  async function fsFetchOverview(refresh) {
    const ov = await getJson(FS_API + "/overview" + (refresh ? "?refresh=1" : ""));
    fsState.overview = ov || {};
    fsRenderAll();
    fsRenderMeta();
  }

  async function fsFetchMovers(refresh) {
    const q = "days=" + encodeURIComponent(fsState.days) +
      "&entity=" + encodeURIComponent(fsState.entity || "") +
      (refresh ? "&refresh=1" : "");
    const mv = await getJson(FS_API + "/movers?" + q);
    fsState.movers = mv || {};
    fsRenderAll();
  }

  async function fsLoadAll(refresh) {
    try {
      clearError();
      setLive("SYNC", "idle");
      await Promise.all([fsFetchOverview(refresh), fsFetchMovers(refresh)]);
      fsState.loaded = true;
      setLive("LIVE", "ok");
    } catch (err) {
      setLive("ERR", "err");
      const msg = err && err.message ? err.message : String(err);
      showError("外资席位加载失败: " + msg);
      const failBox = $("cfForeignBody");
      if (failBox) failBox.innerHTML = '<div class="cf-fs-empty">加载失败：' + esc(msg) + "</div>";
    } finally {
      fsState.loading = null;
    }
  }

  function fsEnsureLoaded(refresh) {
    if (fsState.loaded && !refresh) return Promise.resolve();
    if (fsState.loading && !refresh) return fsState.loading;
    fsState.loading = fsLoadAll(refresh);
    return fsState.loading;
  }

  function fsBackfill(btn) {
    if (!btn || btn.disabled) return;
    const days = Math.max(1, Math.min(fsState.days, 10));
    const old = btn.textContent;
    btn.disabled = true;
    btn.textContent = "回补中…";
    getJson(FS_API + "/backfill?days=" + days)
      .then(() => {
        fsState.loaded = false;
        return fsLoadAll(false);
      })
      .catch((err) => {
        const msg = err && err.message ? err.message : String(err);
        showError("回补历史失败: " + msg);
      })
      .finally(() => {
        btn.disabled = false;
        btn.textContent = old;
      });
  }

  function fsBind() {
    const foreignPanel = $("cfModuleForeign");
    if (foreignPanel) {
      foreignPanel.addEventListener("click", (ev) => {
        const subBtn = ev.target.closest("#cfForeignSubTabs button[data-fs-entity]");
        if (subBtn) {
          const ent = subBtn.dataset.fsEntity || "gs";
          if (ent === fsState.entity) return;
          fsState.entity = ent;
          fsRenderAll();
          fsRenderMeta();
          fsFetchMovers(false).catch((err) => {
            const msg = err && err.message ? err.message : String(err);
            showError("外资龙虎榜加载失败: " + msg);
          });
          return;
        }
        const daysBtn = ev.target.closest("button[data-fs-days]");
        if (daysBtn) {
          const days = Number(daysBtn.dataset.fsDays) || 5;
          if (days === fsState.days) return;
          fsState.days = days;
          fsRenderAll();
          fsFetchMovers(false).catch((err) => {
            const msg = err && err.message ? err.message : String(err);
            showError("外资龙虎榜加载失败: " + msg);
          });
          return;
        }
        const backfillBtn = ev.target.closest(".cf-fs-backfill");
        if (backfillBtn) fsBackfill(backfillBtn);
      });
    }

    const moduleTabs = $("cfModuleTabs");
    if (moduleTabs) {
      moduleTabs.addEventListener("click", (ev) => {
        const btn = ev.target.closest(".cf-module-tab");
        if (!btn) return;
        const mod = btn.dataset.module || "";
        if (mod === "foreign") {
          const metaEl = $("cfMeta");
          if (metaEl && fsState.nationalMeta === undefined) {
            fsState.nationalMeta = metaEl.textContent || "";
          }
          fsEnsureLoaded(false);
        } else if (mod === "national") {
          const metaEl = $("cfMeta");
          if (metaEl) metaEl.textContent = fsState.nationalMeta || "";
        }
      });
    }

    const refreshBtn = $("cfRefreshBtn");
    if (refreshBtn) {
      refreshBtn.addEventListener("click", () => {
        const panel = $("cfModuleForeign");
        if (panel && !panel.classList.contains("hidden")) fsEnsureLoaded(true);
      });
    }
  }

  function fsInit() {
    fsBind();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", fsInit);
  } else {
    fsInit();
  }

  // ===== 游资动向（东财龙虎榜营业部席位）=====
  const HM_API = "/api/money/hot-money";
  const HM_HORIZONS = [
    { key: "d1", label: "次日" },
    { key: "d2", label: "2日" },
    { key: "d5", label: "5日" },
    { key: "d10", label: "10日" },
  ];
  const hmState = {
    loaded: false,
    loading: null,
    days: 10,
    horizon: "d1",
    minSamples: 5,
    top: 20,
    data: null,
    detailDept: "",
    detail: null,
    detailLoading: false,
  };

  function hmHorizonLabel(h) {
    const f = HM_HORIZONS.find((x) => x.key === h);
    return f ? f.label : "次日";
  }
  function hmShortDept(name) {
    let t = String(name || "");
    t = t.replace(/股份有限公司/g, "").replace(/有限责任公司/g, "").replace(/有限公司/g, "");
    return t || String(name || "");
  }
  function hmWinText(v) {
    const n = num(v);
    return n === null ? "—" : n.toFixed(1) + "%";
  }
  function hmWinCls(v) {
    const n = num(v);
    if (n === null) return "";
    return n >= 50 ? "cf-fs-up" : "cf-fs-down";
  }
  function hmAmtCell(yi) {
    const n = num(yi);
    return '<td class="num">' + (n === null ? "—" : fmtSigned(n, 2)) + "</td>";
  }
  function hmNetCell(yi) {
    const n = num(yi);
    const cls = n === null || n === 0 ? "" : (n > 0 ? "cf-fs-up" : "cf-fs-down");
    return '<td class="num' + (cls ? " " + cls : "") + '">' + (n === null ? "—" : fmtSigned(n, 2)) + "</td>";
  }
  function hmYiCell(v, digits) {
    const n = num(v);
    const d = digits === undefined ? 3 : digits;
    const cls = n === null || n === 0 ? "" : (n > 0 ? "cf-fs-up" : "cf-fs-down");
    return '<td class="num' + (cls ? " " + cls : "") + '">' + (n === null ? "—" : fmtSigned(n / 1e8, d)) + "</td>";
  }
  function hmPctCell(v) {
    const n = num(v);
    const cls = n === null || n === 0 ? "" : (n > 0 ? "cf-fs-up" : "cf-fs-down");
    return '<td class="num' + (cls ? " " + cls : "") + '">' + (n === null ? "—" : fmtSigned(n, 2) + "%") + "</td>";
  }
  function hmWinGauge(v) {
    const n = num(v);
    const w = n === null ? 0 : Math.max(0, Math.min(100, n));
    const cls = hmWinCls(v);
    return '<td><div class="cf-fs-flow-gauge cf-hm-gauge"><i class="' + cls + '" style="width:' + w.toFixed(1) + '%"></i></div></td>';
  }

  function hmBoardTable(rows, kind) {
    const isWin = kind !== "volume";
    const head = isWin
      ? '<th>#</th><th>游资营业部</th><th class="num">胜率</th><th>胜率条</th>' +
        '<th class="num">样本</th><th class="num">上榜</th>' +
        '<th class="num">成交额(亿)</th><th class="num">净额(亿)</th>'
      : '<th>#</th><th>游资营业部</th><th class="num">成交额(亿)</th><th class="num">净额(亿)</th>' +
        '<th class="num">上榜</th><th class="num">胜率</th><th class="num">样本</th>';
    const body = (rows || []).map((s, i) => {
      const dept = esc(s.dept || "");
      const rank = '<span class="cf-hm-rank' + (i < 3 ? " is-top" : "") + '">' + (i + 1) + "</span>";
      if (isWin) {
        return '<tr class="cf-hm-row" data-hm-dept="' + dept + '">' +
          "<td>" + rank + "</td>" +
          '<td class="cf-fs-dept">' + dept + "</td>" +
          '<td class="num ' + hmWinCls(s.win_rate) + '">' + esc(hmWinText(s.win_rate)) + "</td>" +
          hmWinGauge(s.win_rate) +
          '<td class="num">' + esc(String(num(s.sample) ?? 0)) + "</td>" +
          '<td class="num">' + esc(String(num(s.appear) ?? 0)) + "</td>" +
          hmAmtCell(s.amount_yi) + hmNetCell(s.net_yi) +
          "</tr>";
      }
      return '<tr class="cf-hm-row" data-hm-dept="' + dept + '">' +
        "<td>" + rank + "</td>" +
        '<td class="cf-fs-dept">' + dept + "</td>" +
        hmAmtCell(s.amount_yi) + hmNetCell(s.net_yi) +
        '<td class="num">' + esc(String(num(s.appear) ?? 0)) + "</td>" +
        '<td class="num ' + hmWinCls(s.win_rate) + '">' + esc(hmWinText(s.win_rate)) + "</td>" +
        '<td class="num">' + esc(String(num(s.sample) ?? 0)) + "</td>" +
        "</tr>";
    }).join("");
    const empty = '<tr><td colspan="8" class="cf-fs-empty">暂无数据（可点「回补历史」或「刷新数据」）</td></tr>';
    return '<div class="cf-fs-table-wrap"><table class="cf-fs-table cf-hm-table"><thead><tr>' +
      head + "</tr></thead><tbody>" + (body || empty) + "</tbody></table></div>";
  }

  function hmBoardSection(title, tagKey, tagText, hint, rows, kind) {
    return '<section class="cf-fs-panel cf-panel">' +
      '<header class="cf-sec-head"><div class="cf-sec-title"><h2>' + esc(title) +
        '<span class="cf-hm-tag is-' + tagKey + '">' + esc(tagText) + "</span></h2>" +
        '<span class="cf-hint">' + esc(hint) + "</span></div></header>" +
      '<div class="cf-hm-board">' + hmBoardTable(rows, kind) + "</div>" +
      "</section>";
  }

  function hmRenderAll() {
    hmRenderMeta();
    const box = $("cfHmBody");
    if (!box) return;
    const d = hmState.data;
    if (!d) {
      box.innerHTML = '<div class="cf-fs-empty">加载中…</div>';
      return;
    }
    const dates = d.dates || [];
    const rangeTxt = dates.length ? dates[0] + " ~ " + dates[dates.length - 1] : "—";
    const vol0 = (d.volume_top || [])[0];
    const win0 = (d.win_top || [])[0];
    const kpis = [
      { k: "统计区间", v: dates.length ? "近 " + dates.length + " 日" : "—", s: rangeTxt },
      { k: "覆盖游资席位", v: (num(d.matched_seats) ?? 0) + " 家", s: "按营业部席位统计 · 已剔除机构/陆股通" },
      {
        k: "成交额榜首", small: true,
        v: vol0 ? hmShortDept(vol0.dept) : "—",
        s: vol0 ? ("成交 " + (num(vol0.amount_yi) ?? 0).toFixed(2) + " 亿 · 胜率 " + hmWinText(vol0.win_rate)) : "暂无数据",
      },
      {
        k: "胜率榜首（≥" + (num(d.min_samples) ?? hmState.minSamples) + "）", small: true,
        v: win0 ? hmWinText(win0.win_rate) : "—",
        s: win0 ? (hmShortDept(win0.dept) + " · 样本 " + (num(win0.sample) ?? 0)) : "样本不足",
      },
    ];
    const kpiHtml = '<div class="cf-fs-stats cf-hm-kpis">' + kpis.map((k) =>
      '<div class="cf-fs-stat"><span class="cf-fs-stat-k">' + esc(k.k) + "</span>" +
      '<span class="cf-fs-stat-v' + (k.small ? " is-small" : "") + '">' + esc(k.v) + "</span>" +
      '<span class="cf-fs-stat-s">' + esc(k.s || "") + "</span></div>"
    ).join("") + "</div>";

    const hLabel = hmHorizonLabel(d.horizon || hmState.horizon);
    const minS = num(d.min_samples) ?? hmState.minSamples;
    const volSection = hmBoardSection(
      "成交额最大的游资", "volume", "成交额榜",
      "按席位累计成交额（买+卖）降序 · 附" + hLabel + "胜率",
      d.volume_top, "volume"
    );
    const winTopSection = hmBoardSection(
      "胜率最高的游资", "win-top", "胜率榜 · 高",
      "净买入后" + hLabel + "涨跌幅 > 0 的占比降序 · 样本 ≥ " + minS,
      d.win_top, "winTop"
    );
    const winBottomSection = hmBoardSection(
      "胜率最低的游资", "win-bottom", "胜率榜 · 低",
      "净买入后" + hLabel + "涨跌幅 > 0 的占比升序 · 样本 ≥ " + minS,
      d.win_bottom, "winBottom"
    );

    box.innerHTML = kpiHtml + volSection + winTopSection + winBottomSection;
    hmRenderDetail();
  }

  function hmRenderDetail() {
    const box = $("cfHmDetail");
    if (!box) return;
    if (!hmState.detailDept) {
      box.innerHTML = "";
      return;
    }
    const dept = hmState.detailDept;
    const closeBtn = '<button class="btn cf-hm-close" type="button" data-hm-close="1">关闭明细</button>';
    if (hmState.detailLoading || !hmState.detail) {
      box.innerHTML = '<section class="cf-fs-panel cf-panel">' +
        '<div class="cf-hm-detail-head"><div class="cf-sec-title"><h2>' + esc(hmShortDept(dept)) +
        '</h2><span class="cf-hint">席位明细 · 加载中…</span></div>' + closeBtn + "</div>" +
        '<div class="cf-fs-empty">加载中…</div></section>';
      return;
    }
    const dt = hmState.detail;
    if (dt.error) {
      box.innerHTML = '<section class="cf-fs-panel cf-panel">' +
        '<div class="cf-hm-detail-head"><div class="cf-sec-title"><h2>' + esc(hmShortDept(dept)) +
        '</h2><span class="cf-hint">席位明细</span></div>' + closeBtn + "</div>" +
        '<div class="cf-fs-empty">加载失败：' + esc(dt.error) + "</div></section>";
      return;
    }
    const stat = dt.stat || {};
    const rows = dt.rows || [];
    const chips = [
      { k: "成交额", v: (num(stat.amount_yi) ?? 0).toFixed(2) + " 亿", cls: "" },
      { k: "上榜次数", v: String(num(stat.appear) ?? 0), cls: "" },
      { k: "覆盖股票", v: String(num(stat.stock_count) ?? 0), cls: "" },
      { k: "胜率（样本 " + (num(stat.sample) ?? 0) + "）", v: hmWinText(stat.win_rate), cls: hmWinCls(stat.win_rate) },
      { k: "平均" + (hmHorizonLabel(dt.horizon || hmState.horizon)) + "涨跌", v: hmPctTxt(stat.avg_fwd), cls: num(stat.avg_fwd) === null ? "" : (num(stat.avg_fwd) > 0 ? "cf-fs-up" : (num(stat.avg_fwd) < 0 ? "cf-fs-down" : "")) },
    ];
    const chipHtml = '<div class="cf-hm-detail-chips">' + chips.map((c) =>
      '<span class="cf-hm-chip">' + esc(c.k) + ' <b class="' + c.cls + '">' + esc(c.v) + "</b></span>"
    ).join("") + "</div>";
    const tableHead = "<th>日期</th><th>代码</th><th>名称</th><th>方向</th>" +
      '<th class="num">买入(亿)</th><th class="num">卖出(亿)</th><th class="num">净额(亿)</th>' +
      '<th class="num">次日</th><th class="num">5日</th><th>上榜原因</th>';
    const tableBody = rows.length
      ? rows.map((r) => {
          const sideTxt = r.side === "buy" ? "买入榜" : (r.side === "sell" ? "卖出榜" : "—");
          const sideCls = r.side === "buy" ? "buy" : (r.side === "sell" ? "sell" : "");
          const badge = sideCls ? '<span class="cf-fs-badge ' + sideCls + '">' + sideTxt + "</span>" : "—";
          return "<tr>" +
            '<td class="cf-fs-mono">' + esc(r.date || "") + "</td>" +
            '<td class="cf-fs-mono">' + esc(r.code || "") + "</td>" +
            '<td><span class="cf-fs-name">' + esc(r.stock_name || "") + "</span></td>" +
            "<td>" + badge + "</td>" +
            hmYiCell(r.buy) + hmYiCell(r.sell) + hmYiCell(r.net) +
            hmPctCell(r.d1) + hmPctCell(r.d5) +
            '<td class="cf-fs-reason">' + esc(r.reason || "") + "</td>" +
            "</tr>";
        }).join("")
      : '<tr><td colspan="10" class="cf-fs-empty">该席位近 ' + (num(dt.days) ?? 0) + " 日无明细记录</td></tr>";
    box.innerHTML = '<section class="cf-fs-panel cf-panel">' +
      '<div class="cf-hm-detail-head"><div class="cf-sec-title"><h2>' + esc(hmShortDept(dept)) +
      '</h2><span class="cf-hint">近 ' + (num(dt.days) ?? 0) + " 日席位明细 · 共 " + rows.length + " 条</span></div>" +
      closeBtn + "</div>" + chipHtml +
      '<div class="cf-fs-table-wrap" style="padding:0 18px 16px"><table class="cf-fs-table cf-hm-table">' +
      "<thead><tr>" + tableHead + "</tr></thead><tbody>" + tableBody + "</tbody></table></div>" +
      "</section>";
  }
  function hmPctTxt(v) {
    const n = num(v);
    return n === null ? "—" : fmtSigned(n, 2) + "%";
  }

  function hmRenderMeta() {
    const metaEl = $("cfMeta");
    if (!metaEl) return;
    const d = hmState.data || {};
    const dates = d.dates || [];
    const bits = ["游资 · 近" + (dates.length || hmState.days) + "日", "胜率 " + hmHorizonLabel(d.horizon || hmState.horizon)];
    if (dates.length) bits.unshift("区间 " + dates[0] + " ~ " + dates[dates.length - 1]);
    metaEl.textContent = bits.join(" · ");
  }

  async function hmFetchRankings(refresh) {
    const q = "days=" + encodeURIComponent(hmState.days) +
      "&top=" + encodeURIComponent(hmState.top) +
      "&horizon=" + encodeURIComponent(hmState.horizon) +
      "&min_samples=" + encodeURIComponent(hmState.minSamples) +
      (refresh ? "&refresh=1" : "");
    const d = await getJson(HM_API + "/rankings?" + q);
    hmState.data = d || {};
    hmRenderAll();
  }

  async function hmLoadAll(refresh) {
    try {
      clearError();
      setLive("SYNC", "idle");
      await hmFetchRankings(refresh);
      hmState.loaded = true;
      setLive("LIVE", "ok");
    } catch (err) {
      setLive("ERR", "err");
      const msg = err && err.message ? err.message : String(err);
      showError("游资数据加载失败: " + msg);
      const box = $("cfHmBody");
      if (box) box.innerHTML = '<div class="cf-fs-empty">加载失败：' + esc(msg) + "</div>";
    } finally {
      hmState.loading = null;
    }
  }

  function hmEnsureLoaded(refresh) {
    if (hmState.loaded && !refresh) return Promise.resolve();
    if (hmState.loading && !refresh) return hmState.loading;
    hmState.loading = hmLoadAll(refresh);
    return hmState.loading;
  }

  async function hmLoadDetail(dept) {
    if (!dept) return;
    hmState.detailDept = dept;
    hmState.detail = null;
    hmState.detailLoading = true;
    hmRenderDetail();
    const el = $("cfHmDetail");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    const days = hmState.days;
    try {
      const dt = await getJson(
        HM_API + "/seat/" + encodeURIComponent(dept) +
        "?days=" + days + "&horizon=" + encodeURIComponent(hmState.horizon)
      );
      if (hmState.detailDept !== dept) return;
      hmState.detail = dt || {};
    } catch (err) {
      if (hmState.detailDept !== dept) return;
      hmState.detail = { error: err && err.message ? err.message : String(err), rows: [] };
    } finally {
      if (hmState.detailDept === dept) {
        hmState.detailLoading = false;
        hmRenderDetail();
      }
    }
  }

  function hmBackfill(btn) {
    if (!btn || btn.disabled) return;
    const days = Math.min(hmState.days, 20);
    const old = btn.textContent;
    btn.disabled = true;
    btn.textContent = "回补中…";
    getJson(HM_API + "/scan?days=" + days + "&force=1")
      .then(() => {
        hmState.loaded = false;
        return hmLoadAll(false);
      })
      .catch((err) => {
        showError("游资回补失败: " + (err && err.message ? err.message : String(err)));
      })
      .finally(() => {
        btn.disabled = false;
        btn.textContent = old;
      });
  }

  function hmSyncTabs() {
    const days = $("cfHmDays");
    if (days) days.querySelectorAll("button[data-hm-days]").forEach((b) => {
      b.classList.toggle("is-active", Number(b.dataset.hmDays) === hmState.days);
    });
    const hz = $("cfHmHorizon");
    if (hz) hz.querySelectorAll("button[data-hm-horizon]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.hmHorizon === hmState.horizon);
    });
    const sm = $("cfHmSamples");
    if (sm) sm.querySelectorAll("button[data-hm-samples]").forEach((b) => {
      b.classList.toggle("is-active", Number(b.dataset.hmSamples) === hmState.minSamples);
    });
  }

  function hmReloadWithLoading() {
    hmFetchRankings(false).catch((err) => {
      showError("游资加载失败: " + (err && err.message ? err.message : String(err)));
    });
  }

  function hmBind() {
    const panel = $("cfModuleHotMoney");
    if (panel) {
      panel.addEventListener("click", (ev) => {
        const daysBtn = ev.target.closest("button[data-hm-days]");
        if (daysBtn) {
          const d = Number(daysBtn.dataset.hmDays) || 10;
          if (d === hmState.days) return;
          hmState.days = d;
          hmSyncTabs();
          hmReloadWithLoading();
          return;
        }
        const hzBtn = ev.target.closest("button[data-hm-horizon]");
        if (hzBtn) {
          const h = hzBtn.dataset.hmHorizon || "d1";
          if (h === hmState.horizon) return;
          hmState.horizon = h;
          hmSyncTabs();
          hmReloadWithLoading();
          if (hmState.detailDept) hmLoadDetail(hmState.detailDept);
          return;
        }
        const sBtn = ev.target.closest("button[data-hm-samples]");
        if (sBtn) {
          const s = Number(sBtn.dataset.hmSamples) || 5;
          if (s === hmState.minSamples) return;
          hmState.minSamples = s;
          hmSyncTabs();
          hmReloadWithLoading();
          return;
        }
        const backfillBtn = ev.target.closest("#cfHmBackfill");
        if (backfillBtn) {
          hmBackfill(backfillBtn);
          return;
        }
        if (ev.target.closest("[data-hm-close]")) {
          hmState.detailDept = "";
          hmState.detail = null;
          hmRenderDetail();
          return;
        }
        const row = ev.target.closest(".cf-hm-row");
        if (row) {
          hmLoadDetail(row.dataset.hmDept || "");
          return;
        }
      });
    }

    const moduleTabs = $("cfModuleTabs");
    if (moduleTabs) {
      moduleTabs.addEventListener("click", (ev) => {
        const btn = ev.target.closest(".cf-module-tab");
        if (!btn) return;
        if ((btn.dataset.module || "") === "hotmoney") {
          const metaEl = $("cfMeta");
          if (metaEl && fsState.nationalMeta === undefined) fsState.nationalMeta = metaEl.textContent || "";
          hmEnsureLoaded(false);
        }
      });
    }

    const refreshBtn = $("cfRefreshBtn");
    if (refreshBtn) {
      refreshBtn.addEventListener("click", () => {
        const p = $("cfModuleHotMoney");
        if (p && !p.classList.contains("hidden")) hmEnsureLoaded(true);
      });
    }
  }

  function hmInit() {
    hmSyncTabs();
    hmBind();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", hmInit);
  } else {
    hmInit();
  }

  let echartsReady = null;
  function waitEcharts() {
    if (echartsReady) return echartsReady;
    echartsReady = new Promise((resolve, reject) => {
      let tries = 0;
      const timer = setInterval(() => {
        if (window.echarts) {
          clearInterval(timer);
          resolve(window.echarts);
        } else if (++tries > 60) {
          clearInterval(timer);
          reject(new Error("图表库加载失败，请检查网络"));
        }
      }, 100);
    });
    return echartsReady;
  }

  const state = {
    raw: null, dates: [], slicedDates: [], byCode: {}, sectors: [],
    codesBySector: {}, allCodes: [], rangeDays: 60, unit: "amount",
    startDate: "", endDate: "",
    detailCode: null, netSector: "", sortKey: "cum_amount", sortDir: -1,
    pnlEtf: "510300",
    charts: {}, sectorCharts: {}, latestSectorCharts: {},
  };

  function chart(id) {
    const el = document.getElementById(id);
    if (!el || !window.echarts) return null;
    let inst = state.charts[id];
    if (!inst) {
      inst = window.echarts.init(el, null, { renderer: "canvas" });
      state.charts[id] = inst;
    }
    return inst;
  }

  function buildStore(raw) {
    state.raw = raw;
    const items = raw.items || [];
    const byCode = {};
    const sectorOrder = [];
    const codesBySector = {};
    const dateSet = new Set();
    let nullShareCount = 0;
    let shareCount = 0;
    items.forEach((it) => {
      const rows = {};
      (it.series || []).forEach((r) => {
        if (!r || !r.date) return;
        rows[r.date] = r;
        dateSet.add(r.date);
        shareCount++;
        if (num(r.shares_yi) === null) nullShareCount++;
      });
      byCode[it.code] = {
        meta: { code: it.code, name: it.name, issuer: it.issuer, sector: it.sector || "其他", priority: it.priority },
        rows,
      };
      const sec = it.sector || "其他";
      if (!codesBySector[sec]) {
        codesBySector[sec] = [];
        sectorOrder.push(sec);
      }
      codesBySector[sec].push(it.code);
    });
    state.byCode = byCode;
    state.codesBySector = codesBySector;
    state.sectors = sectorOrder;
    state.allCodes = items.map((it) => it.code);
    state.dates = raw.dates && raw.dates.length ? raw.dates : [...dateSet].sort();
    state.__nullHeavy = shareCount > 0 && nullShareCount / shareCount > 0.25;
    if (!state.detailCode || !byCode[state.detailCode]) {
      state.detailCode = state.allCodes.indexOf("510300") >= 0 ? "510300" : state.allCodes[0];
    }
    initRangeFromDays(state.rangeDays || 60);
  }
  function applyRange() {
    const all = state.dates;
    if (!all.length) {
      state.slicedDates = [];
      return;
    }
    let s = state.startDate || all[0];
    let e = state.endDate || all[all.length - 1];
    if (s > e) {
      const t = s;
      s = e;
      e = t;
    }
    state.slicedDates = all.filter((d) => d >= s && d <= e);
  }
  function syncRangeInputs() {
    const sEl = $("cfStartDate");
    const eEl = $("cfEndDate");
    if (!state.dates.length) return;
    const min = state.dates[0];
    const max = state.dates[state.dates.length - 1];
    if (sEl) {
      sEl.min = min;
      sEl.max = max;
      sEl.value = state.startDate || min;
    }
    if (eEl) {
      eEl.min = min;
      eEl.max = max;
      eEl.value = state.endDate || max;
    }
  }
  function initRangeFromDays(days) {
    const all = state.dates;
    if (!all.length) {
      state.startDate = "";
      state.endDate = "";
      state.slicedDates = [];
      return;
    }
    const n = Math.min(days && days > 0 ? days : all.length, all.length);
    state.startDate = all[all.length - n] || all[0];
    state.endDate = all[all.length - 1];
    syncRangeInputs();
    applyRange();
  }
  function rowOf(code, date) {
    const e = state.byCode[code];
    return e ? e.rows[date] || null : null;
  }
  function aggregate(codes) {
    const dates = state.slicedDates;
    const N = dates.length;
    const net = new Array(N).fill(0);
    const hasNet = new Array(N).fill(false);
    const shNet = new Array(N).fill(0);
    const hasSh = new Array(N).fill(false);
    const prev = {};
    const first = {};
    const last = {};
    codes.forEach((c) => (prev[c] = null));
    for (let i = 0; i < N; i++) {
      const d = dates[i];
      for (let k = 0; k < codes.length; k++) {
        const c = codes[k];
        const row = rowOf(c, d);
        if (!row) continue;
        const v = num(row.net_buy_yi);
        if (v !== null) {
          net[i] += v;
          hasNet[i] = true;
        }
        const sh = num(row.shares_yi);
        if (sh !== null) {
          if (first[c] === undefined) first[c] = sh;
          last[c] = sh;
          if (prev[c] !== null) {
            shNet[i] += sh - prev[c];
            hasSh[i] = true;
          }
          prev[c] = sh;
        }
      }
    }
    const cum = new Array(N);
    const cumSh = new Array(N);
    let acc = 0;
    let accSh = 0;
    for (let i = 0; i < N; i++) {
      if (net[i] !== null) acc += net[i] || 0;
      if (shNet[i] !== null) accSh += shNet[i] || 0;
      cum[i] = acc;
      cumSh[i] = accSh;
      if (!hasNet[i]) net[i] = null;
      if (!hasSh[i]) shNet[i] = null;
    }
    let cumShares = 0;
    codes.forEach((c) => {
      if (first[c] !== undefined && last[c] !== undefined) cumShares += last[c] - first[c];
    });
    let latestNetAmount = null;
    let latestNetShares = null;
    for (let i = N - 1; i >= 0; i--) {
      if (latestNetAmount === null && net[i] !== null) latestNetAmount = net[i];
      if (latestNetShares === null && shNet[i] !== null) latestNetShares = shNet[i];
      if (latestNetAmount !== null && latestNetShares !== null) break;
    }
    return {
      net, cum, shNet, cumSh, cumAmount: acc, cumShares,
      latestNetAmount, latestNetShares,
      firstDate: dates[0] || "", lastDate: dates[N - 1] || "",
    };
  }
  function sectorAgg(sector) {
    return aggregate(state.codesBySector[sector] || []);
  }
  function pickUnit(agg) {
    if (state.unit === "shares") {
      return { bars: agg.shNet, cum: agg.cumSh, total: agg.cumShares, latest: agg.latestNetShares };
    }
    return { bars: agg.net, cum: agg.cum, total: agg.cumAmount, latest: agg.latestNetAmount };
  }

  // ===== 国家队持仓盈亏（前端按加权平均成本推算，区间首个交易日为基线）=====
  function computePnl(codes) {
    const dates = state.slicedDates;
    const N = dates.length;
    const cost = new Array(N).fill(0);
    const realized = new Array(N).fill(0);
    const marketValue = new Array(N).fill(0);
    const position = new Array(N).fill(0);
    const has = new Array(N).fill(false);
    (codes || []).forEach((code) => {
      const e = state.byCode[code];
      if (!e) return;
      let pos = 0, c = 0, real = 0, prevSh = null, lastClose = null;
      for (let i = 0; i < N; i++) {
        const row = e.rows[dates[i]];
        if (row) {
          const sh = num(row.shares_yi);
          const p = num(row.close);
          if (p !== null) lastClose = p;
          if (sh !== null) {
            if (prevSh !== null) {
              const dsh = sh - prevSh;
              if (dsh > 0 && p !== null) {
                pos += dsh; c += dsh * p;
              } else if (dsh < 0 && pos > 0 && p !== null) {
                const sell = Math.min(pos, -dsh);
                const avg = pos ? c / pos : 0;
                real += sell * (p - avg);
                c -= sell * avg;
                pos -= sell;
              }
            }
            prevSh = sh;
          }
        }
        cost[i] += c;
        realized[i] += real;
        position[i] += pos;
        if (lastClose !== null) { marketValue[i] += pos * lastClose; has[i] = true; }
      }
    });
    const floatPnl = new Array(N).fill(null);
    const totalPnl = new Array(N).fill(null);
    const dailyPnl = new Array(N).fill(null);
    let prevTotal = null;
    for (let i = 0; i < N; i++) {
      if (!has[i]) continue;
      floatPnl[i] = marketValue[i] - cost[i];
      totalPnl[i] = realized[i] + floatPnl[i];
      if (prevTotal !== null) dailyPnl[i] = totalPnl[i] - prevTotal;
      prevTotal = totalPnl[i];
    }
    return { dates, cost, realized, marketValue, position, floatPnl, totalPnl, dailyPnl };
  }
  function pnlSnapshot(series) {
    const dates = series.dates;
    for (let i = dates.length - 1; i >= 0; i--) {
      if (series.totalPnl[i] !== null) {
        const cost = series.cost[i];
        const fl = series.floatPnl[i];
        return {
          date: dates[i], cost, marketValue: series.marketValue[i],
          floatPnl: fl, realized: series.realized[i], totalPnl: series.totalPnl[i],
          floatPnlPct: cost ? (fl / cost) * 100 : null,
        };
      }
    }
    return null;
  }
  function renderPnlSnapshot() {
    const snap = pnlSnapshot(computePnl(state.allCodes));
    const box = $("cfPnlKpis");
    if (box) {
      if (!snap) {
        box.innerHTML = `<div class="cf-total-kpi"><span class="cf-kpi-label">国家队持仓盈亏</span><span class="cf-total-value is-small">暂无份额 / 价格数据</span></div>`;
      } else {
        const cards = [
          { label: "区间累计盈亏", value: fmtSigned(snap.totalPnl, 2) + " 亿", tone: tone(snap.totalPnl), sub: `累计幅度 ${pctStr(snap.totalPnl, snap.cost)} · 已实现 ${fmtSigned(snap.realized, 2)} · 浮动 ${fmtSigned(snap.floatPnl, 2)} 亿` },
          { label: "浮动盈亏", value: fmtSigned(snap.floatPnl, 2) + " 亿", tone: tone(snap.floatPnl), sub: `收益率 ${snap.floatPnlPct === null ? "—" : fmtSigned(snap.floatPnlPct, 2) + "%"}` },
          { label: "持仓市值 / 成本", value: `${snap.marketValue === null ? "—" : snap.marketValue.toFixed(1)} / ${snap.cost.toFixed(1)} 亿`, tone: "", sub: "市值 / 成本" },
          { label: "截至", value: snap.date, tone: "", small: true, sub: `${state.slicedDates.length} 个交易日` },
        ];
        box.innerHTML = cards
          .map(
            (c) => `<div class="cf-total-kpi ${c.tone ? "is-" + c.tone : ""}">
          <span class="cf-kpi-label">${esc(c.label)}</span>
          <span class="cf-total-value ${c.tone} ${c.small ? "is-small" : ""}">${esc(c.value)}</span>
          <span class="cf-kpi-sub">${esc(c.sub)}</span>
        </div>`
          )
          .join("");
      }
    }
    const note = $("cfPnlSummary");
    if (note) {
      note.textContent = snap
        ? `区间 ${state.slicedDates[0] || "—"} ~ ${snap.date} · 推算净持仓市值 ${snap.marketValue === null ? "—" : snap.marketValue.toFixed(2)} 亿、成本 ${snap.cost.toFixed(2)} 亿；浮动盈亏按前复权收盘价估算，可能混入普通投资者，仅供参考。`
        : "";
    }
    renderPnlSectors();
  }
  function renderPnlSectors() {
    const wrap = $("cfPnlSectors");
    if (!wrap) return;
    const oldTip = document.getElementById("cfPnlSectorTip");
    if (oldTip) oldTip.classList.add("hidden");
    const rows = state.sectors
      .map((s) => {
        const codes = state.codesBySector[s] || [];
        const etfs = codes
          .map((code) => {
            const snap = pnlSnapshot(computePnl([code]));
            if (!snap) return null;
            return {
              code,
              name: labelOf(state.byCode[code].meta),
              pnl: snap.totalPnl,
              cost: snap.cost,
              pct: snap.cost ? (snap.totalPnl / snap.cost) * 100 : null,
            };
          })
          .filter(Boolean)
          .sort((a, b) => (b.pnl || 0) - (a.pnl || 0));
        return { sector: s, snap: pnlSnapshot(computePnl(codes)), etfs };
      })
      .filter((r) => r.snap);
    rows.sort((a, b) => (b.snap.totalPnl || 0) - (a.snap.totalPnl || 0));
    state.pnlSectorDetail = rows;
    const maxAbs = rows.reduce((m, r) => Math.max(m, Math.abs(r.snap.totalPnl || 0)), 0) || 1;
    wrap.innerHTML =
      rows
        .map((r, idx) => {
          const v = r.snap.totalPnl || 0;
          const t = tone(v);
          const w = Math.min(100, (Math.abs(v) / maxAbs) * 100);
          return `<div class="cf-sector-row" data-pnl-idx="${idx}">
        <span class="cf-sector-name">${esc(r.sector)}</span>
        <span class="cf-bar-wrap"><i class="cf-bar ${t}" style="width:${w.toFixed(1)}%"></i></span>
        <span class="cf-sector-val ${t}">${fmtSigned(v, 2)} 亿 · ${pctStr(v, r.snap.cost)}</span>
      </div>`;
        })
        .join("") || `<p class="cf-empty">暂无数据</p>`;
    bindPnlSectorTip(wrap);
  }
  function bindPnlSectorTip(wrap) {
    let tip = document.getElementById("cfPnlSectorTip");
    if (!tip) {
      tip = document.createElement("div");
      tip.id = "cfPnlSectorTip";
      tip.className = "cf-pnl-sector-tip hidden";
      document.body.appendChild(tip);
    }
    const positionTip = (evt) => {
      const pad = 14;
      const rect = tip.getBoundingClientRect();
      let x = evt.clientX + pad;
      let y = evt.clientY + pad;
      if (x + rect.width > window.innerWidth - 8) x = evt.clientX - rect.width - pad;
      if (y + rect.height > window.innerHeight - 8) y = evt.clientY - rect.height - pad;
      tip.style.left = Math.max(8, x) + "px";
      tip.style.top = Math.max(8, y) + "px";
    };
    const show = (row, evt) => {
      const detail = (state.pnlSectorDetail || [])[Number(row.dataset.pnlIdx)];
      if (!detail) return;
      const items = detail.etfs
        .map((e) => {
          const t = tone(e.pnl);
          const pct = e.pct === null ? "" : ` · ${fmtSigned(e.pct, 2)}%`;
          return `<div class="cf-tip-etf">
          <span class="cf-tip-etf-name">${esc(e.code)} ${esc(e.name)}</span>
          <b class="${t}">${fmtSigned(e.pnl, 2)} 亿<span class="cf-tip-etf-pct">${pct}</span></b>
        </div>`;
        })
        .join("");
      const tp = tone(detail.snap.totalPnl);
      tip.innerHTML =
        `<div class="cf-tip-sector">${esc(detail.sector)} · ${detail.etfs.length} 只</div>` +
        `<div class="cf-tip-etf-list">${items || '<span class="cf-tip-empty">无明细</span>'}</div>` +
        `<div class="cf-tip-foot">板块合计 <b class="${tp}">${fmtSigned(detail.snap.totalPnl, 2)} 亿 · ${pctStr(detail.snap.totalPnl, detail.snap.cost)}</b></div>`;
      tip.classList.remove("hidden");
      positionTip(evt);
    };
    if (wrap.dataset.tipBound === "1") return;
    wrap.dataset.tipBound = "1";
    wrap.addEventListener("mouseover", (evt) => {
      const row = evt.target.closest(".cf-sector-row");
      if (row && wrap.contains(row)) show(row, evt);
    });
    wrap.addEventListener("mousemove", (evt) => {
      const row = evt.target.closest(".cf-sector-row");
      if (row && wrap.contains(row)) positionTip(evt);
    });
    wrap.addEventListener("mouseout", (evt) => {
      const row = evt.target.closest(".cf-sector-row");
      if (row && !row.contains(evt.relatedTarget)) tip.classList.add("hidden");
    });
  }
  function renderPnlDaily() {
    const inst = chart("cfPnlDailyChart");
    if (!inst) return;
    const code = (state.pnlEtf && state.byCode[state.pnlEtf]) ? state.pnlEtf
      : (state.allCodes.indexOf("510300") >= 0 ? "510300" : state.allCodes[0]);
    if (!code || !state.byCode[code]) return;
    state.pnlEtf = code;
    const e = state.byCode[code];
    const meta = e.meta;
    const series = computePnl([code]);
    const dates = series.dates;
    const N = dates.length;
    const price = dates.map((d) => {
      const r = e.rows[d];
      const p = r ? num(r.close) : null;
      return p === null ? null : +p.toFixed(3);
    });
    const avgCost = dates.map((d, i) =>
      series.position[i] > 0 && series.cost[i] ? +(series.cost[i] / series.position[i]).toFixed(3) : null
    );
    const cum = dates.map((d, i) => (series.totalPnl[i] === null ? null : +series.totalPnl[i].toFixed(2)));
    // 买卖点：按当日份额变化，符号位于当天价格处，大小 ∝ 成交额
    const buys = [];
    const sells = [];
    let prevSh = null;
    for (let i = 0; i < N; i++) {
      const r = e.rows[dates[i]];
      const sh = r ? num(r.shares_yi) : null;
      const p = price[i];
      if (sh !== null) {
        if (prevSh !== null && p !== null) {
          const dsh = sh - prevSh;
          const amt = Math.abs(dsh) * p;
          if (dsh > 0) buys.push({ value: [dates[i], p, +amt.toFixed(2), +dsh.toFixed(3)] });
          else if (dsh < 0) sells.push({ value: [dates[i], p, +amt.toFixed(2), dsh] });
        }
        prevSh = sh;
      }
    }
    let lastCum = null;
    let lastPct = null;
    for (let i = N - 1; i >= 0; i--) {
      if (cum[i] !== null) {
        lastCum = cum[i];
        lastPct = series.cost[i] ? (series.totalPnl[i] / series.cost[i]) * 100 : null;
        break;
      }
    }
    const sizeFn = (val) => Math.max(7, Math.min(24, 7 + Math.sqrt(Math.abs(val[2] || 0)) * 2));
    inst.setOption(
      {
        backgroundColor: "transparent",
        grid: { left: 8, right: 8, top: 16, bottom: 8, containLabel: true },
        legend: { show: false },
        tooltip: {
          trigger: "axis",
          axisPointer: { type: "line", lineStyle: { color: "rgba(232,238,247,0.35)", type: "dashed" } },
          backgroundColor: "rgba(6,10,17,0.96)", borderColor: "rgba(70,210,190,0.4)", textStyle: { color: INK, fontSize: 11 },
          formatter: (ps) => {
            const idx = ps[0].dataIndex;
            const d = dates[idx];
            const rows = [];
            rows.push(`收盘价 ${price[idx] === null ? "—" : price[idx].toFixed(3)}`);
            if (avgCost[idx] !== null) rows.push(`持仓均价 ${avgCost[idx].toFixed(3)}`);
            const r = e.rows[d] || {};
            const nb = num(r.net_buy_yi);
            if (nb !== null) rows.push(`${nb >= 0 ? "净申购" : "净赎回"} ${fmtSigned(nb, 2)} 亿`);
            if (cum[idx] !== null) rows.push(`累计盈亏 ${fmtSigned(cum[idx], 2)} 亿（幅度 ${pctStr(series.totalPnl[idx], series.cost[idx])}）`);
            return `<b style="color:${INK}">${esc(d)}</b><br/>` + rows.join("<br/>");
          },
        },
        xAxis: {
          type: "category", data: dates, boundaryGap: false,
          axisLabel: { color: MUTED, fontSize: 10, hideOverlap: true },
          axisLine: { lineStyle: { color: LINE } }, axisTick: { show: false },
        },
        yAxis: [
          {
            type: "value", name: "价格(元)", scale: true, nameTextStyle: { color: MUTED, fontSize: 10 },
            axisLabel: { color: MUTED, fontSize: 10, formatter: (v) => v.toFixed(2) },
            splitLine: { lineStyle: { color: GRID } }, axisLine: { show: false },
          },
          {
            type: "value", name: "累计盈亏(亿)", nameTextStyle: { color: MUTED, fontSize: 10 },
            axisLabel: { color: MUTED, fontSize: 10, formatter: (v) => fmtSigned(v, 0) },
            splitLine: { show: false }, axisLine: { show: false },
          },
        ],
        series: [
          {
            name: "价格", type: "line", data: price, symbol: "none", z: 3,
            lineStyle: { color: ACCENT, width: 1.8 }, areaStyle: { color: "rgba(42,212,184,0.06)" },
          },
          {
            name: "持仓均价", type: "line", data: avgCost, symbol: "none", connectNulls: false, z: 3,
            lineStyle: { color: "#f0b429", width: 1.4, type: "dashed" },
          },
          {
            name: "买点", type: "scatter", data: buys, symbol: "triangle", symbolSize: sizeFn, z: 6,
            itemStyle: { color: UP, borderColor: "#0b1320", borderWidth: 1 },
          },
          {
            name: "卖点", type: "scatter", data: sells, symbol: "triangle", symbolRotate: 180, symbolSize: sizeFn, z: 6,
            itemStyle: { color: DOWN, borderColor: "#0b1320", borderWidth: 1 },
          },
          {
            name: "累计盈亏", type: "line", yAxisIndex: 1, data: cum, symbol: "none", z: 2,
            lineStyle: { color: "#a06bff", width: 1.4 }, areaStyle: { color: "rgba(160,107,255,0.10)" },
          },
        ],
      },
      true
    );
    inst.resize();
    const hint = $("cfPnlDailyHint");
    if (hint) {
      hint.textContent = `${code} ${labelOf(meta)} · ▲买点 ▼卖点（大小∝成交额）· 金色虚线=持仓均价 · 紫色=累计盈亏`;
    }
    const note = $("cfPnlDailyNote");
    if (note) {
      note.textContent =
        `区间 ${dates[0] || "—"} ~ ${dates[N - 1] || "—"} ｜ 买点 ${buys.length} 个 / 卖点 ${sells.length} 个 ｜ ` +
        `期末累计盈亏 ${lastCum === null ? "—" : fmtSigned(lastCum, 2) + " 亿" + (lastPct === null ? "" : "（" + fmtSigned(lastPct, 2) + "%）")} ｜ ` +
        `均价高于现价=浮亏、低于现价=浮盈`;
    }
  }
  function populatePnlEtf() {
    const sel = $("cfPnlEtf");
    if (!sel) return;
    let html = "";
    state.sectors.forEach((sec) => {
      html += `<optgroup label="${esc(sec)}">`;
      (state.codesBySector[sec] || []).forEach((code) => {
        const m = state.byCode[code].meta;
        html += `<option value="${esc(code)}">${esc(code)} · ${esc(labelOf(m))}</option>`;
      });
      html += `</optgroup>`;
    });
    sel.innerHTML = html;
    if (!state.pnlEtf || !state.byCode[state.pnlEtf]) {
      state.pnlEtf = state.allCodes.indexOf("510300") >= 0 ? "510300" : state.allCodes[0];
    }
    sel.value = state.pnlEtf;
    sel.onchange = () => {
      state.pnlEtf = sel.value;
      renderPnlDaily();
    };
  }

  function renderTotal() {
    const agg = aggregate(state.allCodes);
    const u = pickUnit(agg);
    const inDays = (u.bars || []).filter((v) => v !== null && v > 0).length;
    const outDays = (u.bars || []).filter((v) => v !== null && v < 0).length;
    const etfCount = state.allCodes.length;
    const secCount = state.sectors.length;
    const rangeTxt = `${state.slicedDates[0] || "—"} ~ ${state.slicedDates[state.slicedDates.length - 1] || "—"}`;
    const cards = [
      { label: "区间累计净申购（国家队总量）", value: fmtVal(u.total, state.unit, 1), tone: tone(u.total), big: true, sub: `流入 ${inDays} 天 · 流出 ${outDays} 天` },
      { label: "覆盖", value: `${etfCount} 只 / ${secCount} 板块`, tone: "", sub: `区间 ${state.slicedDates.length} 个交易日` },
      { label: "区间", value: rangeTxt, tone: "", small: true, sub: state.raw && state.raw.limit ? `matrix 口径 · 最多 ${state.raw.limit} 日` : "" },
    ];
    $("cfTotalKpis").innerHTML = cards
      .map(
        (c) => `<div class="cf-total-kpi ${c.tone ? "is-" + c.tone : ""} ${c.big ? "is-big" : ""}">
        <span class="cf-kpi-label">${esc(c.label)}</span>
        <span class="cf-total-value ${c.tone} ${c.small ? "is-small" : ""}">${esc(c.value)}</span>
        <span class="cf-kpi-sub">${esc(c.sub)}</span>
      </div>`
      )
      .join("");
    $("cfTotalHint").textContent =
      `区间累计净申购 · 红=净申购，绿=净赎回 · ${state.unit === "shares" ? "份额口径" : "金额口径"}`;
    renderPie();
  }
  function sectorValueList() {
    return state.sectors.map((s) => {
      const a = sectorAgg(s);
      return { sector: s, amount: a.cumAmount, shares: a.cumShares };
    });
  }
  function renderPie() {
    const inst = chart("cfPie");
    if (!inst) return;
    const list = sectorValueList();
    const key = state.unit === "shares" ? "shares" : "amount";
    const inflow = list.filter((x) => (x[key] || 0) > 0).map((x) => ({ name: x.sector, value: +x[key].toFixed(2) }));
    const outflow = list.filter((x) => (x[key] || 0) < 0).map((x) => ({ name: x.sector, value: +Math.abs(x[key]).toFixed(2) }));
    const colorOf = {};
    state.sectors.forEach((s, i) => (colorOf[s] = PALETTE[i % PALETTE.length]));
    const series = [];
    if (inflow.length) {
      series.push({
        name: "净申购", type: "pie", radius: ["50%", "72%"], center: ["50%", "50%"],
        avoidLabelOverlap: true, itemStyle: { borderColor: "#0b1320", borderWidth: 2 }, label: { show: false },
        data: inflow.map((x) => ({ ...x, itemStyle: { color: colorOf[x.name] } })),
      });
    }
    if (outflow.length) {
      series.push({
        name: "净赎回", type: "pie", radius: ["30%", "44%"], center: ["50%", "50%"],
        itemStyle: { borderColor: "#0b1320", borderWidth: 2, opacity: 0.85 }, label: { show: false },
        data: outflow.map((x) => ({ value: x.value, name: x.name, itemStyle: { color: colorOf[x.name] } })),
      });
    }
    inst.setOption(
      {
        backgroundColor: "transparent",
        tooltip: {
          trigger: "item", backgroundColor: "rgba(6,10,17,0.96)", borderColor: "rgba(70,210,190,0.4)",
          textStyle: { color: INK, fontSize: 11 },
          formatter: (p) => {
            const sign = p.seriesName === "净赎回" ? -1 : 1;
            const v = sign * p.value;
            return `${esc(p.name)}<br/>${p.seriesName} ${fmtVal(v, state.unit, 2)}<br/>占比 ${p.percent}%`;
          },
        },
        title: { show: false },
        series,
      },
      true
    );
    const legendItems = state.sectors
      .map((s) => {
        const a = sectorAgg(s);
        const v = state.unit === "shares" ? a.cumShares : a.cumAmount;
        return `<div class="cf-pie-legend-item">
          <i style="background:${colorOf[s]}"></i>
          <span class="cf-pie-legend-name">${esc(s)}</span>
          <b class="${tone(v)}">${fmtVal(v, state.unit, 1)}</b>
        </div>`;
      })
      .join("");
    $("cfPieLegend").innerHTML = legendItems;
  }

  function renderSectorPies() {
    const wrap = $("cfSectorPies");
    if (!wrap || !window.echarts) return;
    Object.values(state.sectorCharts || {}).forEach((c) => {
      try { c.dispose(); } catch (e) { /* ignore */ }
    });
    state.sectorCharts = {};
    const unitTxt = unitLabel(state.unit);
    const cards = [];
    state.sectors.forEach((sec, idx) => {
      const codes = state.codesBySector[sec] || [];
      const items = codes.map((code) => {
        const meta = state.byCode[code].meta;
        const a = aggregate([code]);
        return { code, name: labelOf(meta) || code, cum: state.unit === "shares" ? a.cumShares : a.cumAmount };
      });
      const total = items.reduce((s, x) => s + (x.cum || 0), 0);
      cards.push({ sec, id: "cfSP_" + idx, items, total });
    });
    wrap.innerHTML = cards
      .map((c) => {
        const legend = c.items
          .map(
            (it, i) => `<div class="cf-spc-leg-item">
              <i style="background:${PALETTE[i % PALETTE.length]}"></i>
              <span class="cf-spc-leg-name">${esc(it.name)}</span>
              <b class="${tone(it.cum)}">${fmtSigned(it.cum, 1)}</b>
            </div>`
          )
          .join("");
        return `<div class="cf-sector-pie-card">
          <div class="cf-spc-head">
            <span class="cf-spc-title">${esc(c.sec)}</span>
            <span class="cf-spc-total ${tone(c.total)}">${fmtSigned(c.total, 1)} ${unitTxt}</span>
          </div>
          <div id="${c.id}" class="cf-spc-chart"></div>
          <div class="cf-spc-legend">${legend}</div>
        </div>`;
      })
      .join("");
    cards.forEach((c) => {
      const el = document.getElementById(c.id);
      if (!el) return;
      const inst = window.echarts.init(el, null, { renderer: "canvas" });
      state.sectorCharts[c.id] = inst;
      const hasData = c.items.some((x) => (x.cum || 0) !== 0);
      const data = c.items.map((x, i) => ({
        name: x.name, value: Math.abs(x.cum || 0), __cum: x.cum || 0,
        itemStyle: { color: PALETTE[i % PALETTE.length] },
      }));
      inst.setOption(
        {
          backgroundColor: "transparent",
          title: hasData
            ? { show: false }
            : { text: "无数据", left: "center", top: "44%", textStyle: { color: MUTED, fontSize: 12 } },
          tooltip: {
            trigger: "item", backgroundColor: "rgba(6,10,17,0.96)", borderColor: "rgba(70,210,190,0.4)",
            textStyle: { color: INK, fontSize: 11 },
            formatter: (p) => {
              const v = p.data && p.data.__cum != null ? p.data.__cum : p.value;
              return `${esc(p.name)}<br/>累计净申购 ${fmtVal(v, state.unit, 2)}<br/>占比 ${p.percent}%`;
            },
          },
          series: hasData
            ? [
                {
                  type: "pie", radius: ["46%", "72%"], center: ["50%", "50%"],
                  avoidLabelOverlap: true, label: { show: false },
                  itemStyle: { borderColor: "#0b1320", borderWidth: 2 }, data,
                },
              ]
            : [],
        },
        true
      );
      inst.on("click", () => {
        state.netSector = c.sec;
        const sel = $("cfNetSector");
        if (sel) sel.value = c.sec;
        renderNet();
        const anchor = $("cfNetChart");
        if (anchor) anchor.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    });
  }

  function renderNet() {
    const inst = chart("cfNetChart");
    if (!inst) return;
    const filterSector = state.netSector;
    const codes = filterSector ? state.codesBySector[filterSector] || [] : state.allCodes;
    const agg = aggregate(codes);
    const u = pickUnit(agg);
    const dates = state.slicedDates;
    const unit = unitLabel(state.unit);
    const bars = dates.map((d, i) => ({ value: u.bars[i] === null ? null : +u.bars[i].toFixed(2) }));
    const cum = dates.map((d, i) => (u.cum[i] === null ? null : +u.cum[i].toFixed(2)));
    const inDays = u.bars.filter((v) => v !== null && v > 0).length;
    const outDays = u.bars.filter((v) => v !== null && v < 0).length;
    let maxIn = null;
    let maxOut = null;
    u.bars.forEach((v, i) => {
      if (v === null) return;
      if (v > 0 && (maxIn === null || v > maxIn.v)) maxIn = { v, d: dates[i] };
      if (v < 0 && (maxOut === null || v < maxOut.v)) maxOut = { v, d: dates[i] };
    });
    inst.setOption(
      {
        backgroundColor: "transparent",
        grid: { left: 8, right: 8, top: 34, bottom: 8, containLabel: true },
        legend: { show: false },
        tooltip: {
          trigger: "axis", axisPointer: { type: "shadow" }, backgroundColor: "rgba(6,10,17,0.96)",
          borderColor: "rgba(70,210,190,0.4)", textStyle: { color: INK, fontSize: 11 },
          formatter: (ps) => {
            const d = ps[0].axisValue;
            const bar = ps.find((p) => p.seriesName === "每日净申购");
            const line = ps.find((p) => p.seriesName === "累计");
            const v1 = bar && bar.value !== null ? fmtVal(bar.value, state.unit, 2) : "—";
            const v2 = line && line.value !== null ? fmtVal(line.value, state.unit, 1) : "—";
            return `${esc(d)}<br/>每日净申购 ${v1}<br/>累计 ${v2}`;
          },
        },
        xAxis: {
          type: "category", data: dates, axisLabel: { color: MUTED, fontSize: 10, hideOverlap: true },
          axisLine: { lineStyle: { color: LINE } }, axisTick: { show: false },
        },
        yAxis: [
          {
            type: "value", name: unit, nameTextStyle: { color: MUTED, fontSize: 10 },
            axisLabel: { color: MUTED, fontSize: 10, formatter: (v) => fmtSigned(v, 0) },
            splitLine: { lineStyle: { color: GRID } }, axisLine: { show: false },
          },
          {
            type: "value", name: "累计", nameTextStyle: { color: MUTED, fontSize: 10 },
            axisLabel: { color: MUTED, fontSize: 10, formatter: (v) => fmtSigned(v, 0) },
            splitLine: { show: false }, axisLine: { show: false },
          },
        ],
        series: [
          {
            name: "每日净申购", type: "bar", data: bars, barMaxWidth: 16,
            itemStyle: { color: (p) => (p.value >= 0 ? UP : DOWN), borderRadius: 1 },
            markLine: { silent: true, symbol: "none", lineStyle: { color: LINE, type: "solid" }, data: [{ yAxis: 0 }], label: { show: false } },
          },
          {
            name: "累计", type: "line", yAxisIndex: 1, data: cum, symbol: "none", smooth: false,
            lineStyle: { color: ACCENT, width: 1.8 }, areaStyle: { color: "rgba(42,212,184,0.10)" },
          },
        ],
      },
      true
    );
    inst.resize();
    $("cfNetHint").textContent = filterSector
      ? `板块「${filterSector}」逐日净申购 + 累计曲线`
      : "全部 ETF 逐日净申购合计 + 累计曲线";
    $("cfNetNote").textContent =
      `区间 ${dates[0] || "—"} ~ ${dates[dates.length - 1] || "—"} ｜ 流入 ${inDays} 天 / 流出 ${outDays} 天 ｜ ` +
      `最大单日净流入 ${maxIn ? maxIn.d + " " + fmtVal(maxIn.v, state.unit, 2) : "—"} ｜ ` +
      `最大单日净流出 ${maxOut ? maxOut.d + " " + fmtVal(maxOut.v, state.unit, 2) : "—"}`;
  }

  function populateFundSelect() {
    const sel = $("cfFundSelect");
    if (!sel) return;
    let html = "";
    state.sectors.forEach((sec) => {
      html += `<optgroup label="${esc(sec)}">`;
      (state.codesBySector[sec] || []).forEach((code) => {
        const m = state.byCode[code].meta;
        html += `<option value="${esc(code)}">${esc(code)} · ${esc(labelOf(m))}</option>`;
      });
      html += `</optgroup>`;
    });
    sel.innerHTML = html;
    if (state.detailCode) sel.value = state.detailCode;
    sel.onchange = () => selectEtf(sel.value);
  }
  function selectEtf(code) {
    if (!code || !state.byCode[code]) return;
    state.detailCode = code;
    const sel = $("cfFundSelect");
    if (sel && sel.value !== code) sel.value = code;
    document.querySelectorAll(".cf-etf-row").forEach((r) => {
      r.classList.toggle("is-selected", r.dataset.code === code);
    });
    renderRaw();
  }
  function renderRaw() {
    const code = state.detailCode;
    const inst = chart("cfRawChart");
    if (!code || !inst) return;
    const meta = state.byCode[code].meta;
    const dates = state.slicedDates;
    const amounts = dates.map((d) => {
      const r = rowOf(code, d);
      const v = r ? num(r.amount_yi) : null;
      return v === null ? null : +v.toFixed(2);
    });
    const shares = dates.map((d) => {
      const r = rowOf(code, d);
      const v = r ? num(r.shares_yi) : null;
      return v === null ? null : +v.toFixed(3);
    });
    $("cfRawTitle").textContent = "原始数据 · 每日成交量与份额";
    $("cfRawMeta").textContent = [code, meta.sector || ""].filter(Boolean).join(" · ");
    const amtSum = amounts.reduce((s, v) => s + (v || 0), 0);
    let firstSh = null;
    let lastSh = null;
    let lastClose = null;
    dates.forEach((d) => {
      const r = rowOf(code, d);
      if (!r) return;
      const sh = num(r.shares_yi);
      if (sh !== null) {
        if (firstSh === null) firstSh = sh;
        lastSh = sh;
      }
      const c = num(r.close);
      if (c !== null) lastClose = c;
    });
    const shChg = firstSh !== null && lastSh !== null ? lastSh - firstSh : null;
    const shPct = shChg !== null && firstSh ? (shChg / firstSh) * 100 : null;
    const mv = lastSh !== null && lastClose !== null ? (lastSh * lastClose).toFixed(0) : null;
    const stats = [
      { label: "区间成交额合计", val: amtSum > 0 ? amtSum.toFixed(1) + " 亿" : "—", cls: "" },
      { label: "份额变化", val: shChg === null ? "—" : fmtSigned(shChg, 2) + " 亿份", sub: shPct === null ? "" : (shPct > 0 ? "+" : "") + shPct.toFixed(2) + "%", cls: tone(shChg) },
      { label: "最新份额", val: lastSh === null ? "—" : lastSh.toFixed(2) + " 亿份", cls: "" },
      { label: "最新市值", val: mv === null ? "—" : mv + " 亿", cls: "" },
    ];
    $("cfRawStats").innerHTML = stats
      .map(
        (s) => `<div class="cf-stat">
        <span class="cf-stat-label">${esc(s.label)}</span>
        <span class="cf-stat-val ${s.cls}">${esc(s.val)}</span>
        ${s.sub ? `<span class="cf-stat-sub">${esc(s.sub)}</span>` : ""}
      </div>`
      )
      .join("");
    const axisLabel = { color: MUTED, fontSize: 10, hideOverlap: true };
    const axisLineStyle = { lineStyle: { color: LINE } };
    inst.setOption(
      {
        backgroundColor: "transparent",
        legend: { show: false },
        axisPointer: { link: [{ xAxisIndex: "all" }] },
        tooltip: {
          trigger: "axis", axisPointer: { type: "line", lineStyle: { color: "rgba(232,238,247,0.4)", type: "dashed" } },
          backgroundColor: "rgba(6,10,17,0.96)", borderColor: "rgba(70,210,190,0.4)", textStyle: { color: INK, fontSize: 11 },
          formatter: (ps) => {
            const d = ps[0].axisValue;
            const r = rowOf(code, d) || {};
            const rows = [
              ["成交额", num(r.amount_yi) === null ? "—" : Number(r.amount_yi).toFixed(2) + " 亿"],
              ["成交量", num(r.volume) === null ? "—" : Math.round(num(r.volume)).toLocaleString() + " 手"],
              ["总份额", num(r.shares_yi) === null ? "—" : Number(r.shares_yi).toFixed(2) + " 亿份"],
              ["净申购", num(r.net_buy_yi) === null ? "—" : fmtSigned(r.net_buy_yi, 2) + " 亿"],
              ["收盘价", num(r.close) === null ? "—" : Number(r.close).toFixed(3)],
            ];
            return `<b style="color:${INK}">${esc(d)}</b><br/>` + rows.map((x) => `${x[0]}：${x[1]}`).join("<br/>");
          },
        },
        grid: [
          { left: 8, right: 8, top: 20, height: "34%", containLabel: true },
          { left: 8, right: 8, bottom: 8, height: "38%", containLabel: true },
        ],
        xAxis: [
          { type: "category", gridIndex: 0, data: dates, axisLabel: { show: false }, axisLine: axisLineStyle, axisTick: { show: false } },
          { type: "category", gridIndex: 1, data: dates, axisLabel, axisLine: axisLineStyle, axisTick: { show: false } },
        ],
        yAxis: [
          { type: "value", gridIndex: 0, name: "成交额(亿)", nameTextStyle: { color: MUTED, fontSize: 10 }, scale: true, axisLabel: { color: MUTED, fontSize: 10 }, splitLine: { lineStyle: { color: GRID } } },
          { type: "value", gridIndex: 1, name: "份额(亿份)", nameTextStyle: { color: MUTED, fontSize: 10 }, scale: true, axisLabel: { color: MUTED, fontSize: 10 }, splitLine: { lineStyle: { color: GRID } } },
        ],
        series: [
          { name: "成交额", type: "bar", xAxisIndex: 0, yAxisIndex: 0, data: amounts, barMaxWidth: 16, itemStyle: { color: ACCENT, borderRadius: 1 } },
          { name: "份额", type: "bar", xAxisIndex: 1, yAxisIndex: 1, data: shares, barMaxWidth: 16, itemStyle: { color: "#5b8def", borderRadius: 1 } },
        ],
      },
      true
    );
    inst.resize();
    $("cfRawNote").textContent =
      `展示最近 ${dates.length} 个交易日 · 成交额为腾讯日K（成交量×收盘价）估算 · 份额为沪深交易所每日披露总份额（缺失留空）`;
  }

  function populateNetSector() {
    const sel = $("cfNetSector");
    if (!sel) return;
    let html = `<option value="">全部板块</option>`;
    state.sectors.forEach((s) => {
      html += `<option value="${esc(s)}">${esc(s)}</option>`;
    });
    sel.innerHTML = html;
    sel.value = state.netSector;
    sel.onchange = () => {
      state.netSector = sel.value;
      renderNet();
    };
  }
  function latestDayInfo() {
    const dates = state.slicedDates;
    for (let i = dates.length - 1; i >= 0; i--) {
      const d = dates[i];
      for (let k = 0; k < state.allCodes.length; k++) {
        const r = rowOf(state.allCodes[k], d);
        if (r && num(r.net_buy_yi) !== null) return { date: d, index: i };
      }
    }
    return { date: dates[dates.length - 1] || "", index: dates.length - 1 };
  }
  function latestValues(date) {
    const byCode = {};
    let total = 0;
    let has = false;
    state.allCodes.forEach((c) => {
      const r = rowOf(c, date);
      const v = r ? num(r.net_buy_yi) : null;
      byCode[c] = v;
      if (v !== null) {
        total += v;
        has = true;
      }
    });
    return { byCode, total: has ? total : null };
  }
  function latestSectorValues(latest) {
    return state.sectors.map((s) => {
      let sum = 0;
      let any = false;
      (state.codesBySector[s] || []).forEach((c) => {
        const v = latest.byCode[c];
        if (v !== null && v !== undefined) {
          sum += v;
          any = true;
        }
      });
      return { name: s, value: any ? sum : 0 };
    });
  }
  function renderLatestTotal(latestDate, latest) {
    const total = latest.total;
    const sectorVal = latestSectorValues(latest);
    const inCount = state.allCodes.filter((c) => latest.byCode[c] !== null && latest.byCode[c] > 0).length;
    const outCount = state.allCodes.filter((c) => latest.byCode[c] !== null && latest.byCode[c] < 0).length;
    const cards = [
      { label: "最新一日净申购（国家队）", value: fmtVal(total, "amount", 2), tone: tone(total), big: true, sub: `交易日 ${latestDate}` },
      { label: "净申购 / 净赎回", value: `${inCount} / ${outCount}`, tone: "", sub: "只数（ETF）" },
      { label: "覆盖", value: `${state.allCodes.length} 只 / ${state.sectors.length} 板块`, tone: "", sub: "最新一日" },
    ];
    const kpiBox = $("cfLatestKpis");
    if (kpiBox) {
      kpiBox.innerHTML = cards
        .map(
          (c) => `<div class="cf-total-kpi ${c.tone ? "is-" + c.tone : ""} ${c.big ? "is-big" : ""}">
        <span class="cf-kpi-label">${esc(c.label)}</span>
        <span class="cf-total-value ${c.tone}">${esc(c.value)}</span>
        <span class="cf-kpi-sub">${esc(c.sub)}</span>
      </div>`
        )
        .join("");
    }
    const hint = $("cfLatestHint");
    if (hint) hint.textContent = `最新交易日 ${latestDate} · 红=净申购，绿=净赎回`;

    const inst = chart("cfLatestPie");
    if (inst) {
      const inflow = sectorVal.filter((x) => x.value > 0).map((x) => ({ name: x.name, value: +x.value.toFixed(2) }));
      const outflow = sectorVal.filter((x) => x.value < 0).map((x) => ({ name: x.name, value: +Math.abs(x.value).toFixed(2) }));
      const colorOf = {};
      state.sectors.forEach((s, i) => (colorOf[s] = PALETTE[i % PALETTE.length]));
      const series = [];
      if (inflow.length) {
        series.push({
          name: "净申购", type: "pie", radius: ["50%", "72%"], center: ["50%", "50%"],
          avoidLabelOverlap: true, itemStyle: { borderColor: "#0b1320", borderWidth: 2 }, label: { show: false },
          data: inflow.map((x) => ({ ...x, itemStyle: { color: colorOf[x.name] } })),
        });
      }
      if (outflow.length) {
        series.push({
          name: "净赎回", type: "pie", radius: ["30%", "44%"], center: ["50%", "50%"],
          itemStyle: { borderColor: "#0b1320", borderWidth: 2, opacity: 0.85 }, label: { show: false },
          data: outflow.map((x) => ({ value: x.value, name: x.name, itemStyle: { color: colorOf[x.name] } })),
        });
      }
      inst.setOption(
        {
          backgroundColor: "transparent",
          title: { show: false },
          tooltip: {
            trigger: "item", backgroundColor: "rgba(6,10,17,0.96)", borderColor: "rgba(70,210,190,0.4)",
            textStyle: { color: INK, fontSize: 11 },
            formatter: (p) => {
              const sign = p.seriesName === "净赎回" ? -1 : 1;
              const v = sign * p.value;
              return `${esc(p.name)}<br/>${p.seriesName} ${fmtVal(v, "amount", 2)}<br/>占比 ${p.percent}%`;
            },
          },
          series,
        },
        true
      );
      inst.resize();
      const legBox = $("cfLatestPieLegend");
      if (legBox) {
        legBox.innerHTML = sectorVal
          .map(
            (x) => `<div class="cf-pie-legend-item">
            <i style="background:${colorOf[x.name]}"></i>
            <span class="cf-pie-legend-name">${esc(x.name)}</span>
            <b class="${tone(x.value)}">${fmtVal(x.value, "amount", 1)}</b>
          </div>`
          )
          .join("");
      }
    }
  }
  function renderLatestSectorPies(latestDate, latest) {
    const wrap = $("cfLatestSectorPies");
    if (!wrap || !window.echarts) return;
    Object.values(state.latestSectorCharts || {}).forEach((c) => {
      try { c.dispose(); } catch (e) { /* ignore */ }
    });
    state.latestSectorCharts = {};
    const unitTxt = unitLabel("amount");
    const byCode = latest.byCode;
    const cards = [];
    state.sectors.forEach((sec, idx) => {
      const codes = state.codesBySector[sec] || [];
      const items = codes.map((code) => {
        const meta = state.byCode[code].meta;
        const v = byCode[code];
        return { code, name: labelOf(meta) || code, cum: v === null || v === undefined ? 0 : v };
      });
      const total = items.reduce((s, x) => s + (x.cum || 0), 0);
      cards.push({ sec, id: "cfLSP_" + idx, items, total });
    });
    wrap.innerHTML = cards
      .map((c) => {
        const legend = c.items
          .map(
            (it, i) => `<div class="cf-spc-leg-item">
              <i style="background:${PALETTE[i % PALETTE.length]}"></i>
              <span class="cf-spc-leg-name">${esc(it.name)}</span>
              <b class="${tone(it.cum)}">${fmtSigned(it.cum, 1)}</b>
            </div>`
          )
          .join("");
        return `<div class="cf-sector-pie-card">
          <div class="cf-spc-head">
            <span class="cf-spc-title">${esc(c.sec)}</span>
            <span class="cf-spc-total ${tone(c.total)}">${fmtSigned(c.total, 1)} ${unitTxt}</span>
          </div>
          <div id="${c.id}" class="cf-spc-chart"></div>
          <div class="cf-spc-legend">${legend}</div>
        </div>`;
      })
      .join("");
    cards.forEach((c) => {
      const el = document.getElementById(c.id);
      if (!el) return;
      const inst = window.echarts.init(el, null, { renderer: "canvas" });
      state.latestSectorCharts[c.id] = inst;
      const hasData = c.items.some((x) => (x.cum || 0) !== 0);
      const data = c.items.map((x, i) => ({
        name: x.name, value: Math.abs(x.cum || 0), __cum: x.cum || 0,
        itemStyle: { color: PALETTE[i % PALETTE.length] },
      }));
      inst.setOption(
        {
          backgroundColor: "transparent",
          title: hasData
            ? { show: false }
            : { text: "无数据", left: "center", top: "44%", textStyle: { color: MUTED, fontSize: 12 } },
          tooltip: {
            trigger: "item", backgroundColor: "rgba(6,10,17,0.96)", borderColor: "rgba(70,210,190,0.4)",
            textStyle: { color: INK, fontSize: 11 },
            formatter: (p) => {
              const v = p.data && p.data.__cum != null ? p.data.__cum : p.value;
              return `${esc(p.name)}<br/>当日净申购 ${fmtVal(v, "amount", 2)}<br/>占比 ${p.percent}%`;
            },
          },
          series: hasData
            ? [
                {
                  type: "pie", radius: ["46%", "72%"], center: ["50%", "50%"],
                  avoidLabelOverlap: true, label: { show: false },
                  itemStyle: { borderColor: "#0b1320", borderWidth: 2 }, data,
                },
              ]
            : [],
        },
        true
      );
      inst.on("click", () => {
        state.netSector = c.sec;
        const sel = $("cfNetSector");
        if (sel) sel.value = c.sec;
        renderNet();
        const anchor = $("cfNetChart");
        if (anchor) anchor.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    });
  }
  function renderAll() {
    const rangeMeta = $("cfRangeMeta");
    if (rangeMeta) {
      const n = state.slicedDates.length;
      rangeMeta.textContent = n
        ? `已选 ${n} 个交易日 · ${state.slicedDates[0]} ~ ${state.slicedDates[n - 1]}`
        : "无可选交易日";
    }
    const ld = latestDayInfo();
    const lv = latestValues(ld.date);
    renderLatestTotal(ld.date, lv);
    renderLatestSectorPies(ld.date, lv);
    renderTotal();
    renderSectorPies();
    renderNet();
    renderPnlSnapshot();
    renderPnlDaily();
    if (!state.detailCode && state.allCodes.length) state.detailCode = state.allCodes[0];
    populateFundSelect();
    renderRaw();
  }
  function rerenderForRange() {
    applyRange();
    if (state.detailCode) {
      const sel = $("cfFundSelect");
      if (sel && sel.value !== state.detailCode) sel.value = state.detailCode;
    }
    renderAll();
  }

  function renderSignals(data) {
    const sigs = data.signals || [];
    const box = $("cfSignals");
    $("cfSignalHint").textContent = data.prev_date ? `对比上一交易日 ${data.prev_date}` : "暂无上一交易日基准";
    if (!sigs.length) {
      box.innerHTML = `<p class="cf-empty">当前无异常护盘信号。</p>`;
      return;
    }
    box.innerHTML = sigs
      .map((g) => {
        const isHigh = g.level === "high";
        const conf = g.confidence != null ? `<span class="cf-signal-conf">置信 ${Math.round(g.confidence * 100)}%</span>` : "";
        const amt = g.amount_yi != null ? `<span class="cf-signal-amt">涉及 ${fmtSigned(g.amount_yi, 1)} 亿</span>` : "";
        return `<div class="cf-signal-card ${isHigh ? "is-high" : "is-mid"}">
          <div class="cf-signal-top"><span class="cf-signal-tag">${isHigh ? "高置信" : "中等"}</span>${conf}</div>
          <div class="cf-signal-msg">${esc(g.message)}</div>
          <div class="cf-signal-foot">${amt}</div>
        </div>`;
      })
      .join("");
  }
  async function loadSignals(refresh) {
    try {
      const etf = await getJson(`${API}/etf?refresh=${refresh ? 1 : 0}`);
      renderSignals(etf);
      $("cfMeta").textContent = [etf.date ? "交易日 " + etf.date : "", etf.fetched_at ? "抓取 " + String(etf.fetched_at).slice(5) : ""]
        .filter(Boolean)
        .join(" · ");
    } catch (e) {
      $("cfSignals").innerHTML = `<p class="cf-empty">护盘信号加载失败：${esc(e.message)}</p>`;
    }
  }

  async function loadAll(refresh) {
    clearError();
    setLive("LOADING", "loading");
    try {
      const raw = await getJson(`${API}/matrix?limit=250&refresh=${refresh ? 1 : 0}`);
      buildStore(raw);
      renderNotice(state);
      const rangeMeta = $("cfRangeMeta");
      if (rangeMeta) {
        rangeMeta.textContent = `${state.dates.length} 个交易日可用 ${state.__nullHeavy ? "· 部分份额缺失" : ""}`;
      }
      populateNetSector();
      populatePnlEtf();
      renderAll();
      setLive("OK", "ok");
    } catch (e) {
      showError("矩阵数据加载失败：" + e.message);
      setLive("ERR", "err");
    }
    loadSignals(refresh);
  }

  function bindModuleTabs() {
    const tabs = document.querySelectorAll(".cf-module-tab");
    const panels = document.querySelectorAll(".cf-module");
    if (!tabs.length || !panels.length) return;
    tabs.forEach((btn) => {
      btn.addEventListener("click", () => {
        const mod = btn.dataset.module;
        tabs.forEach((b) => b.classList.toggle("is-active", b === btn));
        panels.forEach((p) => p.classList.toggle("hidden", p.dataset.module !== mod));
        Object.values(state.charts).forEach((c) => c && c.resize());
      });
    });
  }

  function bind() {
    bindModuleTabs();
    $("cfRefreshBtn").addEventListener("click", () => loadAll(true));
    const startEl = $("cfStartDate");
    const endEl = $("cfEndDate");
    if (startEl) {
      startEl.addEventListener("change", () => {
        state.startDate = startEl.value || state.startDate;
        if (state.endDate && state.startDate > state.endDate) {
          state.endDate = state.startDate;
          if (endEl) endEl.value = state.endDate;
        }
        if (state.raw) rerenderForRange();
      });
    }
    if (endEl) {
      endEl.addEventListener("change", () => {
        state.endDate = endEl.value || state.endDate;
        if (state.startDate && state.endDate < state.startDate) {
          state.startDate = state.endDate;
          if (startEl) startEl.value = state.startDate;
        }
        if (state.raw) rerenderForRange();
      });
    }
    document.querySelectorAll("#cfQuickRange button").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#cfQuickRange button").forEach((b) => b.classList.toggle("is-active", b === btn));
        initRangeFromDays(Number(btn.dataset.days) || 60);
        if (state.raw) rerenderForRange();
      });
    });
    window.addEventListener("resize", () => {
      Object.values(state.charts).forEach((c) => c && c.resize());
      Object.values(state.sectorCharts || {}).forEach((c) => c && c.resize());
      Object.values(state.latestSectorCharts || {}).forEach((c) => c && c.resize());
    });
  }

  function start() {
    bind();
    waitEcharts()
      .then(() => loadAll(false))
      .catch((e) => {
        showError(e.message);
        setLive("ERR", "err");
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
