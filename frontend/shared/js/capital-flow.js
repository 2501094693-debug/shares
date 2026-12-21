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
