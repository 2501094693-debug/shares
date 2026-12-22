"""根据东财龙虎榜统计「游资」动向。

口径说明（务必知悉）：

- 龙虎榜披露的是「营业部 / 席位」，不是个人资金账户。这里把
  普通营业部席位（排除机构专用、沪深股通专用等）视为「游资」，
  同一营业部在不同日期 / 不同股票上的席位记录会被合并统计。
- 胜率：以游资「净买入」的席位记录为样本，统计其上榜后
  指定期限（默认次日 d1）涨跌幅为正的占比；样本越少，胜率越不稳定，
  因此胜率榜默认只对上榜次数 >= 5 的游资排序。
- 数据来源为东财龙虎榜，仅供参考，不构成投资建议。
"""

from __future__ import annotations

from typing import Optional

from core.codes import normalize_code
from core.fmt import to_float

from money.eastmoney.service import service as em_service
from market.steep.calendar import recent_trade_dates

from money.hot_money import store
from money.hot_money.entities import is_hot_seat, normalize_dept

_HORIZON_FIELDS = ("d1", "d2", "d5", "d10")
_HORIZON_LABEL = {
    "d1": "次日",
    "d2": "2 日",
    "d5": "5 日",
    "d10": "10 日",
}


def _num(value: object) -> float | None:
    if value is None or value == "" or value == "-":
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if number != number or number <= -1e10:  # NaN / 东财哨兵
        return None
    return number


def _records_from_day(payload: dict) -> list[dict]:
    """把东财每日汇总摊平成「席位级」记录，并按 (代码, 席位, trade_id) 合并买卖。"""
    date = str(payload.get("date") or "")
    bucket: dict[tuple[str, str, str], dict] = {}
    for item in payload.get("items") or []:
        code = str(item.get("code") or "")
        stock_name = str(item.get("name") or "")
        l1_name = str(item.get("l1_name") or "")
        market = str(item.get("market") or "")
        for listing in item.get("listings") or []:
            trade_id = str(listing.get("trade_id") or "")
            reason = str(listing.get("reason") or "")
            forward = {k: _num(listing.get(k)) for k in _HORIZON_FIELDS}
            for side_key in ("buyers", "sellers"):
                for seat in listing.get(side_key) or []:
                    dept = normalize_dept(seat.get("dept"))
                    dept_type = str(seat.get("dept_type") or "")
                    if not dept or not is_hot_seat(dept, dept_type):
                        continue
                    key = (code, trade_id, dept)
                    rec = bucket.get(key)
                    if rec is None:
                        rec = {
                            "date": date,
                            "code": code,
                            "stock_name": stock_name,
                            "l1_name": l1_name,
                            "market": market,
                            "dept": dept,
                            "dept_type": dept_type or "营业部",
                            "reason": reason,
                            "trade_id": trade_id,
                            "buy": 0.0,
                            "sell": 0.0,
                            **forward,
                        }
                        bucket[key] = rec
                    rec["buy"] += _num(seat.get("buy")) or 0.0
                    rec["sell"] += _num(seat.get("sell")) or 0.0
                    if reason and reason not in str(rec.get("reason") or ""):
                        prev = str(rec.get("reason") or "")
                        rec["reason"] = "；".join(x for x in (prev, reason) if x)
    rows: list[dict] = []
    for rec in bucket.values():
        buy = round(float(rec["buy"] or 0.0), 2)
        sell = round(float(rec["sell"] or 0.0), 2)
        net = round(buy - sell, 2)
        rec["buy"] = buy
        rec["sell"] = sell
        rec["net"] = net
        rec["amount"] = round(buy + sell, 2)  # 席位当日成交额（买 + 卖）
        rec["side"] = "buy" if net > 0 else ("sell" if net < 0 else "")
        rows.append(rec)
    rows.sort(key=lambda r: (r["date"], -abs(r["net"])))
    return rows


