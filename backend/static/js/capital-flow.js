(function () {
  'use strict';

  var API = '/api/money/national-team';
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var PALETTE = ['#2ad4b8', '#f0b429', '#5b8def', '#ff5d6c', '#b07cff', '#64c8ff', '#e88a3c', '#3dd68c', '#ff8fa3', '#8fd3a8', '#9aa7ff', '#d8b45a'];

  var state = {
    matrix: null,
    byCode: new Map(),
    etf: '',
    windowDays: 60,
    pieMode: 'sector',
    requestSeq: 0,
    busy: false
  };

  function $(id) {
    return document.getElementById(id);
  }

  function num(value) {
    if (value === null || value === undefined || value === '') return null;
    var n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  function esc(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmt(value, digits) {
    var n = num(value);
    if (n === null) return '--';
    var d = digits === undefined ? 2 : digits;
    return n.toLocaleString('zh-CN', { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  function signed(value, digits) {
    var n = num(value);
    if (n === null) return '--';
    var d = digits === undefined ? 2 : digits;
    var text = Math.abs(n).toLocaleString('zh-CN', { minimumFractionDigits: d, maximumFractionDigits: d });
    if (n > 0) return '+' + text;
    if (n < 0) return '-' + text;
    return d > 0 ? (0).toFixed(d) : '0';
  }

  function cls(value) {
    var n = num(value) || 0;
    if (n > 0.004) return 'up';
    if (n < -0.004) return 'down';
    return 'flat';
  }

  function axisFmt(value) {
    var n = num(value) || 0;
    var a = Math.abs(n);
    if (a >= 1e4) return (n / 1e4).toFixed(a >= 1e5 ? 0 : 1) + '万';
    if (a >= 100) return n.toFixed(0);
    if (a >= 10) return n.toFixed(0);
    if (a >= 1) return n.toFixed(1);
    return n === 0 ? '0' : n.toFixed(1);
  }

  function niceMax(value) {
    var v = Math.max(Math.abs(value), 1e-9);
    var exp = Math.floor(Math.log10(v));
    var base = Math.pow(10, exp);
    var f = v / base;
    var m = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
    return m * base;
  }

  function svgEl(tag, attrs) {
    var node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        if (attrs[key] !== null && attrs[key] !== undefined) node.setAttribute(key, attrs[key]);
      });
    }
    return node;
  }

  function getJson(url) {
    return fetch(url, { cache: 'no-store' }).then(function (resp) {
      return resp.json().catch(function () {
        throw new Error('接口返回异常（HTTP ' + resp.status + '）');
      }).then(function (payload) {
        if (!resp.ok || !payload || payload.ok !== true) {
          throw new Error((payload && payload.error) || '接口返回异常（HTTP ' + resp.status + '）');
        }
        return payload.data;
      });
    });
  }

  function showError(message) {
    var el = $('cfError');
    el.hidden = false;
    el.textContent = message;
  }

  function clearError() {
    var el = $('cfError');
    el.hidden = true;
    el.textContent = '';
  }

  function setBusy(busy) {
    state.busy = busy;
    var dot = $('cfLiveDot');
    dot.classList.toggle('is-busy', busy);
    dot.classList.toggle('is-on', !busy && !!state.matrix);
    $('cfRefreshBtn').disabled = busy;
    $('cfRefreshBtn').classList.toggle('is-loading', busy);
  }

  function setLiveText(text) {
    $('cfLiveText').textContent = text;
  }

  /* ---------------- data model ---------------- */

  function matrixItems() {
    return (state.matrix && state.matrix.items) || [];
  }

  function windowDates() {
    var dates = (state.matrix && state.matrix.dates) || [];
    return dates.slice(-state.windowDays);
  }

  function buildModel() {
    var dates = windowDates();
    var set = new Set(dates);
    var items = matrixItems().map(function (item) {
      var series = (item.series || []).filter(function (p) { return set.has(p.date); });
      var netSum = 0;
      var inSum = 0;
      var outSum = 0;
      var volSum = 0;
      var volN = 0;
      var firstShares = null;
      var latestShares = null;
      var latestVol = null;
      series.forEach(function (p) {
        var net = num(p.net_buy_yi);
        if (net !== null) {
          netSum += net;
          if (net > 0) inSum += net;
          else outSum += net;
        }
        var vol = num(p.volume);
        if (vol !== null) {
          volSum += vol / 1e4;
          volN += 1;
          latestVol = vol / 1e6; // 手 → 亿份
        }
        var sh = num(p.shares_yi);
        if (sh !== null) {
          if (firstShares === null) firstShares = sh;
          latestShares = sh;
        }
      });
      return Object.assign({}, item, {
        winSeries: series,
        netSum: round2(netSum),
        inSum: round2(inSum),
        outSum: round2(outSum),
        avgVolWan: volN ? Math.round(volSum / volN) : null,
        latestVolYi: latestVol === null ? null : round2(latestVol),
        firstShares: firstShares,
        latestShares: latestShares,
        sharesDelta: firstShares !== null && latestShares !== null ? round2(latestShares - firstShares) : null
      });
    });

    var flowByDate = new Map();
    var hasDate = new Set();
    dates.forEach(function (d) { flowByDate.set(d, 0); });
    matrixItems().forEach(function (item) {
      (item.series || []).forEach(function (p) {
        if (!set.has(p.date)) return;
        var net = num(p.net_buy_yi);
        if (net === null) return;
        flowByDate.set(p.date, (flowByDate.get(p.date) || 0) + net);
        hasDate.add(p.date);
      });
    });
    var totalPoints = dates.map(function (d) {
      return { date: d, netYi: hasDate.has(d) ? round2(flowByDate.get(d)) : 0 };
    });

    var totalNet = 0;
    var totalIn = 0;
    var totalOut = 0;
    items.forEach(function (it) {
      totalNet += it.netSum;
      totalIn += it.inSum;
      totalOut += it.outSum;
    });

    return {
      dates: dates,
      items: items,
      totalPoints: totalPoints,
      totalNet: round2(totalNet),
      totalIn: round2(totalIn),
      totalOut: round2(totalOut),
      latestDate: dates.length ? dates[dates.length - 1] : null
    };
  }

  function round2(v) {
    return Math.round((num(v) || 0) * 100) / 100;
  }

  function sectorModel(model) {
    var map = new Map();
    model.items.forEach(function (it) {
      var sector = it.sector || '其他';
      var bucket = map.get(sector);
      if (!bucket) {
        bucket = { sector: sector, count: 0, netSum: 0, inSum: 0, outSum: 0, etfs: [] };
        map.set(sector, bucket);
      }
      bucket.count += 1;
      bucket.netSum += it.netSum;
      bucket.inSum += it.inSum;
      bucket.outSum += it.outSum;
      bucket.etfs.push(it);
    });
    return Array.from(map.values()).map(function (s) {
      return {
        sector: s.sector,
        count: s.count,
        netSum: round2(s.netSum),
        inSum: round2(s.inSum),
        outSum: round2(s.outSum),
        etfs: s.etfs.slice().sort(function (a, b) { return b.netSum - a.netSum; })
      };
    }).sort(function (a, b) { return b.netSum - a.netSum; });
  }

  /* ---------------- mini bar chart（原始数据） ---------------- */

  function drawMini(container, points, opt) {
    var width = Math.max(container.clientWidth || 0, 80);
    var height = Math.max(container.clientHeight || 0, 50);
    container.innerHTML = '';
    if (!points.length) {
      container.innerHTML = '<p class="cf-mini-empty">暂无</p>';
      return;
    }
    var values = points.map(function (p) { return p.value; });
    var max = Math.max.apply(null, values.concat([1e-9]));
    var padT = 4;
    var padB = 3;
    var plotH = Math.max(12, height - padT - padB);
    var step = width / points.length;
    var gap = step > 4 ? Math.min(2, step * 0.26) : 0.2;
    var barW = Math.max(0.6, step - gap);
    var svg = svgEl('svg', { width: width, height: height, viewBox: '0 0 ' + width + ' ' + height });

    svg.appendChild(svgEl('line', {
      x1: 0, y1: height - padB + 0.5, x2: width, y2: height - padB + 0.5,
      stroke: 'rgba(140,170,210,0.16)', 'stroke-width': 1
    }));

    points.forEach(function (p, i) {
      var h = Math.max(0.8, (p.value / max) * plotH);
      var rect = svgEl('rect', {
        x: i * step + gap / 2,
        y: height - padB - h,
        width: barW,
        height: h,
        fill: opt.color,
        opacity: opt.opacity || 0.85,
        rx: Math.min(1, barW / 2)
      });
      var title = svgEl('title');
      title.textContent = p.date + ' ' + opt.tooltip(p);
      rect.appendChild(title);
      svg.appendChild(rect);
    });
    container.appendChild(svg);
  }

  /* ---------------- bar chart（每日净申购 / 大图） ---------------- */

  function drawBarChart(container, points, opt) {
    var width = Math.max(container.clientWidth || 0, 240);
    var height = container.clientHeight || 240;
    container.innerHTML = '';

    if (!points.length) {
      container.innerHTML = '<p class="cf-empty">暂无数据</p>';
      return;
    }

    var pad = { l: 54, r: 10, t: 14, b: 24 };
    var plotW = Math.max(20, width - pad.l - pad.r);
    var plotH = Math.max(20, height - pad.t - pad.b);
    var values = points.map(opt.value);
    var maxAbs = Math.max.apply(null, values.map(function (v) { return Math.abs(v); }).concat([1e-9]));
    var bound = niceMax(maxAbs);
    var yMin = opt.symmetric ? -bound : 0;
    var yMax = bound;
    var yFor = function (v) {
      return pad.t + ((yMax - v) / (yMax - yMin)) * plotH;
    };

    var count = points.length;
    var step = plotW / count;
    var gap = count > 300 ? 0.3 : Math.max(0.8, Math.min(3, step * 0.22));
    var barW = Math.max(0.8, step - gap);
    var svg = svgEl('svg', { width: width, height: height, viewBox: '0 0 ' + width + ' ' + height });

    var ticks = 4;
    for (var t = 0; t <= ticks; t += 1) {
      var tickValue = yMin + ((yMax - yMin) * t) / ticks;
      var tickY = yFor(tickValue);
      svg.appendChild(svgEl('line', {
        x1: pad.l, y1: tickY, x2: width - pad.r, y2: tickY,
        stroke: t === 0 && yMin < 0 ? 'rgba(140,170,210,0.22)' : 'rgba(140,170,210,0.1)',
        'stroke-width': 1
      }));
      var label = svgEl('text', {
        x: pad.l - 8, y: tickY + 3.5, 'text-anchor': 'end',
        fill: '#5d7189', 'font-size': 10,
        'font-family': 'Space Grotesk, Noto Sans SC, sans-serif'
      });
      label.textContent = axisFmt(tickValue);
      svg.appendChild(label);
    }

    if (yMin < 0) {
      svg.appendChild(svgEl('line', {
        x1: pad.l, y1: yFor(0), x2: width - pad.r, y2: yFor(0),
        stroke: 'rgba(234,242,251,0.24)', 'stroke-width': 1
      }));
    }

    points.forEach(function (point, index) {
      var value = values[index];
      var zeroY = yFor(0);
      var valueY = yFor(value);
      var top = Math.min(zeroY, valueY);
      var barH = Math.max(0.8, Math.abs(zeroY - valueY));
      var bar = svgEl('rect', {
        x: pad.l + index * step + gap / 2,
        y: top, width: barW, height: barH,
        rx: Math.min(1.5, barW / 2),
        fill: typeof opt.color === 'function' ? opt.color(value) : opt.color,
        opacity: 0.86
      });
      svg.appendChild(bar);
    });

    var labelCount = Math.min(5, count);
    var used = {};
    for (var j = 0; j < labelCount; j += 1) {
      var idx = labelCount === 1 ? 0 : Math.round((j * (count - 1)) / (labelCount - 1));
      if (used[idx]) continue;
      used[idx] = true;
      var xPos = pad.l + idx * step + step / 2;
      var dateText = svgEl('text', {
        x: Math.max(pad.l + 8, Math.min(width - pad.r - 8, xPos)),
        y: height - 6, 'text-anchor': 'middle',
        fill: '#5d7189', 'font-size': 10,
        'font-family': 'Space Grotesk, Noto Sans SC, sans-serif'
      });
      dateText.textContent = String(points[idx].date || '').slice(5);
      svg.appendChild(dateText);
    }

    container.appendChild(svg);

    var tip = document.createElement('div');
    tip.className = 'cf-tip';
    container.appendChild(tip);

    var cross = svgEl('line', {
      x1: 0, y1: pad.t, x2: 0, y2: pad.t + plotH,
      stroke: 'rgba(234,242,251,0.28)', 'stroke-width': 1,
      'stroke-dasharray': '3 3', opacity: 0
    });
    svg.appendChild(cross);

    var hit = svgEl('rect', { x: pad.l, y: pad.t, width: plotW, height: plotH, fill: 'transparent' });
    svg.appendChild(hit);

    hit.addEventListener('mousemove', function (event) {
      var rect = svg.getBoundingClientRect();
      var x = event.clientX - rect.left;
      var index = Math.floor((x - pad.l) / step);
      index = Math.max(0, Math.min(count - 1, index));
      var point = points[index];
      var centerX = pad.l + index * step + step / 2;
      cross.setAttribute('x1', centerX);
      cross.setAttribute('x2', centerX);
      cross.setAttribute('opacity', '1');
      tip.innerHTML = opt.tooltip(point, index, points);
      tip.classList.add('is-on');
      tip.style.left = Math.max(74, Math.min(width - 74, centerX)) + 'px';
      tip.style.top = Math.max(42, yFor(values[index])) + 'px';
    });
    hit.addEventListener('mouseleave', function () {
      cross.setAttribute('opacity', '0');
      tip.classList.remove('is-on');
    });
  }

  function statHtml(label, value, unit, valueClass) {
    return '<div class="cf-stat"><span>' + esc(label) + '</span><b class="' + (valueClass || '') + '">' +
      esc(value) + (unit ? '<em>' + esc(unit) + '</em>' : '') + '</b></div>';
  }

  function renderStats(el, points, extraShare) {
    var totalNet = points.reduce(function (s, p) { return s + p.netYi; }, 0);
    var inflow = points.reduce(function (s, p) { return s + (p.netYi > 0 ? p.netYi : 0); }, 0);
    var outflow = points.reduce(function (s, p) { return s + (p.netYi < 0 ? p.netYi : 0); }, 0);
    var inflowDays = points.filter(function (p) { return p.netYi > 0; }).length;
    var outflowDays = points.filter(function (p) { return p.netYi < 0; }).length;
    var html =
      statHtml('累计净申购', signed(totalNet, 2), '亿', cls(totalNet)) +
      statHtml('累计申购', '+' + fmt(inflow, 2), '亿', 'up') +
      statHtml('累计赎回', signed(outflow, 2), '亿', 'down') +
      statHtml('流入 / 流出', inflowDays + ' / ' + outflowDays, '天');
    if (extraShare !== undefined && extraShare !== null) {
      html += statHtml('最新总份额', fmt(extraShare, 2), '亿份');
    }
    el.innerHTML = html;
  }

  /* ---------------- section 01：逐只 ETF 原始数据 ---------------- */

  function renderRawGrid(model) {
    var grid = $('cfRawGrid');
    if (!model.items.length) {
      grid.innerHTML = '<p class="cf-empty">暂无 ETF 原始数据</p>';
      return;
    }

    grid.innerHTML = model.items.map(function (it) {
      var selected = it.code === state.etf ? ' is-selected' : '';
      return '<article class="cf-raw-card' + selected + '" data-code="' + esc(it.code) + '">' +
        '<header class="cf-raw-head">' +
          '<div class="cf-raw-title"><b>' + esc(it.code) + '</b><span>' + esc(it.name || '') + '</span>' +
            (it.issuer ? '<em>' + esc(it.issuer) + '</em>' : '') + '</div>' +
          '<span class="cf-raw-sector">' + esc(it.sector || '其他') + '</span>' +
        '</header>' +
        '<div class="cf-raw-net">' +
          '<span>累计净申购</span><b class="' + cls(it.netSum) + '">' + signed(it.netSum, 2) + '<small>亿</small></b>' +
          '<span class="cf-raw-delta ' + cls(it.sharesDelta) + '">份额 ' + signed(it.sharesDelta, 2) + ' 亿份</span>' +
        '</div>' +
        '<div class="cf-raw-chart">' +
          '<div class="cf-raw-chart-head"><span>每日成交量<em>亿份</em></span><b>' + fmt(it.latestVolYi, 2) + '</b></div>' +
          '<div class="cf-mini-chart" data-code="' + esc(it.code) + '" data-field="volume"></div>' +
        '</div>' +
        '<div class="cf-raw-chart">' +
          '<div class="cf-raw-chart-head"><span>每日总份额<em>亿份</em></span><b>' + fmt(it.latestShares, 2) + '</b></div>' +
          '<div class="cf-mini-chart" data-code="' + esc(it.code) + '" data-field="shares"></div>' +
        '</div>' +
        '</article>';
    }).join('');

    var byCode = new Map(model.items.map(function (it) { return [it.code, it]; }));
    grid.querySelectorAll('.cf-mini-chart').forEach(function (el) {
      var item = byCode.get(el.getAttribute('data-code'));
      if (!item) return;
      var field = el.getAttribute('data-field');
      var points = item.winSeries
        .filter(function (p) { return num(field === 'volume' ? p.volume : p.shares_yi) !== null; })
        .map(function (p) {
          return {
            date: p.date,
            value: field === 'volume' ? num(p.volume) / 1e6 : num(p.shares_yi)
          };
        });
      drawMini(el, points, {
        color: field === 'volume' ? 'var(--cf-amber)' : 'var(--cf-teal)',
        tooltip: function (p) {
          return (field === 'volume' ? '成交量 ' : '总份额 ') + fmt(p.value, 2) + ' 亿份';
        }
      });
    });

    grid.querySelectorAll('.cf-raw-card').forEach(function (card) {
      card.addEventListener('click', function () {
        selectFund(card.getAttribute('data-code'), false);
      });
    });
  }

  /* ---------------- section 02：每日净申购 ---------------- */

  function fillFundSelect(items) {
    var select = $('cfFundSelect');
    select.innerHTML = '';
    var groups = new Map();
    items.forEach(function (it) {
      var sector = it.sector || '其他';
      if (!groups.has(sector)) groups.set(sector, []);
      groups.get(sector).push(it);
    });
    groups.forEach(function (list, sector) {
      var group = document.createElement('optgroup');
      group.label = sector;
      list.forEach(function (it) {
        var option = document.createElement('option');
        option.value = it.code;
        option.textContent = it.code + ' · ' + (it.name || '') + (it.issuer ? '（' + it.issuer + '）' : '');
        group.appendChild(option);
      });
      select.appendChild(group);
    });
  }

  function fundLabel(code) {
    var it = state.byCode.get(code);
    if (!it) return code || '--';
    return (it.name || code) + '（' + code + '）';
  }

  function renderNetGrid(model) {
    var totalEl = $('cfNetTotalChart');
    var totalStats = $('cfTotalNetStats');
    drawBarChart(totalEl, model.totalPoints, {
      value: function (p) { return p.netYi; },
      symmetric: true,
      color: function (v) { return v >= 0 ? '#ff5d6c' : '#3dd68c'; },
      tooltip: function (p) {
        return '<strong>' + esc(p.date) + '</strong>' +
          '<span class="' + cls(p.netYi) + '">全体合计净申购 ' + signed(p.netYi, 2) + ' 亿元</span>';
      }
    });
    renderStats(totalStats, model.totalPoints);

    var item = state.byCode.get(state.etf);
    $('cfNetFundTag').textContent = fundLabel(state.etf);
    var chart = $('cfNetChart');
    var stats = $('cfNetStats');
    if (!item) {
      chart.innerHTML = '<p class="cf-empty">暂无数据</p>';
      stats.innerHTML = '';
      return;
    }
    var points = item.winSeries
      .filter(function (p) { return num(p.net_buy_yi) !== null; })
      .map(function (p) {
        return { date: p.date, netYi: num(p.net_buy_yi), sharesYi: num(p.shares_yi) };
      });
    drawBarChart(chart, points, {
      value: function (p) { return p.netYi; },
      symmetric: true,
      color: function (v) { return v >= 0 ? '#ff5d6c' : '#3dd68c'; },
      tooltip: function (p) {
        return '<strong>' + esc(p.date) + '</strong>' +
          '<span class="' + cls(p.netYi) + '">净申购 ' + signed(p.netYi, 2) + ' 亿元</span>' +
          (p.sharesYi === null ? '' : '<br>总份额 ' + fmt(p.sharesYi, 2) + ' 亿份');
      }
    });
    renderStats(stats, points, item.latestShares);
  }

  /* ---------------- section 03：板块累计净申购 ---------------- */

  function renderSectors(model) {
    var sectors = sectorModel(model);
    var metaEl = $('cfSectorMeta');
    var barsEl = $('cfSectorBars');
    var cardsEl = $('cfSectorCards');
    $('cfSectorWindow').textContent = '近 ' + state.windowDays + ' 交易日';

    if (!sectors.length) {
      metaEl.innerHTML = '';
      barsEl.innerHTML = '';
      cardsEl.innerHTML = '<p class="cf-empty">暂无板块数据</p>';
      return;
    }

    var positive = sectors.filter(function (s) { return s.netSum > 0; }).length;
    var negative = sectors.filter(function (s) { return s.netSum < 0; }).length;
    metaEl.innerHTML =
      '截至 <b>' + esc(model.latestDate || '--') + '</b>' +
      ' · 共 <b>' + sectors.length + '</b> 个板块' +
      ' · 累计净流入 <b>' + positive + '</b> 个 / 净流出 <b>' + negative + '</b> 个' +
      ' · 合计 <b class="' + cls(model.totalNet) + '">' + signed(model.totalNet, 2) + ' 亿</b>';

    var sectorMax = sectors.reduce(function (m, s) { return Math.max(m, Math.abs(s.netSum)); }, 1e-9);
    barsEl.innerHTML = sectors.map(function (s) {
      var pct = Math.max(1.4, (Math.abs(s.netSum) / sectorMax) * 50);
      var style = s.netSum >= 0
        ? 'left:50%;width:' + pct.toFixed(2) + '%'
        : 'right:50%;width:' + pct.toFixed(2) + '%';
      return '<div class="cf-hbar-row">' +
        '<span class="cf-hbar-label">' + esc(s.sector) + '<em>' + s.count + ' 只</em></span>' +
        '<div class="cf-hbar-track"><i class="cf-hbar-axis"></i><span class="cf-hbar-fill ' + cls(s.netSum) + '" style="' + style + '"></span></div>' +
        '<b class="' + cls(s.netSum) + '">' + signed(s.netSum, 2) + '<small>亿</small></b>' +
        '</div>';
    }).join('');

    cardsEl.innerHTML = sectors.map(function (s) {
      var rows = s.etfs.map(function (it) {
        var value = it.netSum;
        var selected = it.code === state.etf ? ' is-selected' : '';
        return '<div class="cf-etf-row' + selected + '" data-code="' + esc(it.code) + '" title="' +
          esc((it.name || '') + ' ' + it.code + ' · 累计净申购 ' + signed(value, 2) + ' 亿') + '">' +
          '<span class="cf-etf-name"><b>' + esc(it.code) + '</b><em>' + esc(it.name || it.issuer || '') + '</em></span>' +
          '<span class="cf-etf-track"><span class="' + cls(value) + '" style="width:' +
          Math.max(2, (Math.abs(value) / Math.max(1e-9, Math.abs(s.etfs[0] ? s.etfs[0].netSum : 1))) * 100).toFixed(1) + '%"></span></span>' +
          '<span class="cf-etf-val ' + cls(value) + '">' + signed(value, 2) + '</span>' +
          '</div>';
      }).join('');

      return '<div class="cf-sector-card">' +
        '<div class="cf-sector-head">' +
          '<span class="cf-sector-name">' + esc(s.sector) + '<em>' + s.count + ' 只</em></span>' +
          '<span class="cf-sector-total ' + cls(s.netSum) + '">' + signed(s.netSum, 2) + '<small>亿</small></span>' +
        '</div>' +
        '<div class="cf-sector-sub"><span>累计申购 +' + fmt(s.inSum, 2) + ' 亿</span><span>累计赎回 ' + signed(s.outSum, 2) + ' 亿</span></div>' +
        '<div class="cf-etf-rows">' + rows + '</div>' +
        '</div>';
    }).join('');

    cardsEl.querySelectorAll('.cf-etf-row').forEach(function (row) {
      row.addEventListener('click', function () {
        selectFund(row.getAttribute('data-code'), false);
      });
    });
  }

  /* ---------------- section 04：累计申购汇总 + 饼图 ---------------- */

  function renderSummary(model) {
    var valueEl = $('cfTotalValue');
    valueEl.innerHTML = '<span class="' + cls(model.totalIn) + '">+' + fmt(model.totalIn, 2) + '</span><small>亿元</small>';

    $('cfTotalWindow').textContent = '近 ' + state.windowDays + ' 交易日';
    $('cfTotalDate').textContent = '截至 ' + (model.latestDate || '--') +
      ' · ' + model.items.length + ' 只监控 ETF · ' + model.dates.length + ' 个交易日' +
      ' · 净申购合计 ' + signed(model.totalNet, 2) + ' 亿';

    $('cfTotalStats').innerHTML =
      '<div><span>累计申购（流入日）</span><b class="up">+' + fmt(model.totalIn, 2) + ' 亿</b></div>' +
      '<div><span>累计赎回（流出日）</span><b class="down">' + signed(model.totalOut, 2) + ' 亿</b></div>' +
      '<div><span>累计净申购</span><b class="' + cls(model.totalNet) + '">' + signed(model.totalNet, 2) + ' 亿</b></div>' +
      '<div><span>监控 ETF / 交易日</span><b>' + model.items.length + ' / ' + model.dates.length + '</b></div>';

    renderPie(model);
  }

  function pieSlices(model) {
    if (state.pieMode === 'etf') {
      return model.items.map(function (it) {
        return {
          key: it.code,
          name: (it.name || it.code) + ' · ' + it.code,
          shortName: it.name || it.code,
          value: it.inSum
        };
      });
    }
    return sectorModel(model).map(function (s) {
      return { key: s.sector, name: s.sector, shortName: s.sector, value: s.inSum };
    });
  }

  function renderPie(model) {
    var container = $('cfPie');
    var legend = $('cfPieLegend');
    var note = $('cfPieNote');
    $('cfPieSub').textContent = state.pieMode === 'sector' ? '按板块 · 累计申购' : '按 ETF · 累计申购';

    var all = pieSlices(model).filter(function (s) { return s.value > 0; })
      .sort(function (a, b) { return b.value - a.value; });
    var sum = all.reduce(function (s, item) { return s + item.value; }, 0);

    if (!all.length) {
      container.innerHTML = '<p class="cf-empty">窗口内没有累计申购为正的标的。</p>';
      legend.innerHTML = '';
      note.textContent = '近 ' + state.windowDays + ' 交易日合计净申购 ' + signed(model.totalNet, 2) + ' 亿元。';
      return;
    }

    var size = Math.max(190, Math.min(container.clientWidth || 260, container.clientHeight || 300));
    var radius = size / 2 - 4;
    var inner = radius * 0.62;
    var cx = size / 2;
    var cy = size / 2;
    var svg = svgEl('svg', { width: size, height: size, viewBox: '0 0 ' + size + ' ' + size });
    var angle = -Math.PI / 2;

    all.forEach(function (slice, index) {
      var portion = slice.value / sum;
      var sweep = portion * Math.PI * 2;
      var padAngle = all.length > 1 ? Math.min(0.016, sweep * 0.14) : 0;
      var start = angle + padAngle;
      var end = angle + sweep - padAngle;
      if (end <= start) {
        start = angle + sweep * 0.02;
        end = angle + sweep * 0.98;
      }
      var path = svgEl('path', {
        d: arcPath(cx, cy, radius, inner, start, end),
        fill: PALETTE[index % PALETTE.length],
        'fill-opacity': 0.92
      });
      var title = svgEl('title');
      title.textContent = slice.name + '：' + fmt(slice.value, 2) + ' 亿（' + fmt(portion * 100, 1) + '%）';
      path.appendChild(title);
      path.addEventListener('mouseenter', function () {
        setPieCenter(container, slice.shortName, '+' + fmt(slice.value, 2) + ' 亿 · ' + fmt(portion * 100, 1) + '%');
      });
      path.addEventListener('mouseleave', function () {
        setPieCenter(container, '累计申购合计', '+' + fmt(sum, 2) + ' 亿');
      });
      svg.appendChild(path);
      angle += sweep;
    });

    container.innerHTML = '';
    container.appendChild(svg);
    var center = document.createElement('div');
    center.className = 'cf-pie-center';
    container.appendChild(center);
    setPieCenter(container, '累计申购合计', '+' + fmt(sum, 2) + ' 亿');

    legend.innerHTML = all.map(function (slice, index) {
      var pct = (slice.value / sum) * 100;
      return '<div class="cf-legend-row">' +
        '<i style="background:' + PALETTE[index % PALETTE.length] + '"></i>' +
        '<span class="name" title="' + esc(slice.name) + '">' + esc(slice.name) + '</span>' +
        '<span class="val">+' + fmt(slice.value, 2) + '<em>' + fmt(pct, 1) + '%</em></span>' +
        '</div>';
    }).join('');

    note.innerHTML = '近 ' + state.windowDays + ' 交易日：饼图按<strong>累计申购（仅计净流入日）</strong>拆分，' +
      '合计 <strong>+' + fmt(sum, 2) + ' 亿</strong>；同期累计净申购为 ' +
      '<strong class="' + cls(model.totalNet) + '">' + signed(model.totalNet, 2) + ' 亿</strong>（已扣除赎回日）。';
  }

  function setPieCenter(container, label, valueText) {
    var center = container.querySelector('.cf-pie-center');
    if (!center) return;
    center.innerHTML = '<strong>' + esc(valueText) + '</strong><span>' + esc(label) + '</span>';
  }

  function arcPath(cx, cy, radius, inner, start, end) {
    if (end - start >= Math.PI * 2 - 1e-4) {
      return 'M' + cx + ' ' + (cy - radius) +
        ' A' + radius + ' ' + radius + ' 0 1 1 ' + cx + ' ' + (cy + radius) +
        ' A' + radius + ' ' + radius + ' 0 1 1 ' + cx + ' ' + (cy - radius) +
        ' L' + cx + ' ' + (cy - inner) +
        ' A' + inner + ' ' + inner + ' 0 1 0 ' + cx + ' ' + (cy + inner) +
        ' A' + inner + ' ' + inner + ' 0 1 0 ' + cx + ' ' + (cy - inner) + ' Z';
    }
    function point(angle, r) {
      return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r];
    }
    var large = end - start > Math.PI ? 1 : 0;
    var p0 = point(start, radius);
    var p1 = point(end, radius);
    var p2 = point(end, inner);
    var p3 = point(start, inner);
    return 'M' + p0[0].toFixed(2) + ' ' + p0[1].toFixed(2) +
      ' A' + radius.toFixed(2) + ' ' + radius.toFixed(2) + ' 0 ' + large + ' 1 ' + p1[0].toFixed(2) + ' ' + p1[1].toFixed(2) +
      ' L' + p2[0].toFixed(2) + ' ' + p2[1].toFixed(2) +
      ' A' + inner.toFixed(2) + ' ' + inner.toFixed(2) + ' 0 ' + large + ' 0 ' + p3[0].toFixed(2) + ' ' + p3[1].toFixed(2) +
      ' Z';
  }

  /* ---------------- render / select ---------------- */

  function updateRangeButtons() {
    $('cfRangeTabs').querySelectorAll('button').forEach(function (btn) {
      btn.classList.toggle('is-active', Number(btn.getAttribute('data-days')) === state.windowDays);
    });
  }

  function renderAll() {
    if (!state.matrix) return;
    var model = buildModel();
    renderRawGrid(model);
    renderNetGrid(model);
    renderSectors(model);
    renderSummary(model);

    var first = model.dates[0] || '--';
    $('cfWindowHint').textContent = '当前窗口：近 ' + state.windowDays + ' 交易日（' + first + ' → ' + (model.latestDate || '--') + '）。';
    $('cfNetNote').textContent = '净流入为红色、净流出为绿色；左侧为全部监控 ETF 合计，右侧为所选 ETF，窗口与 01 一致（近 ' + state.windowDays + ' 交易日）。';
  }

  function selectFund(code) {
    if (!code || !state.byCode.has(code)) return;
    state.etf = code;
    $('cfFundSelect').value = code;
    document.querySelectorAll('.cf-raw-card').forEach(function (card) {
      card.classList.toggle('is-selected', card.getAttribute('data-code') === code);
    });
    document.querySelectorAll('.cf-etf-row').forEach(function (row) {
      row.classList.toggle('is-selected', row.getAttribute('data-code') === code);
    });
    if (state.matrix) {
      renderNetGrid(buildModel());
    }
  }

  function setMeta() {
    if (!state.matrix) return;
    var items = matrixItems();
    var latest = null;
    items.forEach(function (it) {
      var d = it.latest && it.latest.date;
      if (d && (!latest || d > latest)) latest = d;
    });
    var bits = [];
    bits.push('截至 ' + (latest || '--'));
    bits.push('近 ' + state.windowDays + ' 交易日');
    bits.push(items.length + ' 只监控 ETF');
    bits.push('沪深交易所每日份额 + 腾讯日 K');
    $('cfMeta').textContent = bits.join(' · ');
  }

  function applyMatrix(data) {
    state.matrix = data;
    state.byCode = new Map((data.items || []).map(function (it) { return [it.code, it]; }));
    var codes = (data.items || []).map(function (it) { return it.code; });
    if (codes.indexOf('510300') >= 0) state.etf = '510300';
    else if (codes.indexOf(state.etf) < 0) state.etf = codes[0] || '';
    fillFundSelect(data.items || []);
    if (state.etf) $('cfFundSelect').value = state.etf;
    setMeta();
    renderAll();
  }

  async function loadMatrix(refresh) {
    var seq = ++state.requestSeq;
    clearError();
    setBusy(true);
    setLiveText(refresh ? '重新抓取中…' : '加载中…');
    try {
      var data = await getJson(API + '/matrix?limit=250' + (refresh ? '&refresh=1' : ''));
      if (seq !== state.requestSeq) return;
      applyMatrix(data);
      setLiveText('更新于 ' + ((state.matrix && state.matrix.dates && state.matrix.dates.slice(-1)[0]) || '--'));
    } catch (err) {
      showError('数据加载失败：' + err.message);
      setLiveText('加载失败');
    } finally {
      if (seq === state.requestSeq) setBusy(false);
    }
  }

  function changeWindow(days) {
    if (!days || days === state.windowDays) return;
    state.windowDays = days;
    updateRangeButtons();
    if (!state.matrix) return;
    setMeta();
    renderAll();
  }

  /* ---------------- holdings ---------------- */

  function bindHoldings() {
    var head = $('cfHoldHead');
    var body = $('cfHoldBody');
    head.addEventListener('click', function () {
      var open = body.hidden;
      body.hidden = !open;
      head.setAttribute('aria-expanded', String(open));
      head.querySelector('.cf-hold-toggle').textContent = open ? '收起' : '展开';
    });
    $('cfHoldBtn').addEventListener('click', scanHoldings);
  }

  async function scanHoldings() {
    var codes = ($('cfHoldCodes').value || '')
      .split(/[,，\s]+/)
      .map(function (code) { return code.trim(); })
      .filter(Boolean);
    var scope = $('cfHoldScope').value;
    var btn = $('cfHoldBtn');
    var result = $('cfHoldResult');

    if (!codes.length) {
      result.innerHTML = '<p class="cf-empty">请输入至少一个股票代码。</p>';
      return;
    }
    btn.disabled = true;
    btn.textContent = '扫描中…';
    result.innerHTML = '<p class="cf-empty">正在扫描 ' + codes.length + ' 只股票的十大股东，可能需要几十秒…</p>';

    try {
      var data = await getJson(API + '/holdings?codes=' + encodeURIComponent(codes.join(',')) + '&scope=' + scope);
      renderHoldings(data, result);
    } catch (err) {
      result.innerHTML = '<p class="cf-empty">扫描失败：' + esc(err.message) + '</p>';
    } finally {
      btn.disabled = false;
      btn.textContent = '扫描';
    }
  }

  function renderHoldings(data, container) {
    var summary = (data && data.summary) || [];
    if (!summary.length) {
      var failed = (data && data.failed) || [];
      container.innerHTML = '<p class="cf-empty">未匹配到国家队持仓' +
        (failed.length ? '（' + failed.length + ' 只股票拉取失败）' : '') +
        '。季报只披露前十大股东，可能不在名单内。</p>';
      return;
    }

    var rows = summary.map(function (row) {
      var change = num(row.net_change_shares);
      return '<tr>' +
        '<td>' + esc(row.report_date || '--') + '</td>' +
        '<td>' + esc(row.entity_label || row.entity || '--') + '</td>' +
        '<td>' + (row.hold_count || 0) + '</td>' +
        '<td>' + fmt(row.total_market_value_yi, 2) + '</td>' +
        '<td class="' + cls(change) + '">' + (change === null ? '--' : signed(change, 0)) + '</td>' +
        '</tr>';
    }).join('');

    container.innerHTML = '<div class="cf-table-wrap"><table class="cf-table">' +
      '<thead><tr><th>报告期</th><th>国家队实体</th><th>持股只数</th><th>合计市值（亿）</th><th>净变动（股）</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>' +
      '<p class="cf-footnote">匹配记录 ' + (data.matched || 0) + ' 条；季度快照，仅覆盖前十大股东中可见的持仓。</p>';
  }

  /* ---------------- bind / init ---------------- */

  function bindEvents() {
    $('cfFundSelect').addEventListener('change', function (event) {
      selectFund(event.target.value);
    });
    $('cfRangeTabs').addEventListener('click', function (event) {
      var btn = event.target.closest('button[data-days]');
      if (btn) changeWindow(Number(btn.getAttribute('data-days')));
    });
    $('cfPieMode').addEventListener('click', function (event) {
      var btn = event.target.closest('button[data-mode]');
      if (!btn) return;
      state.pieMode = btn.getAttribute('data-mode');
      $('cfPieMode').querySelectorAll('button').forEach(function (item) {
        item.classList.toggle('is-active', item === btn);
      });
      if (state.matrix) renderPie(buildModel());
    });
    $('cfRefreshBtn').addEventListener('click', function () { loadMatrix(true); });
    bindHoldings();

    var resizeTimer = null;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        if (state.matrix) renderAll();
      }, 160);
    });
  }

  function init() {
    bindEvents();
    updateRangeButtons();
    setBusy(true);
    setLiveText('加载中…');
    $('cfRawGrid').innerHTML = '<p class="cf-empty">正在读取每只 ETF 的每日成交量与份额…</p>';
    $('cfNetTotalChart').innerHTML = '<p class="cf-empty">正在读取日线数据…</p>';
    $('cfNetChart').innerHTML = '<p class="cf-empty">正在读取日线数据…</p>';
    loadMatrix(false);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
