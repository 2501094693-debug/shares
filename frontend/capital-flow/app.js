(() => {
  "use strict";

  const API = "/api/money/national-team";
  const SVG_NS = "http://www.w3.org/2000/svg";

  // ---------- \u989c\u8272\uff08\u5bf9\u9f50\u5168\u7ad9\u53d8\u91cf\uff09 ----------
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

  // ---------- \u683c\u5f0f\u5316 ----------
  function num(v) {
    if (v === null || v === undefined || v === "" || v === "-") return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  function fmtSigned(v, digits) {
    const n = num(v);
    if (n === null) return "\u2014";
    const d = digits === undefined ? 2 : digits;
    return (n > 0 ? "+" : "") + n.toFixed(d);
  }
  function fmtNum(v, digits) {
    const n = num(v);
    if (n === null) return "\u2014";
    const d = digits === undefined ? 2 : digits;
    return n.toLocaleString("zh-CN", { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  function unitLabel(unit) {
    return unit === "shares" ? "\u4ebf\u4efd" : "\u4ebf";
  }
  function fmtVal(v, unit, digits) {
    const s = fmtSigned(v, digits);
    return s === "\u2014" ? s : s + " " + unitLabel(unit);
  }
  function tone(v) {
    const n = num(v);
    if (n === null || Math.abs(n) < 0.004) return "";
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
    return it.issuer ? name + "\uff08" + it.issuer + "\uff09" : name;
  }
  function round2(v) {
    const n = num(v);
    return n === null ? null : Math.round(n * 100) / 100;
  }

  async function getJson(url) {
    const res = await fetch(url, { cache: "no-store" });
    let body;
    try {
      body = await res.json();
    } catch (e) {
      throw new Error("\u63a5\u53e3\u8fd4\u56de\u975e JSON\uff08" + res.status + "\uff09");
    }
    if (!body || body.ok === false) {
      throw new Error((body && body.error) || "\u63a5\u53e3\u9519\u8bef " + res.status);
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
      box.textContent = "\u90e8\u5206\u4ea4\u6613\u65e5\u4ea4\u6613\u6240\u4efd\u989d\u5c1a\u672a\u62ab\u9732\uff0c\u5bf9\u5e94\u70b9\u4f4d\u7559\u7a7a\uff1b\u51c0\u7533\u8d2d\u6309\u76f8\u90bb\u5df2\u62ab\u9732\u4ea4\u6613\u65e5\u5dee\u5206\u4f30\u7b97\uff0c\u8d8a\u65e9\u7684\u533a\u95f4\u6570\u636e\u53ef\u80fd\u8d8a\u7a00\u758f\u3002";
      box.classList.remove("hidden");
    } else {
      box.classList.add("hidden");
      box.textContent = "";
    }
  }

  // ---------- ECharts \u5ef6\u8fdf\u52a0\u8f7d ----------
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
          reject(new Error("\u56fe\u8868\u5e93\u52a0\u8f7d\u5931\u8d25\uff0c\u8bf7\u68c0\u67e5\u7f51\u7edc"));
        }
      }, 100);
    });
    return echartsReady;
  }

  // ---------- \u72b6\u6001 ----------
  const state = {
    raw: null,
    dates: [],
    slicedDates: [],
    byCode: {},
    sectors: [],
    codesBySector: {},
    allCodes: [],
    rangeDays: 60,
    unit: "amount",
    detailCode: null,
    netKey: "",
    charts: {},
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
        meta: { code: it.code, name: it.name, issuer: it.issuer, sector: it.sector || "\u5176\u4ed6", priority: it.priority },
        rows,
      };
      const sec = it.sector || "\u5176\u4ed6";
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
    applyRange();
  }

  function applyRange() {
    const all = state.dates;
    const n = state.rangeDays;
    state.slicedDates = n > 0 && all.length > n ? all.slice(all.length - n) : all.slice();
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
    return {
      net,
      cum,
      shNet,
      cumSh,
      cumAmount: acc,
      cumShares,
      firstDate: dates[0] || "",
      lastDate: dates[N - 1] || "",
    };
  }

  function sectorAgg(sector) {
    return aggregate(state.codesBySector[sector] || []);
  }

  function pickUnit(agg) {
    if (state.unit === "shares") {
      return { bars: agg.shNet, cum: agg.cumSh, total: agg.cumShares };
    }
    return { bars: agg.net, cum: agg.cum, total: agg.cumAmount };
  }

  function flowSplit(u) {
    let inflow = 0;
    let outflow = 0;
    let inDays = 0;
    let outDays = 0;
    (u.bars || []).forEach((v) => {
      if (v === null) return;
      if (v > 0) {
        inflow += v;
        inDays++;
      } else if (v < 0) {
        outflow += v;
        outDays++;
      }
    });
    return { inflow: round2(inflow), outflow: round2(outflow), inDays, outDays };
  }

  // ---------- 04 \u603b\u7d2f\u8ba1 + \u997c\u56fe ----------
  function renderTotal() {
    const agg = aggregate(state.allCodes);
    const u = pickUnit(agg);
    const split = flowSplit(u);
    const etfCount = state.allCodes.length;
    const secCount = state.sectors.length;
    const rangeTxt = `${state.slicedDates[0] || "\u2014"} ~ ${state.slicedDates[state.slicedDates.length - 1] || "\u2014"}`;
    const cards = [
      {
        label: "\u533a\u95f4\u7d2f\u8ba1\u51c0\u7533\u8d2d\uff08\u56fd\u5bb6\u961f\u603b\u7d2f\u8ba1\uff09",
        value: fmtVal(u.total, state.unit, 1),
        tone: tone(u.total),
        big: true,
        sub: `\u7d2f\u8ba1\u7533\u8d2d ${fmtSigned(split.inflow, 1)} \uff5c \u7d2f\u8ba1\u8d4e\u56de ${fmtSigned(split.outflow, 1)} ${unitLabel(state.unit)}`,
      },
      {
        label: "\u7d2f\u8ba1\u7533\u8d2d\uff08\u4ec5\u8ba1\u51c0\u6d41\u5165\u65e5\uff09",
        value: fmtVal(split.inflow, state.unit, 1),
        tone: "up",
        sub: `\u6d41\u5165 ${split.inDays} \u5929`,
      },
      {
        label: "\u7d2f\u8ba1\u8d4e\u56de\uff08\u4ec5\u8ba1\u51c0\u6d41\u51fa\u65e5\uff09",
        value: fmtVal(split.outflow, state.unit, 1),
        tone: "down",
        sub: `\u6d41\u51fa ${split.outDays} \u5929`,
      },
      {
        label: "\u8986\u76d6",
        value: `${etfCount} \u53ea / ${secCount} \u677f\u5757`,
        tone: "",
        sub: `\u533a\u95f4 ${state.slicedDates.length} \u4e2a\u4ea4\u6613\u65e5 \u00b7 ${rangeTxt}`,
      },
    ];
    $("cfTotalKpis").innerHTML = cards
      .map(
        (c) => `<div class="cf-total-kpi ${c.tone ? "is-" + c.tone : ""} ${c.big ? "is-big" : ""}">
        <span class="cf-kpi-label">${esc(c.label)}</span>
        <span class="cf-total-value ${c.tone}">${esc(c.value)}</span>
        <span class="cf-kpi-sub">${esc(c.sub)}</span>
      </div>`
      )
      .join("");
    $("cfTotalHint").textContent =
      `\u533a\u95f4\u7d2f\u8ba1\u51c0\u7533\u8d2d \u00b7 \u7ea2=\u51c0\u7533\u8d2d\uff0c\u7eff=\u51c0\u8d4e\u56de \u00b7 ${state.unit === "shares" ? "\u4efd\u989d\u53e3\u5f84" : "\u91d1\u989d\u53e3\u5f84"}`;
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
    const totalIn = inflow.reduce((s, x) => s + x.value, 0);
    const totalOut = outflow.reduce((s, x) => s + x.value, 0);
    const net = totalIn - totalOut;
    const colorOf = {};
    state.sectors.forEach((s, i) => (colorOf[s] = PALETTE[i % PALETTE.length]));

    const unitTxt = unitLabel(state.unit);
    const centerNet = (net > 0 ? "+" : "") + net.toFixed(1);
    const series = [];
    if (inflow.length) {
      series.push({
        name: "\u51c0\u7533\u8d2d",
        type: "pie",
        radius: ["50%", "72%"],
        center: ["50%", "50%"],
        avoidLabelOverlap: true,
        itemStyle: { borderColor: "#0b1320", borderWidth: 2 },
        label: { show: false },
        data: inflow.map((x) => ({ ...x, itemStyle: { color: colorOf[x.name] } })),
      });
    }
    if (outflow.length) {
      series.push({
        name: "\u51c0\u8d4e\u56de",
        type: "pie",
        radius: ["30%", "44%"],
        center: ["50%", "50%"],
        itemStyle: { borderColor: "#0b1320", borderWidth: 2, opacity: 0.85 },
        label: { show: false },
        data: outflow.map((x) => ({ value: x.value, name: x.name, itemStyle: { color: colorOf[x.name] } })),
      });
    }

    inst.setOption(
      {
        backgroundColor: "transparent",
        tooltip: {
          trigger: "item",
          backgroundColor: "rgba(6,10,17,0.96)",
          borderColor: "rgba(70,210,190,0.4)",
          textStyle: { color: INK, fontSize: 11 },
          formatter: (p) => {
            const sign = p.seriesName === "\u51c0\u8d4e\u56de" ? -1 : 1;
            const v = sign * p.value;
            return `${esc(p.name)}<br/>${p.seriesName} ${fmtVal(v, state.unit, 2)}<br/>\u5360\u6bd4 ${p.percent}%`;
          },
        },
        title: [
          {
            text: (net > 0 ? "+" : "") + centerNet,
            subtext: `\u7d2f\u8ba1\u51c0\u7533\u8d2d(${unitTxt})`,
            left: "center",
            top: "41%",
            textAlign: "center",
            textStyle: { color: net >= 0 ? UP : DOWN, fontSize: 20, fontWeight: 600, fontFamily: "Oxanium, sans-serif" },
            subtextStyle: { color: MUTED, fontSize: 10 },
          },
        ],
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

  // ---------- 01 \u539f\u59cb\u6570\u636e\uff1a\u9010\u53ea ETF \u53cc\u67f1\u72b6\u56fe ----------
  function drawMini(el, values, dates, color) {
    const width = Math.max(el.clientWidth || 0, 90);
    const height = Math.max(el.clientHeight || 0, 46);
    el.innerHTML = "";
    const valid = values.filter((v) => v !== null);
    if (!valid.length) {
      el.innerHTML = '<p class="cf-mini-empty">\u6682\u65e0</p>';
      return;
    }
    const max = Math.max(...valid, 1e-9);
    const padT = 4;
    const padB = 3;
    const plotH = Math.max(10, height - padT - padB);
    const step = width / values.length;
    const gap = step > 4 ? Math.min(2, step * 0.26) : 0.2;
    const barW = Math.max(0.6, step - gap);
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("width", width);
    svg.setAttribute("height", height);
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    const base = document.createElementNS(SVG_NS, "line");
    base.setAttribute("x1", 0);
    base.setAttribute("y1", height - padB + 0.5);
    base.setAttribute("x2", width);
    base.setAttribute("y2", height - padB + 0.5);
    base.setAttribute("stroke", "rgba(70,210,190,0.2)");
    svg.appendChild(base);

    values.forEach((v, i) => {
      if (v === null) return;
      const h = Math.max(0.8, (v / max) * plotH);
      const rect = document.createElementNS(SVG_NS, "rect");
      rect.setAttribute("x", (i * step + gap / 2).toFixed(2));
      rect.setAttribute("y", (height - padB - h).toFixed(2));
      rect.setAttribute("width", barW.toFixed(2));
      rect.setAttribute("height", h.toFixed(2));
      rect.setAttribute("fill", color);
      rect.setAttribute("opacity", "0.85");
      rect.setAttribute("rx", Math.min(1, barW / 2).toFixed(2));
      const title = document.createElementNS(SVG_NS, "title");
      title.textContent = `${dates[i] || ""} ${fmtNum(v, 2)} \u4ebf\u4efd`;
      rect.appendChild(title);
      svg.appendChild(rect);
    });
    el.appendChild(svg);
  }

  function renderRawGrid() {
    const grid = $("cfRawGrid");
    if (!grid) return;
    if (!state.allCodes.length) {
      grid.innerHTML = '<p class="cf-empty">\u6682\u65e0 ETF \u539f\u59cb\u6570\u636e</p>';
      return;
    }

    grid.innerHTML = state.allCodes
      .map((code) => {
        const meta = state.byCode[code].meta;
        const agg = aggregate([code]);
        const selected = state.detailCode === code ? " is-selected" : "";
        const dates = state.slicedDates;
        let latestShares = null;
        let firstShares = null;
        let latestVolume = null;
        dates.forEach((d) => {
          const r = rowOf(code, d);
          if (!r) return;
          const sh = num(r.shares_yi);
          if (sh !== null) {
            if (firstShares === null) firstShares = sh;
            latestShares = sh;
          }
          const vol = num(r.volume);
          if (vol !== null) latestVolume = vol / 1e6;
        });
        const shDelta = firstShares !== null && latestShares !== null ? round2(latestShares - firstShares) : null;
        return `<article class="cf-raw-card${selected}" data-code="${esc(code)}">
          <header class="cf-raw-head">
            <div class="cf-raw-title"><b>${esc(code)}</b><span>${esc(meta.name || "")}</span>${meta.issuer ? `<em>${esc(meta.issuer)}</em>` : ""}</div>
            <span class="cf-raw-sector">${esc(meta.sector)}</span>
          </header>
          <div class="cf-raw-net">
            <span>\u7d2f\u8ba1\u51c0\u7533\u8d2d</span>
            <b class="${tone(agg.cumAmount)}">${fmtSigned(agg.cumAmount, 2)}<small>\u4ebf</small></b>
            <span class="cf-raw-delta ${tone(shDelta)}">\u4efd\u989d ${fmtSigned(shDelta, 2)} \u4ebf\u4efd</span>
          </div>
          <div class="cf-raw-mini">
            <div class="cf-raw-chart-head"><span>\u6bcf\u65e5\u6210\u4ea4\u91cf<em>\u4ebf\u4efd</em></span><b>${fmtNum(latestVolume, 2)}</b></div>
            <div class="cf-mini-chart" data-field="volume"></div>
          </div>
          <div class="cf-raw-mini">
            <div class="cf-raw-chart-head"><span>\u6bcf\u65e5\u603b\u4efd\u989d<em>\u4ebf\u4efd</em></span><b>${fmtNum(latestShares, 2)}</b></div>
            <div class="cf-mini-chart" data-field="shares"></div>
          </div>
        </article>`;
      })
      .join("");

    grid.querySelectorAll(".cf-raw-card").forEach((card) => {
      const code = card.dataset.code;
      const dates = state.slicedDates;
      const volumeVals = dates.map((d) => {
        const r = rowOf(code, d);
        const v = r ? num(r.volume) : null;
        return v === null ? null : v / 1e6;
      });
      const shareVals = dates.map((d) => {
        const r = rowOf(code, d);
        return r ? num(r.shares_yi) : null;
      });
      drawMini(card.querySelector('[data-field="volume"]'), volumeVals, dates, ACCENT);
      drawMini(card.querySelector('[data-field="shares"]'), shareVals, dates, "#5b8def");
      card.addEventListener("click", () => selectEtf(code, true));
    });

    $("cfRawNote").textContent =
      `\u5c55\u793a\u6700\u8fd1 ${state.slicedDates.length} \u4e2a\u4ea4\u6613\u65e5 \u00b7 \u6210\u4ea4\u91cf\u4e3a\u817e\u8baf\u65e5K\uff081 \u624b = 100 \u4efd\uff0c\u6362\u7b97\u4e3a\u4ebf\u4efd\uff09\u00b7 \u4efd\u989d\u4e3a\u6caa\u6df1\u4ea4\u6613\u6240\u6bcf\u65e5\u62ab\u9732\u603b\u4efd\u989d\uff08\u7f3a\u5931\u7559\u7a7a\uff09`;
  }

  // ---------- 02 \u6bcf\u65e5\u51c0\u7533\u8d2d ----------
  function populateNetScope() {
    const sel = $("cfNetScope");
    if (!sel) return;
    let html = `<option value="">\u5168\u90e8\u76d1\u63a7 ETF\uff08\u5408\u8ba1\uff09</option>`;
    html += `<optgroup label="\u6309\u677f\u5757">`;
    state.sectors.forEach((s) => {
      html += `<option value="sec:${esc(s)}">\u677f\u5757 \u00b7 ${esc(s)}</option>`;
    });
    html += `</optgroup><optgroup label="\u6309 ETF">`;
    state.allCodes.forEach((code) => {
      const m = state.byCode[code].meta;
      html += `<option value="etf:${esc(code)}">${esc(code)} \u00b7 ${esc(labelOf(m))}</option>`;
    });
    html += `</optgroup>`;
    sel.innerHTML = html;
    sel.value = state.netKey;
    sel.onchange = () => {
      state.netKey = sel.value;
      renderNet();
    };
  }

  function netScopeInfo() {
    const key = state.netKey;
    if (key.startsWith("sec:")) {
      const sec = key.slice(4);
      return { codes: state.codesBySector[sec] || [], label: `\u677f\u5757\u300c${sec}\u300d` };
    }
    if (key.startsWith("etf:")) {
      const code = key.slice(4);
      const m = state.byCode[code] ? state.byCode[code].meta : null;
      return { codes: [code], label: m ? `${m.name || code}\uff08${code}\uff09` : code };
    }
    return { codes: state.allCodes, label: "\u5168\u90e8\u76d1\u63a7 ETF" };
  }

  function renderNet() {
    const inst = chart("cfNetChart");
    if (!inst) return;
    const info = netScopeInfo();
    const agg = aggregate(info.codes);
    const u = pickUnit(agg);
    const split = flowSplit(u);
    const dates = state.slicedDates;
    const unit = unitLabel(state.unit);

    const bars = dates.map((d, i) => (u.bars[i] === null ? null : +u.bars[i].toFixed(2)));
    const cum = dates.map((d, i) => (u.cum[i] === null ? null : +u.cum[i].toFixed(2)));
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
        grid: { left: 8, right: 18, top: 30, bottom: 8, containLabel: true },
        tooltip: {
          trigger: "axis",
          axisPointer: { type: "shadow" },
          backgroundColor: "rgba(6,10,17,0.96)",
          borderColor: "rgba(70,210,190,0.4)",
          textStyle: { color: INK, fontSize: 11 },
          formatter: (ps) => {
            const idx = ps[0].dataIndex;
            const v = bars[idx];
            const c = cum[idx];
            return `${esc(dates[idx])}<br/>\u6bcf\u65e5\u51c0\u7533\u8d2d ${fmtVal(v, state.unit, 2)}<br/>\u533a\u95f4\u7d2f\u8ba1 ${fmtVal(c, state.unit, 1)}`;
          },
        },
        xAxis: {
          type: "category",
          data: dates,
          axisLabel: { color: MUTED, fontSize: 10, hideOverlap: true },
          axisLine: { lineStyle: { color: LINE } },
          axisTick: { show: false },
        },
        yAxis: {
          type: "value",
          name: unit,
          nameTextStyle: { color: MUTED, fontSize: 10 },
          axisLabel: { color: MUTED, fontSize: 10, formatter: (v) => fmtSigned(v, 0) },
          splitLine: { lineStyle: { color: GRID } },
          axisLine: { show: false },
        },
        series: [
          {
            name: "\u6bcf\u65e5\u51c0\u7533\u8d2d",
            type: "bar",
            data: bars,
            barMaxWidth: 18,
            itemStyle: { color: (p) => (p.value >= 0 ? UP : DOWN), borderRadius: 1 },
            markLine: {
              silent: true,
              symbol: "none",
              lineStyle: { color: LINE, type: "solid" },
              data: [{ yAxis: 0 }],
              label: { show: false },
            },
          },
        ],
      },
      true
    );
    inst.resize();

    $("cfNetHint").textContent = `${info.label} \u00b7 \u9010\u65e5\u51c0\u7533\u8d2d \u00b7 ${unit}`;
    $("cfNetNote").textContent =
      `\u533a\u95f4 ${dates[0] || "\u2014"} ~ ${dates[dates.length - 1] || "\u2014"} \uff5c \u6d41\u5165 ${split.inDays} \u5929 / \u6d41\u51fa ${split.outDays} \u5929 \uff5c ` +
      `\u533a\u95f4\u7d2f\u8ba1\u51c0\u7533\u8d2d ${fmtVal(u.total, state.unit, 1)} \uff5c ` +
      `\u6700\u5927\u5355\u65e5\u51c0\u6d41\u5165 ${maxIn ? maxIn.d + " " + fmtVal(maxIn.v, state.unit, 2) : "\u2014"} \uff5c ` +
      `\u6700\u5927\u5355\u65e5\u51c0\u6d41\u51fa ${maxOut ? maxOut.d + " " + fmtVal(maxOut.v, state.unit, 2) : "\u2014"}`;
  }

  // ---------- 03 \u677f\u5757\u7d2f\u8ba1 ----------
  function renderSectorBar(list) {
    const inst = chart("cfSectorBar");
    if (!inst) return;
    const ordered = list.slice().sort((a, b) => a.value - b.value);
    inst.setOption(
      {
        backgroundColor: "transparent",
        grid: { left: 8, right: 70, top: 10, bottom: 8, containLabel: true },
        tooltip: {
          trigger: "axis",
          axisPointer: { type: "shadow" },
          backgroundColor: "rgba(6,10,17,0.96)",
          borderColor: "rgba(70,210,190,0.4)",
          textStyle: { color: INK, fontSize: 11 },
          formatter: (ps) => {
            const p = ps[0];
            return `${esc(p.name)}<br/>\u7d2f\u8ba1\u51c0\u7533\u8d2d ${fmtVal(p.value, state.unit, 2)}`;
          },
        },
        xAxis: {
          type: "value",
          axisLabel: { color: MUTED, fontSize: 10, formatter: (v) => fmtSigned(v, 0) },
          splitLine: { lineStyle: { color: GRID } },
          axisLine: { show: false },
        },
        yAxis: {
          type: "category",
          data: ordered.map((x) => x.sector),
          axisLabel: { color: MUTED, fontSize: 11 },
          axisLine: { lineStyle: { color: LINE } },
          axisTick: { show: false },
        },
        series: [
          {
            type: "bar",
            data: ordered.map((x) => ({
              value: +x.value.toFixed(2),
              itemStyle: { color: x.value >= 0 ? UP : DOWN, borderRadius: 2 },
            })),
            barMaxWidth: 20,
            label: {
              show: true,
              position: "right",
              color: MUTED,
              fontSize: 10,
              formatter: (p) => fmtSigned(p.value, 1),
            },
          },
        ],
      },
      true
    );
    inst.resize();
  }

  function renderSectors() {
    const hint = $("cfSectorHint");
    const metaEl = $("cfSectorMeta");
    const cardsEl = $("cfSectorCards");
    const unit = unitLabel(state.unit);
    const list = state.sectors
      .map((s) => {
        const a = sectorAgg(s);
        const u = pickUnit(a);
        const split = flowSplit(u);
        return {
          sector: s,
          value: round2(u.total) || 0,
          inflow: split.inflow,
          outflow: split.outflow,
          codes: (state.codesBySector[s] || []).slice().map((code) => {
            const uu = pickUnit(aggregate([code]));
            return { code, value: round2(uu.total) || 0 };
          }).sort((a, b) => b.value - a.value),
        };
      })
      .sort((a, b) => b.value - a.value);

    hint.textContent = `\u6309\u677f\u5757\u6c47\u603b + \u6bcf\u53ea ETF \u660e\u7ec6 \u00b7 ${state.unit === "shares" ? "\u4efd\u989d\u53e3\u5f84" : "\u91d1\u989d\u53e3\u5f84"} \u00b7 \u8fd1 ${state.rangeDays} \u4ea4\u6613\u65e5`;
    if (!list.length) {
      metaEl.textContent = "";
      cardsEl.innerHTML = '<p class="cf-empty">\u6682\u65e0\u677f\u5757\u6570\u636e</p>';
      return;
    }
    const pos = list.filter((x) => x.value > 0).length;
    const neg = list.filter((x) => x.value < 0).length;
    const total = list.reduce((s, x) => s + x.value, 0);
    metaEl.innerHTML =
      `<span>\u622a\u81f3 <b>${esc(state.slicedDates[state.slicedDates.length - 1] || "\u2014")}</b></span>` +
      `<span>\u5171 <b>${list.length}</b> \u4e2a\u677f\u5757 \u00b7 \u51c0\u6d41\u5165 <b>${pos}</b> / \u51c0\u6d41\u51fa <b>${neg}</b></span>` +
      `<span>\u5408\u8ba1 <b class="${tone(total)}">${fmtSigned(total, 2)} ${unit}</b></span>`;

    renderSectorBar(list);

    cardsEl.innerHTML = list
      .map((s) => {
        const rows = s.codes
          .map((it) => {
            const m = state.byCode[it.code].meta;
            const selected = it.code === state.detailCode ? " is-selected" : "";
            return `<div class="cf-sector-etf-row${selected}" data-code="${esc(it.code)}">
              <span class="cf-sector-etf-name"><b>${esc(it.code)}</b><em>${esc(m.name || m.issuer || "")}</em></span>
              <span class="cf-sector-etf-val ${tone(it.value)}">${fmtSigned(it.value, 2)}</span>
            </div>`;
          })
          .join("");
        return `<div class="cf-sector-card">
          <div class="cf-sector-card-head">
            <span class="cf-sector-card-name">${esc(s.sector)}<em>${s.codes.length} \u53ea</em></span>
            <span class="cf-sector-card-total ${tone(s.value)}">${fmtSigned(s.value, 2)}<small>${unit}</small></span>
          </div>
          <div class="cf-sector-card-sub"><span>\u7d2f\u8ba1\u7533\u8d2d <b class="up">${fmtSigned(s.inflow, 2)}</b></span><span>\u7d2f\u8ba1\u8d4e\u56de <b class="down">${fmtSigned(s.outflow, 2)}</b></span></div>
          <div class="cf-sector-etf-list">${rows}</div>
        </div>`;
      })
      .join("");

    cardsEl.querySelectorAll(".cf-sector-etf-row").forEach((row) => {
      row.addEventListener("click", () => selectEtf(row.dataset.code, true));
    });

    $("cfSectorNote").textContent =
      `\u677f\u5757\u4e0e ETF \u5747\u6309\u533a\u95f4\u7d2f\u8ba1\u51c0\u7533\u8d2d\u6392\u5e8f \u00b7 \u70b9\u51fb\u4efb\u610f ETF \u53ef\u5728 02 \u67e5\u770b\u5176\u6bcf\u65e5\u51c0\u7533\u8d2d\u8d70\u52bf\u3002`;
  }

  // ---------- \u9009\u62e9 ETF ----------
  function selectEtf(code, scrollToNet) {
    if (!code || !state.byCode[code]) return;
    state.detailCode = code;
    state.netKey = "etf:" + code;
    const sel = $("cfNetScope");
    if (sel && sel.value !== state.netKey) sel.value = state.netKey;
    document.querySelectorAll(".cf-raw-card").forEach((card) => {
      card.classList.toggle("is-selected", card.dataset.code === code);
    });
    document.querySelectorAll(".cf-sector-etf-row").forEach((row) => {
      row.classList.toggle("is-selected", row.dataset.code === code);
    });
    renderNet();
    if (scrollToNet) {
      const anchor = $("sec-net");
      if (anchor) anchor.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  // ---------- \u5168\u90e8\u91cd\u7ed8 ----------
  function renderAll() {
    renderRawGrid();
    renderNet();
    renderSectors();
    renderTotal();
  }

  function rerenderForRange() {
    applyRange();
    renderAll();
  }

  // ---------- \u5b63\u62a5\u6301\u4ed3 ----------
  async function scanHoldings() {
    const codes = ($("cfHoldCodes").value || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const scope = $("cfHoldScope").value;
    const box = $("cfHoldResult");
    if (!codes.length) {
      box.innerHTML = `<p class="cf-empty">\u8bf7\u8f93\u5165\u81f3\u5c11\u4e00\u4e2a\u80a1\u7968\u4ee3\u7801\u3002</p>`;
      return;
    }
    if (codes.length > 800) {
      box.innerHTML = `<p class="cf-empty">\u4e00\u6b21\u6700\u591a 800 \u53ea\u3002</p>`;
      return;
    }
    box.innerHTML = `<p class="cf-empty">\u626b\u63cf\u4e2d\uff08\u9010\u53ea\u62c9\u53d6\uff0c\u7a0d\u5019\uff09\u2026</p>`;
    try {
      const data = await getJson(`${API}/holdings?codes=${encodeURIComponent(codes.join(","))}&scope=${encodeURIComponent(scope)}`);
      renderHoldings(data);
      box.dataset.loaded = "1";
    } catch (e) {
      box.innerHTML = `<p class="cf-empty">\u626b\u63cf\u5931\u8d25\uff1a${esc(e.message)}</p>`;
    }
  }

  function renderHoldings(data) {
    const rows = data.summary || [];
    const box = $("cfHoldResult");
    if (!rows.length) {
      box.innerHTML = `<p class="cf-empty">\u672a\u8bc6\u522b\u5230\u56fd\u5bb6\u961f\u6301\u4ed3\uff08\u53ef\u80fd\u672a\u8fdb\u524d\u5341\u5927\uff0c\u6216\u80a1\u7968\u6c60\u8fc7\u5c0f\uff09\u3002\u626b\u63cf ${data.scanned || 0} \u53ea\uff0c\u547d\u4e2d ${data.matched || 0} \u6761\u3002</p>`;
      return;
    }
    let html = `<p class="cf-hint-line">\u626b\u63cf ${data.scanned || 0} \u53ea\uff0c\u547d\u4e2d ${data.matched || 0} \u6761${
      data.failed && data.failed.length ? "\uff08\u5931\u8d25 " + data.failed.length + "\uff09" : ""
    }</p>`;
    html += `<div class="cf-table-scroll"><table class="cf-table"><thead><tr>
      <th>\u62a5\u544a\u671f</th><th>\u5b9e\u4f53</th><th class="num">\u8bb0\u5f55\u6570</th><th class="num">\u7d2f\u8ba1\u5e02\u503c(\u4ebf)</th><th class="num">\u73af\u6bd4(\u80a1)</th>
      </tr></thead><tbody>`;
    rows.forEach((r) => {
      html += `<tr><td>${esc(r.report_date)}</td><td>${esc(r.entity_label)}</td><td class="num">${r.hold_count}</td>
        <td class="num">${r.total_market_value_yi != null ? Number(r.total_market_value_yi).toFixed(2) : "\u2014"}</td>
        <td class="num ${tone(r.net_change_shares)}">${r.net_change_shares != null ? Math.round(r.net_change_shares).toLocaleString() : "\u2014"}</td></tr>`;
    });
    html += `</tbody></table></div>`;
    box.innerHTML = html;
  }

  // ---------- \u4e3b\u6d41\u7a0b ----------
  async function loadAll(refresh) {
    clearError();
    setLive("LOADING", "loading");
    try {
      const raw = await getJson(`${API}/matrix?limit=250&refresh=${refresh ? 1 : 0}`);
      buildStore(raw);
      renderNotice(state);
      const rangeMeta = $("cfRangeMeta");
      if (rangeMeta) {
        rangeMeta.textContent = `${state.dates.length} \u4e2a\u4ea4\u6613\u65e5\u53ef\u7528 ${state.__nullHeavy ? "\u00b7 \u90e8\u5206\u4efd\u989d\u7f3a\u5931" : ""}`;
      }
      populateNetScope();
      const latest = state.dates[state.dates.length - 1] || "";
      $("cfMeta").textContent = [`\u622a\u81f3 ${latest}`, `\u8fd1 ${state.rangeDays} \u4ea4\u6613\u65e5`, `${state.allCodes.length} \u53ea ETF`].join(" \u00b7 ");
      renderAll();
      setLive("OK", "ok");
    } catch (e) {
      showError("\u77e9\u9635\u6570\u636e\u52a0\u8f7d\u5931\u8d25\uff1a" + e.message);
      setLive("ERR", "err");
    }
  }

  // ---------- \u4ea4\u4e92\u7ed1\u5b9a ----------
  function bind() {
    $("cfRefreshBtn").addEventListener("click", () => loadAll(true));

    document.querySelectorAll("#cfRangeTabs button").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#cfRangeTabs button").forEach((b) => b.classList.toggle("is-active", b === btn));
        state.rangeDays = Number(btn.dataset.days) || 60;
        if (state.raw) rerenderForRange();
        const latest = state.dates[state.dates.length - 1] || "";
        $("cfMeta").textContent = [`\u622a\u81f3 ${latest}`, `\u8fd1 ${state.rangeDays} \u4ea4\u6613\u65e5`, `${state.allCodes.length} \u53ea ETF`].join(" \u00b7 ");
      });
    });

    document.querySelectorAll("#cfUnitTabs button").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#cfUnitTabs button").forEach((b) => b.classList.toggle("is-active", b === btn));
        state.unit = btn.dataset.unit === "shares" ? "shares" : "amount";
        if (state.raw) renderAll();
      });
    });

    const head = $("cfHoldHead");
    const body = $("cfHoldBody");
    const toggleHold = () => {
      const open = body.classList.contains("hidden");
      body.classList.toggle("hidden", !open);
      head.setAttribute("aria-expanded", open ? "true" : "false");
    };
    head.addEventListener("click", toggleHold);
    head.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        toggleHold();
      }
    });
    $("cfHoldBtn").addEventListener("click", scanHoldings);

    let resizeTimer = null;
    window.addEventListener("resize", () => {
      Object.values(state.charts).forEach((c) => c && c.resize());
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (state.raw) renderRawGrid();
      }, 180);
    });
  }

  document.addEventListener("DOMContentLoaded", async () => {
    bind();
    try {
      await waitEcharts();
    } catch (e) {
      showError(e.message);
      setLive("ERR", "err");
      return;
    }
    loadAll(false);
  });
})();
