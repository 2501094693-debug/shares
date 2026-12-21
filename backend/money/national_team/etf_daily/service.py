"""国家队监控：快照编排、差分、汇总。

职责：
1. 抓取今日头部宽基 ETF 份额快照并落盘；
2. 与上一交易日快照差分，估算各 ETF 的**净申购金额**；
3. 汇总核心护盘通道合计净申购，并交给 ``signals`` 评估护盘特征。
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta
import threading
import time
from typing import Any

from core.http import browser_get, get_json

from money.national_team.etf_daily import exchange, fetcher, signals, store, universe


def _today() -> str:
    return time.strftime("%Y-%m-%d")


def _index_pct() -> float | None:
    """沪深300 当日涨跌幅（%），用于"逆势护盘"判定；失败返回 None。"""
    try:
        payload = get_json(
            fetcher.API,
            params={"secid": universe.CSI300_INDEX["secid"], "fields": "f43,f59,f60"},
            timeout=12,
            retries=1,
        )
    except Exception:  # noqa: BLE001
        return None
    data = (payload or {}).get("data")
    if not isinstance(data, dict):
        return None

    def _f(v: Any) -> float | None:
        try:
            return None if v in (None, "", "-") else float(v)
        except (TypeError, ValueError):
            return None

    cur, prev = _f(data.get("f43")), _f(data.get("f60"))
    if cur is None or not prev:
        return None
    return round((cur - prev) / prev * 100, 2)


def collect(refresh: bool = True) -> dict[str, Any]:
    """抓取今日快照并落盘（``refresh=False`` 时优先复用当日已存快照）。"""
    date = _today()
    if not refresh:
        cached = store.load_snapshot(date)
        if cached:
            return cached

    metas = universe.all_metas()
    snaps = fetcher.fetch_all(metas)
    if not snaps:
        raise RuntimeError("全部 ETF 采集失败，请检查网络或东财 push2 可用性")

    meta_by_code = {m["code"]: m for m in metas}
    rows: list[dict[str, Any]] = []
    for snap in snaps:
        meta = meta_by_code.get(snap.code, {})
        rows.append(
            {
                "code": snap.code,
                "name": meta.get("name") or snap.name,
                "issuer": meta.get("issuer", ""),
                "sector": meta.get("sector", ""),
                "priority": meta.get("priority", 9),
                "price": snap.price,
                "prev_price": snap.prev_price,
                "shares": snap.shares,
                "market_value": snap.market_value,
                "amount": snap.amount,
                "volume": snap.volume,
                "nav_unit": snap.nav_unit,
            }
        )

    payload = {
        "date": date,
        "fetched_at": snaps[0].fetched_at,
        "count": len(rows),
        "rows": rows,
    }
    store.save_snapshot(date, payload)
    return payload


def report(refresh: bool = True, date: str | None = None) -> dict[str, Any]:
    """当前快照 + 对上日差分的净申购估算 + 护盘信号。

    份额差分优先使用沪深交易所最新交易日披露的总份额（比 push2 f84 更新、按交易日对齐），
    交易所不可用时退回本地每日快照差分。
    """
    today = _today()
    target = (date or "").strip() or today
    if target == today:
        current = collect(refresh=refresh)
    else:
        current = store.load_snapshot(target) or {}
    if not current:
        raise RuntimeError(f"无 {target} 快照，请先 collect")

    exchange_days: list[str] = []
    exchange_map: dict[str, dict[str, float]] = {}
    if target == today:
        try:
            exchange_days, exchange_map = exchange.ensure_recent(2)
        except Exception:  # noqa: BLE001
            exchange_days, exchange_map = [], {}

    use_exchange = len(exchange_days) >= 2 and bool(exchange_map)
    if use_exchange:
        cur_date, prev_trade = exchange_days[-1], exchange_days[-2]
        prev_date = prev_trade
        prev = None
    else:
        cur_date = target
        prev_date = store.prev_date(target)
        prev = store.load_snapshot(prev_date) if prev_date else None
    prev_rows = {r["code"]: r for r in (prev or {}).get("rows", [])}

    items: list[dict[str, Any]] = []
    for row in current.get("rows", []):
        code = row["code"]
        nav = row.get("nav_unit") or row.get("price")
        if use_exchange:
            series = exchange_map.get(code) or {}
            shares = series.get(cur_date)
            prev_shares = series.get(prev_trade)
        else:
            p = prev_rows.get(code)
            shares = row.get("shares")
            prev_shares = p.get("shares") if p else None

        shares_chg = None
        pct_chg = None
        est_net_buy = None
        if shares is not None and prev_shares is not None:
            shares_chg = shares - prev_shares
            if prev_shares:
                pct_chg = round(shares_chg / prev_shares * 100, 3)
            if nav is not None:
                est_net_buy = round(shares_chg * nav, 2)

        market_value = row.get("market_value")
        if shares is not None and nav is not None:
            market_value = round(shares * nav, 2)

        items.append(
            {
                **row,
                "shares": shares if shares is not None else row.get("shares"),
                "market_value": market_value,
                "prev_date": prev_date,
                "prev_shares": prev_shares,
                "shares_chg": shares_chg,
                "shares_pct_chg": pct_chg,
                "est_net_buy": est_net_buy,  # 元；正=净申购，负=净赎回
                "est_net_buy_yi": round(est_net_buy / 1e8, 2) if est_net_buy is not None else None,
            }
        )

    index_pct = _index_pct()
    summary = _summarize(items)
    sigs = signals.evaluate(items, index_pct=index_pct)

    return {
        "date": cur_date,
        "prev_date": prev_date,
        "fetched_at": current.get("fetched_at", ""),
        "index_pct": index_pct,
        "summary": summary,
        "items": items,
        "signals": sigs,
        "share_source": "exchange" if use_exchange else "snapshot",
        "note": "份额净申购为按交易所每日披露份额差分×净值估算（交易所不可用时退回本地快照），可能混入普通投资者申赎，仅供参考。",
    }


def _summarize(items: list[dict[str, Any]]) -> dict[str, Any]:
    def _sum(key: str, pred) -> float:
        return round(sum((it.get(key) or 0) for it in items if pred(it)), 2)

    core = [it for it in items if it.get("priority") == 0]
    core_net = _sum("est_net_buy", lambda it: it.get("priority") == 0)
    core_inflow = _sum("est_net_buy", lambda it: it.get("priority") == 0 and (it.get("est_net_buy") or 0) > 0)
    total_net = _sum("est_net_buy", lambda it: True)
    total_inflow = _sum("est_net_buy", lambda it: (it.get("est_net_buy") or 0) > 0)

    # 按板块（跟踪指数）聚合：同一指数的多只 ETF 合并
    sectors: dict[str, dict[str, Any]] = {}
    for it in items:
        sector = it.get("sector") or "其他"
        bucket = sectors.setdefault(
            sector, {"sector": sector, "count": 0, "net_buy": 0.0, "inflow": 0.0}
        )
        net = it.get("est_net_buy") or 0
        bucket["count"] += 1
        bucket["net_buy"] += net
        if net > 0:
            bucket["inflow"] += net
    by_sector = sorted(
        (
            {
                "sector": b["sector"],
                "count": b["count"],
                "net_buy_yi": round(b["net_buy"] / 1e8, 2),
                "inflow_yi": round(b["inflow"] / 1e8, 2),
            }
            for b in sectors.values()
        ),
        key=lambda x: -x["net_buy_yi"],
    )

    return {
        "etf_count": len(items),
        "core_count": len(core),
        "core_net_buy": core_net,
        "core_net_buy_yi": round(core_net / 1e8, 2),
        "core_inflow_yi": round(core_inflow / 1e8, 2),
        "total_net_buy": total_net,
        "total_net_buy_yi": round(total_net / 1e8, 2),
        "total_inflow_yi": round(total_inflow / 1e8, 2),
        "by_sector": by_sector,
    }


_KLINE_TTL = 30 * 60
_kline_cache: dict[str, tuple[float, list[dict[str, Any]]]] = {}
_kline_lock = threading.Lock()


def _kline_series(code: str, limit: int = 260) -> list[dict[str, Any]]:
    """腾讯日K（最近 ``limit`` 个交易日，底层缓存 1000 日）：``{date, close, volume, amount_yi}``。"""
    code = (code or "").strip()
    if not code:
        return []
    now = time.time()
    with _kline_lock:
        cached = _kline_cache.get(code)
    if cached and now - cached[0] < _KLINE_TTL:
        rows = cached[1]
    else:
        meta = universe.by_code(code) or {}
        secid = str(meta.get("secid") or "")
        if secid.startswith("1"):
            mkt = "sh"
        elif secid.startswith("0"):
            mkt = "sz"
        else:
            mkt = "sh" if exchange.market_of(code) == "sh" else "sz"
        symbol = f"{mkt}{code}"
        payload = get_json(
            _TENCENT_KLINE,
            params={"param": f"{symbol},day,,,1000"},
            timeout=15,
            retries=2,
        )
        node = ((payload or {}).get("data") or {}).get(symbol) or {}
        raw_rows = node.get("qfqday") or node.get("day") or []
        rows: list[dict[str, Any]] = []
        for row in raw_rows:
            if not isinstance(row, (list, tuple)) or len(row) < 6:
                continue
            close = _f(row[2])
            vol = _f(row[5])
            rows.append(
                {
                    "date": str(row[0])[:10],
                    "close": close,
                    "volume": vol,
                    "amount_yi": round(vol * 100 * close / 1e8, 2)
                    if (vol is not None and close is not None)
                    else None,
                }
            )
        with _kline_lock:
            _kline_cache[code] = (now, rows)
    if limit and limit < len(rows):
        return rows[-int(limit):]
    return list(rows)


def _flow_series(
    code: str,
    limit: int = 260,
    shares_by_date: dict[str, float] | None = None,
) -> list[dict[str, Any]]:
    """单只 ETF 的每日份额 + 估算净申购（亿元）。

    ``shares_by_date`` 为 ``{日期: 总份额(份)}``；为 ``None`` 时按需从磁盘缓存/交易所补抓。
    仅相邻交易日差分（缺数据日重置），避免跨季度等大跨度跳变。
    """
    kline = _kline_series(code, limit)
    if not kline:
        return []
    dates = [p["date"] for p in kline]
    if shares_by_date is None:
        shares_by_date = exchange.ensure_series(code, dates) or {}
    out: list[dict[str, Any]] = []
    prev_sh_yi: float | None = None
    for p in kline:
        d = p["date"]
        raw = shares_by_date.get(d)
        sh_yi = round(raw / 1e8, 4) if raw is not None else None
        close = p.get("close")
        net_yi = None
        if sh_yi is not None and prev_sh_yi is not None and close is not None:
            net_yi = round((sh_yi - prev_sh_yi) * close, 2)
        out.append(
            {
                "date": d,
                "close": close,
                "volume": p.get("volume"),
                "amount_yi": p.get("amount_yi"),
                "shares_yi": sh_yi,
                "net_buy_yi": net_yi,
            }
        )
        prev_sh_yi = sh_yi
    return out


def daily_matrix(limit: int = 250, refresh: bool = False) -> dict[str, Any]:
    """全部监控 ETF 的每日原始数据，一次返回（成交量 / 份额 / 估算净申购）。

    供前端「原始数据 → 每日净申购 → 板块累计 → 总量饼图」整套视图一次性取数，
    避免逐只请求 15 次；后端会预取腾讯日K并批量补齐交易所份额。
    """
    limit = int(max(30, min(400, int(limit or 250))))
    if refresh:
        try:
            exchange.clear_recent_cache()
        except Exception:  # noqa: BLE001
            pass
        with _kline_lock:
            _kline_cache.clear()

    metas = universe.all_metas()
    codes = [m["code"] for m in metas]
    calendar: list[str] = []
    share_maps: dict[str, dict[str, float]] = {}
    try:
        calendar = [p["date"] for p in _kline_series("510300", limit=limit)]
        if calendar:
            with ThreadPoolExecutor(max_workers=6) as pool:
                list(pool.map(lambda c: _kline_series(c, limit=limit), codes))
            share_maps = exchange.ensure_many(codes, calendar, budget=120)
    except Exception:  # noqa: BLE001
        calendar, share_maps = [], {}

    def _one(meta: dict[str, Any]) -> dict[str, Any]:
        code = meta["code"]
        try:
            series = _flow_series(code, limit=limit, shares_by_date=share_maps.get(code, {}))
        except Exception:  # noqa: BLE001
            series = []
        latest = next(
            (f for f in reversed(series) if f.get("shares_yi") is not None),
            series[-1] if series else {},
        )
        return {
            "code": code,
            "name": meta.get("name", ""),
            "issuer": meta.get("issuer", ""),
            "sector": meta.get("sector", ""),
            "priority": meta.get("priority", 9),
            "latest": latest,
            "series": series,
        }

    items: list[dict[str, Any]] = []
    with ThreadPoolExecutor(max_workers=6) as pool:
        for res in pool.map(_one, metas):
            items.append(res)

    return {
        "limit": limit,
        "dates": calendar,
        "count": len(items),
        "items": items,
        "note": "成交量为腾讯日K原始成交量（手）；份额为沪深交易所每日披露总份额；净申购=相邻交易日份额差×收盘价估算，可能混入普通投资者申赎，仅供参考。",
    }


def range_stats(
    start: str | None = None,
    end: str | None = None,
    codes: list[str] | None = None,
) -> dict[str, Any]:
    """区间统计：给定起止日期，计算每只 ETF 的份额变化、区间净申购与累计成交额。

    优先使用沪深交易所每日披露的总份额 + 腾讯日K收盘价（按交易日逐日差分）；
    交易所不可用时退回本地快照口径。``start``/``end`` 留空时默认取"最近一个月"。
    """
    meta_by_code = {m["code"]: m for m in universe.all_metas()}
    if codes is None:
        codes = list(meta_by_code.keys())
    codes = [c for c in codes if c]

    today = _today()
    end_s = (end or "").strip() or today
    if not start or not start.strip():
        try:
            end_d = datetime.strptime(end_s, "%Y-%m-%d").date()
        except ValueError:
            end_d = date.today()
        start_s = (end_d - timedelta(days=30)).isoformat()
    else:
        start_s = start.strip()
    if start_s > end_s:
        start_s, end_s = end_s, start_s

    try:
        span_days = (
            datetime.strptime(end_s, "%Y-%m-%d").date()
            - datetime.strptime(start_s, "%Y-%m-%d").date()
        ).days
    except ValueError:
        span_days = 30
    limit = int(max(60, min(1000, span_days * 1.6 + 30)))

    calendar: list[str] = []
    share_maps: dict[str, dict[str, float]] = {}
    try:
        calendar = [p["date"] for p in _kline_series("510300", limit=limit)]
        if calendar:
            share_maps = exchange.ensure_many(codes, calendar, budget=90)
    except Exception:  # noqa: BLE001
        calendar, share_maps = [], {}

    def _one(code: str) -> dict[str, Any] | None:
        try:
            flows = _flow_series(code, limit=limit, shares_by_date=share_maps.get(code, {}))
        except Exception:  # noqa: BLE001
            flows = []
        rows = [
            f
            for f in flows
            if f.get("date") and start_s <= f["date"] <= end_s and f.get("shares_yi") is not None
        ]
        if not rows:
            return None
        first, last = rows[0], rows[-1]
        first_sh, last_sh = first.get("shares_yi"), last.get("shares_yi")
        shares_chg = (last_sh - first_sh) if (first_sh is not None and last_sh is not None) else None
        shares_pct = (shares_chg / first_sh * 100) if (shares_chg is not None and first_sh) else None
        net_yi = sum((r.get("net_buy_yi") or 0.0) for r in rows)
        amount_yi = sum((r.get("amount_yi") or 0.0) for r in rows)
        mv_yi = (last_sh * last["close"]) if (last_sh is not None and last.get("close")) else None
        meta = meta_by_code.get(code, {})
        return {
            "code": code,
            "name": meta.get("name", ""),
            "issuer": meta.get("issuer", ""),
            "sector": meta.get("sector", ""),
            "priority": meta.get("priority", 9),
            "first_date": first["date"],
            "last_date": last["date"],
            "first_shares": round(first_sh * 1e8, 2) if first_sh is not None else None,
            "last_shares": round(last_sh * 1e8, 2) if last_sh is not None else None,
            "shares_chg": round(shares_chg * 1e8, 2) if shares_chg is not None else None,
            "shares_pct": round(shares_pct, 3) if shares_pct is not None else None,
            "net_buy": round(net_yi * 1e8, 2),
            "net_buy_yi": round(net_yi, 2),
            "amount_sum": round(amount_yi * 1e8, 2),
            "amount_sum_yi": round(amount_yi, 2),
            "latest_market_value_yi": round(mv_yi, 2) if mv_yi else None,
        }

    items: list[dict[str, Any]] = []
    if share_maps:
        with ThreadPoolExecutor(max_workers=max(1, min(6, len(codes)))) as pool:
            for res in pool.map(_one, codes):
                if res:
                    items.append(res)

    if items:
        items.sort(key=lambda x: -(x.get("net_buy_yi") or 0))
        total_net = sum((i["net_buy_yi"] or 0) for i in items)
        total_amt = sum((i["amount_sum_yi"] or 0) for i in items)
        cal = [d for d in calendar if start_s <= d <= end_s]
        return {
            "start": start_s,
            "end": end_s,
            "points": len(cal),
            "dates": cal,
            "items": items,
            "summary": {
                "fund_count": len(items),
                "total_net_buy_yi": round(total_net, 2),
                "total_amount_yi": round(total_amt, 2),
            },
            "note": "区间净申购=交易所每日披露份额逐日差分×收盘价累加；成交额为区间各交易日成交额累加（腾讯日K估算）。",
        }

    return _range_stats_snapshots(start_s, end_s, codes, meta_by_code)


def _range_stats_snapshots(
    start_s: str,
    end_s: str,
    codes: list[str],
    meta_by_code: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    """兜底：只用本地快照统计区间（交易所日频不可用时）。"""
    all_dates = store.list_dates()
    if not all_dates:
        return {
            "start": start_s,
            "end": end_s,
            "points": 0,
            "dates": [],
            "items": [],
            "summary": {"fund_count": 0, "total_net_buy_yi": 0, "total_amount_yi": 0},
            "note": "尚无任何数据（交易所日频不可用且无本地快照）。",
        }

    in_range = [d for d in all_dates if start_s <= d <= end_s]
    snaps = [(d, s) for d in in_range if (s := store.load_snapshot(d))]

    items: list[dict[str, Any]] = []
    for code in codes:
        series: list[dict[str, Any]] = []
        for d, s in snaps:
            row = next((r for r in s.get("rows", []) if r["code"] == code), None)
            if row and row.get("shares") is not None:
                series.append({"date": d, **row})
        if not series:
            continue

        first, last = series[0], series[-1]
        first_sh = first.get("shares")
        last_sh = last.get("shares")
        shares_chg = (last_sh - first_sh) if (first_sh is not None and last_sh is not None) else None
        shares_pct = (shares_chg / first_sh * 100) if (shares_chg is not None and first_sh) else None

        net = 0.0
        prev_sh = None
        for row in series:
            sh = row.get("shares")
            nav = row.get("nav_unit")
            if prev_sh is not None and nav is not None and sh is not None:
                net += (sh - prev_sh) * nav
            prev_sh = sh

        amount_sum = sum((row.get("amount") or 0) for row in series)
        meta = meta_by_code.get(code, {})
        mv = last.get("market_value")

        items.append(
            {
                "code": code,
                "name": last.get("name") or meta.get("name", ""),
                "issuer": last.get("issuer") or meta.get("issuer", ""),
                "sector": last.get("sector") or meta.get("sector", ""),
                "priority": last.get("priority") if last.get("priority") is not None else meta.get("priority", 9),
                "first_date": first["date"],
                "last_date": last["date"],
                "first_shares": first_sh,
                "last_shares": last_sh,
                "shares_chg": shares_chg,
                "shares_pct": round(shares_pct, 3) if shares_pct is not None else None,
                "net_buy": round(net, 2),
                "net_buy_yi": round(net / 1e8, 2),
                "amount_sum": round(amount_sum, 2),
                "amount_sum_yi": round(amount_sum / 1e8, 2),
                "latest_market_value_yi": round(mv / 1e8, 2) if mv else None,
            }
        )

    items.sort(key=lambda x: -(x.get("net_buy_yi") or 0))
    total_net = sum((i["net_buy_yi"] or 0) for i in items)
    total_amt = sum((i["amount_sum_yi"] or 0) for i in items)

    return {
        "start": start_s,
        "end": end_s,
        "points": len(snaps),
        "dates": in_range,
        "items": items,
        "summary": {
            "fund_count": len(items),
            "total_net_buy_yi": round(total_net, 2),
            "total_amount_yi": round(total_amt, 2),
        },
        "note": "区间净申购=本地快照逐日份额差分×净值累加；成交额为各快照日成交额累加。",
    }


def history(code: str, days: int = 60) -> dict[str, Any]:
    """单只 ETF 快照序列（份额 / 净申赎趋势），按日期升序。"""
    code = (code or "").strip()
    if not code:
        raise ValueError("缺少 ETF 代码")
    meta = universe.by_code(code)
    dates = store.list_dates()[-max(1, days):]
    series: list[dict[str, Any]] = []
    prev_shares = None
    for date in dates:
        snap = store.load_snapshot(date)
        if not snap:
            continue
        row = next((r for r in snap.get("rows", []) if r["code"] == code), None)
        if not row:
            continue
        shares = row.get("shares")
        amount = row.get("amount")
        mv = row.get("market_value")
        est = None
        if shares is not None and prev_shares is not None and row.get("nav_unit") is not None:
            est = round((shares - prev_shares) * row["nav_unit"], 2)
        series.append(
            {
                "date": date,
                "shares": shares,
                "shares_yi": round(shares / 1e8, 4) if shares is not None else None,
                "amount": amount,
                "amount_yi": round(amount / 1e8, 2) if amount is not None else None,
                "est_net_buy": est,
                "est_net_buy_yi": round(est / 1e8, 2) if est is not None else None,
                "market_value": mv,
                "market_value_yi": round(mv / 1e8, 2) if mv is not None else None,
                "price": row.get("price"),
            }
        )
        prev_shares = shares

    return {
        "code": code,
        "name": meta["name"] if meta else "",
        "sector": universe.sector_of(code) or "",
        "count": len(series),
        "series": series,
    }


_TENCENT_KLINE = "https://web.ifzq.gtimg.cn/appstock/app/kline/kline"


def _f(value: Any) -> float | None:
    try:
        return None if value in (None, "", "-") else float(value)
    except (TypeError, ValueError):
        return None


def daily_history(code: str, limit: int = 320) -> dict[str, Any]:
    """较长历史：成交额用腾讯日K（多年，可缩放），份额用交易所每日披露。

    - ``amount_series``：每日成交额（亿元，按"成交量×收盘价"估算，非精确值）
    - ``shares_series``：每日总份额（亿份），沪深交易所官网披露的日频数据；
      交易所区间之外的长历史用天天基金 F10 季度末份额兜底，交易所不可用时退回本地快照。
    - ``flow_series``：每日总份额 + 估算净申购（亿元，相邻交易日份额差 × 收盘价），供图表使用。
    """
    code = (code or "").strip()
    if not code:
        raise ValueError("缺少 ETF 代码")
    meta = universe.by_code(code) or {}

    amount_series: list[dict[str, Any]] = []
    try:
        amount_series = _kline_series(code, limit=limit)
    except Exception:  # noqa: BLE001
        amount_series = []

    kline_dates = [p["date"] for p in amount_series]
    amt_map = {p["date"]: p.get("amount_yi") for p in amount_series}
    earliest = kline_dates[0] if kline_dates else ""

    # 1) 沪/深交易所每日披露的总份额（权威日频；本地缓存 + 缺失日期按需补抓）
    ex_shares: dict[str, float] = {}
    try:
        ex_shares = exchange.ensure_series(code, kline_dates)
    except Exception:  # noqa: BLE001
        ex_shares = {}

    merged: dict[str, dict[str, Any]] = {}
    for d, shares in (ex_shares or {}).items():
        if earliest and d < earliest:
            continue
        merged[d] = {
            "date": d,
            "shares_yi": round(shares / 1e8, 4),
            "amount_yi": amt_map.get(d),
        }

    # 2) 历史季度期末份额（天天基金 F10 规模份额），补交易所区间之外的长历史
    q_shares: dict[str, float] = {}
    try:
        import re

        resp = browser_get(
            "https://fundf10.eastmoney.com/FundArchivesDatas.aspx",
            params={"type": "gmbd", "code": code},
            headers={"Referer": "https://fundf10.eastmoney.com/"},
            timeout=20,
        )
        txt = resp.text
        for d, q in re.findall(
            r"<td>(\d{4}-\d{2}-\d{2})</td>(?:<td[^>]*>[^<]*</td>){2}<td[^>]*>([\d.,-]+)</td>",
            txt,
        ):
            try:
                q_shares[d] = float(q.replace(",", ""))
            except ValueError:
                continue
    except Exception:  # noqa: BLE001
        q_shares = {}
    for d, v in q_shares.items():
        if d not in merged:
            merged[d] = {"date": d, "shares_yi": v, "amount_yi": amt_map.get(d)}

    # 3) 兜底：交易所完全不可用时退回本地每日快照（push2 f84）
    ex_ok = bool(ex_shares)
    if not ex_ok:
        for d in store.list_dates():
            snap = store.load_snapshot(d)
            if not snap:
                continue
            row = next((r for r in snap.get("rows", []) if r["code"] == code), None)
            if row and row.get("shares") is not None:
                amt = row.get("amount")
                merged[d] = {
                    "date": d,
                    "shares_yi": round(row["shares"] / 1e8, 4),
                    "amount_yi": round(amt / 1e8, 2) if amt is not None else None,
                }
    shares_series = [merged[d] for d in sorted(merged.keys())]

    flow_series: list[dict[str, Any]] = []
    prev_sh_yi: float | None = None
    for p in amount_series:
        d = p["date"]
        row = merged.get(d)
        sh_yi = row.get("shares_yi") if row else None
        close = p.get("close")
        net_yi = None
        if sh_yi is not None and prev_sh_yi is not None and close is not None:
            net_yi = round((sh_yi - prev_sh_yi) * close, 2)
        flow_series.append(
            {
                "date": d,
                "close": close,
                "volume": p.get("volume"),
                "amount_yi": p.get("amount_yi"),
                "shares_yi": sh_yi,
                "net_buy_yi": net_yi,
            }
        )
        prev_sh_yi = sh_yi

    return {
        "code": code,
        "name": meta.get("name", ""),
        "issuer": meta.get("issuer", ""),
        "amount_series": amount_series,
        "shares_series": shares_series,
        "flow_series": flow_series,
        "note": "成交额为成交量×收盘价估算；份额=沪深交易所每日披露的总份额，净申购=相邻交易日份额差×收盘价估算（交易所区间之外用天天基金F10季度末份额补长历史）。",
    }
