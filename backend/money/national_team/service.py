"""国家队监控：快照编排、差分、汇总。

职责：
1. 抓取今日头部宽基 ETF 份额快照并落盘；
2. 与上一交易日快照差分，估算各 ETF 的**净申购金额**；
3. 汇总核心护盘通道合计净申购，并交给 ``signals`` 评估护盘特征。
"""

from __future__ import annotations

from datetime import date, datetime, timedelta
import time
from typing import Any

from core.http import browser_get, get_json

from money.national_team import fetcher, signals, store, universe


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
    """当前快照 + 对上日差分的净申购估算 + 护盘信号。"""
    date = (date or _today()).strip()
    if date == _today():
        current = collect(refresh=refresh)
    else:
        current = store.load_snapshot(date) or {}
    if not current:
        raise RuntimeError(f"无 {date} 快照，请先 collect")

    prev_date = store.prev_date(date)
    prev = store.load_snapshot(prev_date) if prev_date else None
    prev_rows = {r["code"]: r for r in (prev or {}).get("rows", [])}

    items: list[dict[str, Any]] = []
    for row in current.get("rows", []):
        p = prev_rows.get(row["code"])
        shares = row.get("shares")
        prev_shares = p.get("shares") if p else None
        nav = row.get("nav_unit")

        shares_chg = None
        pct_chg = None
        est_net_buy = None
        if shares is not None and prev_shares is not None:
            shares_chg = shares - prev_shares
            if prev_shares:
                pct_chg = round(shares_chg / prev_shares * 100, 3)
            if nav is not None:
                est_net_buy = round(shares_chg * nav, 2)

        items.append(
            {
                **row,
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
        "date": date,
        "prev_date": prev_date,
        "fetched_at": current.get("fetched_at", ""),
        "index_pct": index_pct,
        "summary": summary,
        "items": items,
        "signals": sigs,
        "note": "份额净申购为按份额差分的估算，可能混入普通投资者申赎，仅供参考。",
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


def range_stats(
    start: str | None = None,
    end: str | None = None,
    codes: list[str] | None = None,
) -> dict[str, Any]:
    """区间统计：给定起止日期，计算每只 ETF 的份额变化、区间净申购与累计成交额。

    仅使用区间内已落盘的快照；``start``/``end`` 留空时默认取"最近一个月"。
    ``codes`` 留空则统计全部监控基金。
    """
    meta_by_code = {m["code"]: m for m in universe.all_metas()}
    if codes is None:
        codes = list(meta_by_code.keys())
    codes = [c for c in codes if c]

    all_dates = store.list_dates()
    if not all_dates:
        return {
            "start": start or "",
            "end": end or "",
            "points": 0,
            "dates": [],
            "items": [],
            "summary": {"fund_count": 0, "total_net_buy_yi": 0, "total_amount_yi": 0},
            "note": "尚无任何快照，无法统计区间。请先累积每日快照。",
        }

    end_s = (end or all_dates[-1]).strip()
    if not start:
        try:
            end_d = datetime.strptime(end_s, "%Y-%m-%d").date()
            start_s = (end_d - timedelta(days=30)).isoformat()
        except ValueError:
            start_s = all_dates[0]
    else:
        start_s = start.strip()

    in_range = [d for d in all_dates if start_s <= d <= end_s]
    snaps: list[tuple[str, dict[str, Any]]] = []
    for d in in_range:
        s = store.load_snapshot(d)
        if s:
            snaps.append((d, s))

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
        "note": "区间净申购=逐日份额差分×净值累加；成交额为区间各交易日成交额累加；仅含所选日期内有快照的交易日。",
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
    """较长历史：成交额用腾讯日K（多年，可缩放），份额用本地快照累积。

    - ``amount_series``：每日成交额（亿元，按"成交量×收盘价"估算，非精确值）
    - ``shares_series``：每日份额（亿份），仅覆盖本地已有快照的交易日
    """
    code = (code or "").strip()
    if not code:
        raise ValueError("缺少 ETF 代码")
    meta = universe.by_code(code) or {}
    secid = str(meta.get("secid") or "")
    mkt = "sh" if secid.startswith("1") else "sz"

    amount_series: list[dict[str, Any]] = []
    try:
        payload = get_json(
            _TENCENT_KLINE,
            params={"param": f"{mkt}{code},day,,,{int(max(20, min(limit, 1000)))}"},
            timeout=15,
            retries=2,
        )
        node = ((payload or {}).get("data") or {}).get(f"{mkt}{code}") or {}
        rows = node.get("qfqday") or node.get("day") or []
        for row in rows:
            if not isinstance(row, (list, tuple)) or len(row) < 6:
                continue
            date = str(row[0])
            close = _f(row[2])
            vol = _f(row[5])
            amount_yi = round(vol * 100 * close / 1e8, 2) if (vol is not None and close is not None) else None
            amount_series.append(
                {"date": date, "close": close, "volume": vol, "amount_yi": amount_yi}
            )
    except Exception:  # noqa: BLE001
        amount_series = []

    shares_series: list[dict[str, Any]] = []
    # 1) 历史季度期末份额（天天基金 F10 规模份额），给份额长历史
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
        for date, q in re.findall(
            r"<td>(\d{4}-\d{2}-\d{2})</td>(?:<td[^>]*>[^<]*</td>){2}<td[^>]*>([\d.,-]+)</td>",
            txt,
        ):
            try:
                q_shares[date] = float(q.replace(",", ""))
            except ValueError:
                continue
    except Exception:  # noqa: BLE001
        q_shares = {}

    merged: dict[str, dict[str, Any]] = {
        d: {"date": d, "shares_yi": v, "amount_yi": None} for d, v in q_shares.items()
    }
    # 2) 本地每日快照份额覆盖/补充（更精确、更新）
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

    return {
        "code": code,
        "name": meta.get("name", ""),
        "amount_series": amount_series,
        "shares_series": shares_series,
        "note": "成交额为成交量×收盘价估算；份额=历史季度期末份额(天天基金F10)+本地每日快照合并。",
    }
