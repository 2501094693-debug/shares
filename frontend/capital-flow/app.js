(() => {
  "use strict";

  const API = "/api/money/national-team";

  const $ = (id) => document.getElementById(id);

  function fmtYi(v) {
    if (v === null || v === undefined || Number.isNaN(Number(v))) return "—";
    const n = Number(v);
    const sign = n > 0 ? "+" : "";
    return sign + n.toFixed(2);
  }
  function fmtPct(v) {
    if (v === null || v === undefined || Number.isNaN(Number(v))) return "—";
    const n = Number(v);
    const sign = n > 0 ? "+" : "";
    return sign + n.toFixed(2) + "%";
  }
  function tone(v) {
    const n = Number(v);
    if (!Number.isFinite(n) || n === 0) return "";
    return n > 0 ? "up" : "down"; // A股：红涨绿跌
  }
  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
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

  let state = { etf: null, implied: null, selected: null };

  // ---------- 概览卡 ----------
  function renderCards(data) {
    const s = data.summary || {};
    const cards = [
      { label: "今日合计净申购", value: fmtYi(s.total_inflow_yi), unit: "亿", tone: tone(s.total_inflow_yi) },
      { label: "核心通道净申购", value: fmtYi(s.core_net_buy_yi), unit: "亿", tone: tone(s.core_net_buy_yi) },
      { label: "沪深300 涨跌", value: data.index_pct === null || data.index_pct === undefined ? "—" : fmtPct(data.index_pct), unit: "", tone: tone(data.index_pct) },
      { label: "护盘信号", value: String((data.signals || []).length), unit: "条", tone: "" },
    ];
    $("cfCards").innerHTML = cards
      .map(
        (c) => `
      <div class="cf-card">
        <div class="cf-card-label">${esc(c.label)}</div>
        <div class="cf-card-value ${c.tone}">${esc(c.value)}<span class="cf-card-unit">${esc(c.unit)}</span></div>
      </div>`
      )
      .join("");
  }

  // ---------- 护盘信号 ----------
  function renderSignals(data) {
    const sigs = data.signals || [];
    const box = $("cfSignals");
    $("cfSignalHint").textContent = data.prev_date ? "对比上一交易日 " + data.prev_date : "暂无上一交易日基准";
    if (!sigs.length) {
      box.innerHTML = `<p class="cf-empty">当前无异常信号。</p>`;
      return;
    }
    box.innerHTML = sigs
      .map((g) => {
        const lvl = g.level === "high" ? "is-high" : "is-mid";
        const conf = g.confidence != null ? `<span class="cf-conf">置信 ${Math.round(g.confidence * 100)}%</span>` : "";
        const amt = g.amount_yi != null ? `<span class="cf-amt">${fmtYi(g.amount_yi)} 亿</span>` : "";
        return `<div class="cf-signal ${lvl}">
          <span class="cf-signal-dot"></span>
          <span class="cf-signal-msg">${esc(g.message)}</span>
          ${amt}${conf}
        </div>`;
      })
      .join("");
  }

  // ---------- 板块流向 ----------
  function renderSectors(data) {
    const rows = (data.summary && data.summary.by_sector) || [];
    const max = rows.reduce((m, r) => Math.max(m, Math.abs(Number(r.inflow_yi) || 0)), 0) || 1;
    $("cfSectors").innerHTML = rows
      .map((r) => {
        const v = Number(r.inflow_yi) || 0;
        const w = Math.max(2, Math.round((Math.abs(v) / max) * 100));
        const cls = v > 0 ? "up" : v < 0 ? "down" : "";
        return `<div class="cf-sector-row">
          <span class="cf-sector-name">${esc(r.sector)}</span>
          <span class="cf-bar-wrap"><span class="cf-bar ${cls}" style="width:${w}%"></span></span>
          <span class="cf-sector-val ${cls}">${fmtYi(v)} 亿</span>
        </div>`;
      })
      .join("") || `<p class="cf-empty">暂无数据</p>`;
  }

  // ---------- ETF 明细表 ----------
  function renderEtfTable(data) {
    const items = data.items || [];
    const cumMap = {};
    ((state.implied && state.implied.items) || []).forEach((it) => {
      cumMap[it.code] = it;
    });
    $("cfEtfHint").textContent = items.length ? items.length + " 只" + (data.date ? " · " + data.date : "") : "";
    const body = $("cfEtfBody");
    if (!items.length) {
      body.innerHTML = `<tr><td colspan="8" class="cf-empty">暂无快照数据</td></tr>`;
      return;
    }
    body.innerHTML = items
      .map((it) => {
        const cum = cumMap[it.code];
        const cumVal = cum ? cum.cumulative_net_buy_yi : null;
        const cumRatio = cum ? cum.cumulative_ratio : null;
        const sel = state.selected === it.code ? "is-selected" : "";
        return `<tr class="cf-etf-row ${sel}" data-code="${esc(it.code)}">
          <td class="cf-code">${esc(it.code)}</td>
          <td>${esc(it.name)}</td>
          <td>${esc(it.sector)}</td>
          <td class="num ${tone(it.shares_pct_chg)}">${fmtPct(it.shares_pct_chg)}</td>
          <td class="num ${tone(it.est_net_buy_yi)}">${fmtYi(it.est_net_buy_yi)}</td>
          <td class="num ${tone(cumVal)}">${fmtYi(cumVal)}</td>
          <td class="num">${cumRatio === null || cumRatio === undefined ? "—" : (cumRatio * 100).toFixed(2) + "%"}</td>
          <td class="num">${it.market_value_yi === null || it.market_value_yi === undefined ? "—" : Number(it.market_value_yi).toFixed(1)}</td>
        </tr>`;
      })
      .join("");

    body.querySelectorAll(".cf-etf-row").forEach((row) => {
      row.addEventListener("click", () => selectEtf(row.dataset.code));
    });
  }

  // ---------- 基金层面累计持仓 ----------
  function renderImplied(data) {
    const items = data.items || [];
    const body = $("cfImpliedBody");
    $("cfImpliedHint").textContent = data.date ? data.date : "";
    if (!items.length) {
      body.innerHTML = `<tr><td colspan="4" class="cf-empty">暂无数据</td></tr>`;
      $("cfImpliedFoot").innerHTML = "";
      return;
    }
    body.innerHTML = items
      .map((it) => {
        const sel = state.selected === it.code ? "is-selected" : "";
        return `<tr class="cf-etf-row ${sel}" data-code="${esc(it.code)}">
          <td class="cf-code">${esc(it.code)}</td>
          <td class="num ${tone(it.est_net_buy_today_yi)}">${fmtYi(it.est_net_buy_today_yi)}</td>
          <td class="num ${tone(it.cumulative_net_buy_yi)}">${fmtYi(it.cumulative_net_buy_yi)}</td>
          <td class="num">${it.cumulative_ratio === null || it.cumulative_ratio === undefined ? "—" : (it.cumulative_ratio * 100).toFixed(2) + "%"}</td>
        </tr>`;
      })
      .join("");

    const s = data.summary || {};
    $("cfImpliedFoot").innerHTML = `合计：今日净申购 <b class="${tone(s.today_net_buy_yi)}">${fmtYi(s.today_net_buy_yi)}</b> 亿 ·
      累计推算 <b class="${tone(s.cumulative_net_buy_yi)}">${fmtYi(s.cumulative_net_buy_yi)}</b> 亿 ·
      监控规模 ${s.total_market_value_yi != null ? Number(s.total_market_value_yi).toFixed(0) : "—"} 亿`;

    body.querySelectorAll(".cf-etf-row").forEach((row) => {
      row.addEventListener("click", () => selectEtf(row.dataset.code));
    });
  }

  // ---------- 每日份额 / 成交额 柱状走势（时间序列，内联 SVG） ----------
  function dailyBarsSVG(series, field, unit, colorClass) {
    const W = 360;
    const H = 132;
    const padL = 10, padR = 10, padT = 12, padB = 20;
    const n = series.length;
    const vals = series.map((p) => Math.max(0, Number(p[field]) || 0));
    const maxV = Math.max(1e-9, ...vals);
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const slot = plotW / Math.max(n, 1);
    const barW = Math.max(2, slot * 0.66);
    const bars = series
      .map((p, i) => {
        const v = vals[i];
        const bh = (v / maxV) * plotH;
        const x = padL + i * slot + (slot - barW) / 2;
        const y = padT + (plotH - bh);
        return `<rect class="cf-dailybar ${colorClass}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(0.6, bh).toFixed(1)}"><title>${esc(p.date)}  ${v.toFixed(2)}${unit}</title></rect>`;
      })
      .join("");
    const baseline = padT + plotH;
    const picks = n === 1 ? [0] : n === 2 ? [0, 1] : [0, Math.floor((n - 1) / 2), n - 1];
    const labels = [...new Set(picks)]
      .map((i) => {
        const cx = padL + i * slot + slot / 2;
        return `<text class="cf-svg-label" x="${cx.toFixed(1)}" y="${H - 6}" text-anchor="middle">${esc((series[i].date || "").slice(5))}</text>`;
      })
      .join("");
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" preserveAspectRatio="none">
      <line class="cf-axis" x1="${padL}" y1="${baseline}" x2="${W - padR}" y2="${baseline}"></line>
      ${bars}
      ${labels}
    </svg>`;
  }

  // 通用：可缩放/平移的柱状窗口图（成交额、份额共用）
  function renderWindowChart(wrap, st) {
    const series = st.series || [];
    const total = series.length;
    const size = Math.min(Math.max(8, st.size), total || 8);
    const end = total ? Math.min(Math.max(size, st.end), total) : 0;
    const slice = end ? series.slice(end - size, end) : [];
    const chart = wrap.querySelector(".cf-win-chart");
    chart.innerHTML = slice.length
      ? dailyBarsSVG(slice, st.field, st.unit, st.colorClass)
      : `<p class="cf-empty">暂无数据</p>`;
    const rng = wrap.querySelector(".cf-win-range");
    if (rng) {
      rng.textContent = slice.length
        ? `${slice[0].date} ~ ${slice[slice.length - 1].date}（${slice.length}/${total}）`
        : "";
    }
  }

  function buildWindowChart(title, series, field, unit, colorClass) {
    const st = { series, field, unit, colorClass, size: Math.min(60, series.length || 60), end: series.length };
    const wrap = document.createElement("div");
    wrap.className = "cf-win";
    wrap.innerHTML = `<div class="cf-daily-title">${esc(title)}</div>
      <div class="cf-trend-tools">
        <button type="button" class="cf-mini-btn" data-a="zoomIn">放大</button>
        <button type="button" class="cf-mini-btn" data-a="zoomOut">缩小</button>
        <button type="button" class="cf-mini-btn" data-a="earlier">◀ 更早</button>
        <button type="button" class="cf-mini-btn" data-a="later">更近 ▶</button>
        <button type="button" class="cf-mini-btn" data-a="reset">重置</button>
        <span class="cf-trend-range cf-win-range"></span>
      </div>
      <div class="cf-daily-chart cf-win-chart"></div>`;
    wrap.querySelectorAll("[data-a]").forEach((b) =>
      b.addEventListener("click", () => {
        const len = series.length || 0;
        const a = b.dataset.a;
        if (a === "zoomIn") st.size = Math.max(8, Math.round(st.size / 2));
        else if (a === "zoomOut") st.size = Math.min(len || 8, Math.max(8, Math.round(st.size * 2)));
        else if (a === "earlier") st.end = Math.max(st.size, st.end - Math.round(st.size / 2));
        else if (a === "later") st.end = Math.min(len, st.end + Math.round(st.size / 2));
        else if (a === "reset") {
          st.size = Math.min(60, len || 60);
          st.end = len;
        }
        renderWindowChart(wrap, st);
      })
    );
    renderWindowChart(wrap, st);
    return wrap;
  }

  async function selectEtf(code) {
    if (!code) return;
    state.selected = code;
    document.querySelectorAll(".cf-etf-row").forEach((r) => {
      r.classList.toggle("is-selected", r.dataset.code === code);
    });
    const meta = (state.etf && (state.etf.items || []).find((x) => x.code === code)) || {};
    const nm = meta.name || code;
    $("cfTrendTitle").textContent = `每日走势 · ${nm} ${code}`;
    $("cfTrendHint").textContent = "两张图均可放大/缩小/平移加载更多；份额=季度历史+每日快照";
    const container = $("cfTrend");
    container.innerHTML = `<p class="cf-empty">加载中…</p>`;
    try {
      const data = await getJson(`${API}/etf/${encodeURIComponent(code)}/daily?limit=800`);
      const amt = data.amount_series || [];
      const shr = data.shares_series || [];
      container.innerHTML = "";
      container.appendChild(
        buildWindowChart(`${nm} 每日成交额（亿元，估算）`, amt, "amount_yi", "亿元", "amount")
      );
      container.appendChild(
        buildWindowChart(`${nm} 每日份额（亿份）`, shr, "shares_yi", "亿份", "shares")
      );
    } catch (e) {
      container.innerHTML = `<p class="cf-empty">读取走势失败：${esc(e.message)}</p>`;
    }
  }

  // ---------- 季报持仓穿透 ----------
  let holdLoaded = false;
  function toggleHold() {
    const body = $("cfHoldBody");
    const head = $("cfHoldHead");
    const open = body.classList.contains("hidden");
    body.classList.toggle("hidden", !open);
    head.setAttribute("aria-expanded", open ? "true" : "false");
    if (open && !holdLoaded) {
      $("cfHoldResult").innerHTML = `<p class="cf-empty">输入股票代码后点击「扫描」。</p>`;
    }
  }

  async function scanHoldings() {
    const codes = ($("cfHoldCodes").value || "").split(",").map((s) => s.trim()).filter(Boolean);
    const scope = $("cfHoldScope").value;
    const box = $("cfHoldResult");
    if (!codes.length) {
      box.innerHTML = `<p class="cf-empty">请输入至少一个股票代码。</p>`;
      return;
    }
    if (codes.length > 800) {
      box.innerHTML = `<p class="cf-empty">一次最多 800 只。</p>`;
      return;
    }
    box.innerHTML = `<p class="cf-empty">扫描中（逐只拉取，稍候）…</p>`;
    try {
      const data = await getJson(`${API}/holdings?codes=${encodeURIComponent(codes.join(","))}&scope=${encodeURIComponent(scope)}`);
      renderHoldings(data);
      holdLoaded = true;
    } catch (e) {
      box.innerHTML = `<p class="cf-empty">扫描失败：${esc(e.message)}</p>`;
    }
  }

  function renderHoldings(data) {
    const rows = data.summary || [];
    const box = $("cfHoldResult");
    if (!rows.length) {
      box.innerHTML = `<p class="cf-empty">在所选股票池中未识别到国家队持仓（可能未进前十大，或股票池过小）。扫描 ${data.scanned || 0} 只，命中 ${data.matched || 0} 条。</p>`;
      return;
    }
    let html = `<p class="cf-hint-line">扫描 ${data.scanned || 0} 只，命中 ${data.matched || 0} 条${data.failed && data.failed.length ? "（失败 " + data.failed.length + "）" : ""}</p>`;
    html += `<div class="cf-table-scroll"><table class="cf-table"><thead><tr>
      <th>报告期</th><th>实体</th><th class="num">记录数</th><th class="num">累计市值(亿)</th><th class="num">环比(股)</th>
      </tr></thead><tbody>`;
    rows.forEach((r) => {
      html += `<tr>
        <td>${esc(r.report_date)}</td>
        <td>${esc(r.entity_label)}</td>
        <td class="num">${r.hold_count}</td>
        <td class="num">${r.total_market_value_yi != null ? Number(r.total_market_value_yi).toFixed(2) : "—"}</td>
        <td class="num ${tone(r.net_change_shares)}">${r.net_change_shares != null ? Math.round(r.net_change_shares).toLocaleString() : "—"}</td>
      </tr>`;
    });
    html += `</tbody></table></div>`;
    box.innerHTML = html;
  }

  // ---------- 主流程 ----------
  function renderNotice(data) {
    const box = $("cfNotice");
    if (!data.prev_date) {
      box.classList.remove("hidden");
      box.innerHTML = `首次运行尚无<a>上一交易日快照</a>，今日仅记录基准，各项\"净申购\"暂为 0。请明日收盘后再查看差分，或稍后再次刷新以累积多日快照。`;
    } else {
      box.classList.add("hidden");
    }
  }

  async function loadAll(refresh) {
    clearError();
    $("cfLiveDot").textContent = "LOADING";
    $("cfLiveDot").dataset.state = "loading";
    try {
      // 概览 + 明细（今日快照）
      const etf = await getJson(`${API}/etf?refresh=${refresh ? 1 : 0}`);
      state.etf = etf;
      renderCards(etf);
      renderSignals(etf);
      renderSectors(etf);
      renderNotice(etf);
      $("cfMeta").textContent = etf.fetched_at ? "抓取于 " + etf.fetched_at : "";

      // 基金层面累计持仓
      try {
        const implied = await getJson(`${API}/implied`);
        state.implied = implied;
        renderImplied(implied);
      } catch (e) {
        $("cfImpliedBody").innerHTML = `<tr><td colspan="4" class="cf-empty">${esc(e.message)}</td></tr>`;
        $("cfImpliedFoot").textContent = "";
      }

      // ETF 明细依赖 implied 的累计列，放在 implied 之后渲染
      renderEtfTable(etf);

      // 默认自动展示第一只基金的每日走势，避免走势区一片空白
      if (!state.selected) {
        const first = (etf.items || [])[0];
        if (first) selectEtf(first.code);
      }

      $("cfLiveDot").textContent = "OK";
      $("cfLiveDot").dataset.state = "ok";
    } catch (e) {
      showError(e.message);
      $("cfLiveDot").textContent = "ERR";
      $("cfLiveDot").dataset.state = "err";
    }
  }

  // ---------- 区间资金对比（柱状图） ----------
  function isoDay(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function setDefaultRange(days) {
    const endVal = $("cfRangeEnd").value || isoDay(new Date());
    const end = new Date(endVal + "T00:00:00");
    const start = new Date(end);
    start.setDate(start.getDate() - (days || 30));
    $("cfRangeStart").value = isoDay(start);
    $("cfRangeEnd").value = isoDay(end);
  }

  async function loadFundPicker() {
    try {
      const data = await getJson(`${API}/universe`);
      const items = data.items || [];
      state.funds = items;
      const box = $("cfFundPicker");
      box.innerHTML = items
        .map(
          (m) => `<label class="cf-fund-chip">
            <input type="checkbox" value="${esc(m.code)}" checked />
            <span>${esc(m.name)}<i>${esc(m.code)}</i></span>
          </label>`
        )
        .join("");
      box.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
        cb.addEventListener("change", () => computeRange());
      });
    } catch (e) {
      $("cfFundPicker").innerHTML = `<p class="cf-empty">基金清单加载失败：${esc(e.message)}</p>`;
    }
  }

  function selectedCodes() {
    const cbs = $("cfFundPicker").querySelectorAll('input[type="checkbox"]');
    return Array.from(cbs).filter((c) => c.checked).map((c) => c.value);
  }

  function renderBarChart(container, items, getVal, toneMode) {
    if (!items.length) {
      container.innerHTML = `<p class="cf-empty">无数据</p>`;
      return;
    }
    const max = items.reduce((m, it) => Math.max(m, Math.abs(getVal(it) || 0)), 0) || 1;
    container.innerHTML = items
      .map((it) => {
        const v = Number(getVal(it)) || 0;
        const w = Math.max(1.5, (Math.abs(v) / max) * 100);
        let cls = "";
        if (toneMode === "sign") cls = v > 0 ? "up" : v < 0 ? "down" : "";
        else cls = "accent";
        return `<div class="cf-barchart-row">
          <span class="cf-barchart-label" title="${esc(it.name)} ${esc(it.code)}">${esc(it.name || it.code)}</span>
          <span class="cf-barchart-track"><span class="cf-barchart-bar ${cls}" style="width:${w}%"></span></span>
          <span class="cf-barchart-val ${cls}">${fmtYi(v)}</span>
        </div>`;
      })
      .join("");
  }

  async function computeRange() {
    const codes = selectedCodes();
    const hint = $("cfRangeHint");
    if (!codes.length) {
      hint.textContent = "请至少选择一只基金。";
      $("cfChartNet").innerHTML = "";
      $("cfChartAmount").innerHTML = "";
      return;
    }
    const start = $("cfRangeStart").value;
    const end = $("cfRangeEnd").value;
    hint.textContent = "计算中…";
    try {
      const qs = new URLSearchParams();
      if (start) qs.set("start", start);
      if (end) qs.set("end", end);
      qs.set("codes", codes.join(","));
      const data = await getJson(`${API}/range?${qs.toString()}`);
      const items = data.items || [];
      renderBarChart($("cfChartNet"), items, (it) => it.net_buy_yi, "sign");
      renderBarChart($("cfChartAmount"), items, (it) => it.amount_sum_yi, "neutral");
      const s = data.summary || {};
      hint.textContent =
        `区间 ${data.start || start} ~ ${data.end || end} ｜ 快照点 ${data.points} ｜ ` +
        `${s.fund_count} 只基金 ｜ 合计净申购 ${fmtYi(s.total_net_buy_yi)} 亿 ｜ 合计成交额 ${fmtYi(s.total_amount_yi)} 亿`;
    } catch (e) {
      hint.textContent = "计算失败：" + e.message;
    }
  }

  function bindRange() {
    setDefaultRange(30);
    $("cfRangeBtn").addEventListener("click", computeRange);
    $("cfRangeStart").addEventListener("change", computeRange);
    $("cfRangeEnd").addEventListener("change", computeRange);
    document.querySelectorAll(".cf-range-presets .cf-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".cf-range-presets .cf-chip").forEach((b) => b.classList.remove("is-active"));
        btn.classList.add("is-active");
        setDefaultRange(Number(btn.dataset.days) || 30);
        computeRange();
      });
    });
    $("cfFundAll").addEventListener("click", () => {
      $("cfFundPicker").querySelectorAll('input[type="checkbox"]').forEach((c) => (c.checked = true));
      computeRange();
    });
    $("cfFundNone").addEventListener("click", () => {
      $("cfFundPicker").querySelectorAll('input[type="checkbox"]').forEach((c) => (c.checked = false));
      computeRange();
    });
  }

  function bind() {
    $("cfRefreshBtn").addEventListener("click", () => loadAll(true));
    const head = $("cfHoldHead");
    head.addEventListener("click", toggleHold);
    head.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        toggleHold();
      }
    });
    $("cfHoldBtn").addEventListener("click", scanHoldings);
  }

  document.addEventListener("DOMContentLoaded", () => {
    const safe = (label, fn) => {
      try {
        return fn();
      } catch (e) {
        console.error("[capital-flow] " + label + " 初始化失败:", e);
      }
    };
    safe("bind", bind);
    safe("bindRange", bindRange);
    safe("loadAll", () => loadAll(false));
    (async () => {
      try {
        await loadFundPicker();
      } catch (e) {
        console.error("[capital-flow] loadFundPicker 失败:", e);
      }
      safe("computeRange", computeRange);
    })();
  });
})();