def scan_date(date_raw: str = "", *, force: bool = False) -> dict:
    """抓某交易日东财龙虎榜 → 提取游资席位 → 落盘。date_raw 为 YYYYMMDD。"""
    date_raw = (date_raw or "").strip()
    if not date_raw:
        latest = recent_trade_dates(1)
        date_raw = latest[0] if latest else ""
    payload = em_service.daily(date=date_raw, force=force)
    trade_date = str(payload.get("date") or date_raw).replace("-", "")
    rows = _records_from_day(payload)
    store.save_events(trade_date, rows)
    return {
        "date": trade_date,
        "scanned_stocks": int(payload.get("count") or len(payload.get("items") or [])),
        "matched": len(rows),
        "rows": rows,
        "errors": payload.get("errors") or [],
        "source": "eastmoney",
    }


def _ensure_window(days: int, force: bool) -> None:
    dates = recent_trade_dates(max(1, int(days)))
    for date_raw in dates:
        if not force and store.has_events(date_raw):
            continue
        try:
            scan_date(date_raw, force=force)
        except Exception:  # noqa: BLE001
            continue


def _aggregate(rows: list[dict], horizon: str = "d1") -> list[dict]:
    horizon = horizon if horizon in _HORIZON_FIELDS else "d1"
    agg: dict[str, dict] = {}
    for r in rows:
        dept = r.get("dept") or ""
        if not dept:
            continue
        # 读取层兜底过滤：即便历史落盘事件由旧代码/脏数据写入，这里也再挡一次
        # 机构专用 / 沪深股通 / 自然人 / 中小投资者 等非游资营业部标签。
        if not is_hot_seat(dept, r.get("dept_type") or ""):
            continue
        a = agg.get(dept)
        if a is None:
            a = agg[dept] = {
                "dept": dept,
                "appear": 0,
                "days": set(),
                "codes": set(),
                "buy_hits": 0,
                "sell_hits": 0,
                "total_buy": 0.0,
                "total_sell": 0.0,
                "amount": 0.0,
                "net": 0.0,
                "sample": 0,
                "win_n": 0,
                "fwd_sum": 0.0,
                "fwd_all_sum": 0.0,
                "fwd_all_n": 0,
                "_rows": [],
            }
        a["appear"] += 1
        a["days"].add(r.get("date") or "")
        a["codes"].add(r.get("code") or "")
        a["total_buy"] += float(r.get("buy") or 0)
        a["total_sell"] += float(r.get("sell") or 0)
        a["amount"] += float(r.get("amount") or 0)
        net = float(r.get("net") or 0)
        a["net"] += net
        if net > 0:
            a["buy_hits"] += 1
            v = r.get(horizon)
            if v is not None:
                a["sample"] += 1
                if v > 0:
                    a["win_n"] += 1
                a["fwd_sum"] += float(v)
        elif net < 0:
            a["sell_hits"] += 1
        v_all = r.get(horizon)
        if v_all is not None:
            a["fwd_all_sum"] += float(v_all)
            a["fwd_all_n"] += 1
        a["_rows"].append(r)

    out: list[dict] = []
    for dept, a in agg.items():
        sample = a["sample"]
        win_rate = round(100.0 * a["win_n"] / sample, 2) if sample else None
        avg_fwd = round(a["fwd_sum"] / sample, 4) if sample else None
        avg_fwd_all = (
            round(a["fwd_all_sum"] / a["fwd_all_n"], 4) if a["fwd_all_n"] else None
        )
        amount = round(a["amount"], 2)
        out.append(
            {
                "dept": dept,
                "appear": a["appear"],
                "day_count": len(a["days"]),
                "stock_count": len(a["codes"]),
                "buy_hits": a["buy_hits"],
                "sell_hits": a["sell_hits"],
                "total_buy": round(a["total_buy"], 2),
                "total_sell": round(a["total_sell"], 2),
                "amount": amount,
                "amount_yi": round(amount / 1e8, 4),
                "net": round(a["net"], 2),
                "net_yi": round(a["net"] / 1e8, 4),
                "horizon": horizon,
                "horizon_label": _HORIZON_LABEL[horizon],
                "sample": sample,
                "win_n": a["win_n"],
                "win_rate": win_rate,
                "avg_fwd": avg_fwd,
                "avg_fwd_all": avg_fwd_all,
            }
        )
    return out


def _leaderboard(
    stats: list[dict],
    *,
    mode: str,
    top: int,
    min_samples: int,
) -> list[dict]:
    rows = [dict(s) for s in stats if s.get("appear", 0) > 0]
    if mode == "volume":
        rows.sort(key=lambda s: (-s["amount"], -s["appear"], -abs(s["net"])))
    elif mode == "win_top":
        rows = [s for s in rows if (s["sample"] or 0) >= min_samples]
        rows.sort(
            key=lambda s: (
                -1 if s["win_rate"] is None else -s["win_rate"],
                -(s["sample"] or 0),
                -s["amount"],
            )
        )
    elif mode == "win_bottom":
        rows = [s for s in rows if (s["sample"] or 0) >= min_samples]
        rows.sort(
            key=lambda s: (
                1 if s["win_rate"] is None else s["win_rate"],
                -(s["sample"] or 0),
                s["amount"],
            )
        )
    else:
        raise ValueError(f"未知排序模式：{mode}")
    out = rows[: max(1, int(top))]
    for s in out:
        s.pop("_rows", None)
    return out


def rankings(
    days: int = 10,
    top: int = 20,
    horizon: str = "d1",
    min_samples: int = 5,
    *,
    refresh: bool = False,
) -> dict:
    """近 N 交易日游资三榜：成交额最大 / 胜率最高 / 胜率最低。

    - volume：按席位累计成交额（买 + 卖）降序，附带胜率（d1 为默认期限）。
    - win_top：按净买入后涨幅为正的占比降序，sample >= min_samples。
    - win_bottom：按同期胜率升序，sample >= min_samples。
    """
    n = max(1, int(days))
    horizon = horizon if horizon in _HORIZON_FIELDS else "d1"
    if refresh:
        _ensure_window(n, force=True)
    else:
        _ensure_window(n, force=False)

    rows = store.load_recent_events(n)
    stats = _aggregate(rows, horizon=horizon)

    dates = store.event_dates()[-n:]
    return {
        "days": n,
        "dates": dates,
        "horizon": horizon,
        "horizon_label": _HORIZON_LABEL[horizon],
        "min_samples": min_samples,
        "matched_seats": len(stats),
        "volume_top": _leaderboard(stats, mode="volume", top=top, min_samples=min_samples),
        "win_top": _leaderboard(stats, mode="win_top", top=top, min_samples=min_samples),
        "win_bottom": _leaderboard(stats, mode="win_bottom", top=top, min_samples=min_samples),
    }


def seat_detail(dept: str, days: int = 30, horizon: str = "d1") -> dict:
    """某游资席位近 N 日的全部席位记录（用于明细核验）。

    仅读取已落盘的席位事件（不触发重扫），范围由主榜 ``rankings`` / ``backfill``
    先落盘决定；``days`` 截取最近 N 个已落盘交易日。
    """
    n = max(1, int(days))
    horizon = horizon if horizon in _HORIZON_FIELDS else "d1"
    dept = normalize_dept(dept)
    rows = [
        r for r in store.load_recent_events(n) if (r.get("dept") or "") == dept
    ]
    rows.sort(key=lambda r: (r.get("date") or "", r.get("code") or ""), reverse=True)
    stats = _aggregate(rows, horizon=horizon)
    stat = stats[0] if stats else None
    return {
        "dept": dept,
        "days": n,
        "horizon": horizon,
        "record_count": len(rows),
        "stat": stat,
        "rows": rows[:500],
    }


def backfill(days: int = 5, *, force: bool = True) -> dict:
    """回补最近 N 个交易日的游资席位并落盘。"""
    n = max(1, min(int(days), 120))
    _ensure_window(n, force=force)
    dates = store.event_dates()[-n:]
    matched = sum(len(store.load_events(d)) for d in dates)
    return {
        "dates": dates,
        "matched": matched,
        "days": n,
    }
