"""国家队 ETF 持仓盈亏监测（浮动盈亏推算）。

基于 :mod:`money.national_team.etf_daily` 已经算好的"每日总份额 + 前复权收盘价 + 逐日净申赎"，
做一层成本记账，推出"护盘净申购推算持仓"的成本、市值与浮动盈亏。

两种互补模型：

- **加权平均成本 · 净持仓**（:func:`position_summary`）：买入加仓、赎回按加权平均成本减仓，
  结转已实现盈亏，统计当前净持仓成本 / 市值 / 浮动盈亏。回答"国家队(代理)当前仓位整体盈亏"。
- **护盘批次 Episode**（:func:`episodes`）：把连续大额净申购日聚成一批，每批记录"哪天买、
  买了多少份、花了多少钱、均价"，用最新价算这批的浮动盈亏。回答"某日护盘买入多少、现在浮盈"。

注意：只能看到 ETF 总份额变化、看不到具体买家，因此这里的盈亏是**代理估算**，
混入普通投资者申赎，且是从基线日起的**增量持仓**盈亏（无法还原历史存量）。仅供参考。
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime
from typing import Any

from money.national_team.etf_daily import exchange, service as etf_service, universe

# 护盘批次默认阈值：单个买入日净申购 ≥ 1 亿元才计入
DEFAULT_MIN_DAY_YI = 1.0
# 批次内允许的最大买入日间隔（交易日），超过则视为新批次
EPISODE_GAP = 3
# 腾讯日K 最多约 1000 个交易日，向上取整的最大回溯
_MAX_LIMIT = 1000


def _limit_for_start(start: str | None) -> int:
    """按基线日距今天数估算需要的交易日根数（约 1.6×天 + 余量，夹在 [120, 1000]）。"""
    if not start:
        return 400
    try:
        span = (date.today() - datetime.strptime(start[:10], "%Y-%m-%d").date()).days
    except ValueError:
        return 400
    return int(max(120, min(_MAX_LIMIT, span * 1.6 + 30)))


def _sliced_flows(
    code: str,
    start: str | None,
    limit: int,
    shares_by_date: dict[str, float],
) -> list[dict[str, Any]]:
    """取单只 ETF 的逐日 flow，并裁剪到 ``start`` 之后（把基线日作为首个基准点）。"""
    try:
        flows = etf_service._flow_series(code, limit=limit, shares_by_date=shares_by_date)
    except Exception:  # noqa: BLE001
        return []
    if start:
        flows = [f for f in flows if f.get("date") and f["date"] >= start]
    return flows


def position_summary(flows: list[dict[str, Any]]) -> dict[str, Any]:
    """加权平均成本记账：返回净持仓的成本 / 市值 / 已实现 / 浮动盈亏。

    ``flows`` 为升序的 ``{date, shares_yi, close}``（基线日放在首位，当日不做差分）。
    """
    pos = 0.0        # 当前净持仓（亿份）
    cost = 0.0       # 当前净持仓成本（亿元）
    realized = 0.0   # 已实现盈亏（亿元）
    bought = 0.0     # 累计买入成本（亿元，含后续已卖出的部分）
    prev_sh: float | None = None

    for r in flows:
        sh, price = r.get("shares_yi"), r.get("close")
        if sh is None or price is None:
            continue
        if prev_sh is not None:
            dsh = sh - prev_sh
            if dsh > 0:  # 净申购 = (代理)买入
                amt = dsh * price
                pos += dsh
                cost += amt
                bought += amt
            elif dsh < 0 and pos > 0:  # 净赎回 = 减仓
                sell = min(pos, -dsh)
                avg = cost / pos if pos else 0.0
                realized += sell * (price - avg)
                cost -= sell * avg
                pos -= sell
        prev_sh = sh

    latest = next((r["close"] for r in reversed(flows) if r.get("close") is not None), None)
    market_value = pos * latest if latest is not None else None
    unrealized = (market_value - cost) if market_value is not None else None

    return {
        "bought_yi": round(bought, 2),
        "realized_pnl_yi": round(realized, 2),
        "position_shares_yi": round(pos, 4),
        "position_cost_yi": round(cost, 2),
        "market_value_yi": round(market_value, 2) if market_value is not None else None,
        "unrealized_pnl_yi": round(unrealized, 2) if unrealized is not None else None,
        "unrealized_pnl_pct": round(unrealized / cost * 100, 2) if (unrealized is not None and cost) else None,
        "total_pnl_yi": round(realized + (unrealized or 0.0), 2),
        "avg_cost": round(cost / pos, 4) if pos else None,
        "latest_price": latest,
    }


def episodes(
    flows: list[dict[str, Any]],
    min_day_yi: float = DEFAULT_MIN_DAY_YI,
    gap: int = EPISODE_GAP,
) -> list[dict[str, Any]]:
    """护盘批次：把连续大额净申购日聚成一批，按最新价算这批的浮动盈亏。"""
    out: list[dict[str, Any]] = []
    cur: dict[str, Any] | None = None
    prev_sh: float | None = None
    last_buy_idx = -10**9

    for i, r in enumerate(flows):
        sh, price = r.get("shares_yi"), r.get("close")
        if sh is None or price is None:
            continue
        if prev_sh is not None:
            dsh = sh - prev_sh
            amt = dsh * price
            if dsh > 0 and amt >= min_day_yi:
                if cur is None or i - last_buy_idx > gap:
                    if cur:
                        out.append(cur)
                    cur = {
                        "start_date": r["date"],
                        "end_date": r["date"],
                        "buy_shares_yi": 0.0,
                        "cost_yi": 0.0,
                        "days": [],
                    }
                cur["end_date"] = r["date"]
                cur["buy_shares_yi"] += dsh
                cur["cost_yi"] += amt
                cur["days"].append(
                    {
                        "date": r["date"],
                        "shares_chg_yi": round(dsh, 4),
                        "price": price,
                        "amount_yi": round(amt, 2),
                    }
                )
                last_buy_idx = i
        prev_sh = sh
    if cur:
        out.append(cur)

    latest = next((r["close"] for r in reversed(flows) if r.get("close") is not None), None)
    for e in out:
        e["buy_shares_yi"] = round(e["buy_shares_yi"], 4)
        e["cost_yi"] = round(e["cost_yi"], 2)
        e["avg_price"] = round(e["cost_yi"] / e["buy_shares_yi"], 4) if e["buy_shares_yi"] else None
        e["latest_price"] = latest
        e["market_value_yi"] = round(e["buy_shares_yi"] * latest, 2) if latest is not None else None
        e["pnl_yi"] = (
            round(e["market_value_yi"] - e["cost_yi"], 2)
            if e["market_value_yi"] is not None
            else None
        )
        e["pnl_pct"] = (
            round(e["pnl_yi"] / e["cost_yi"] * 100, 2)
            if (e.get("pnl_yi") is not None and e["cost_yi"])
            else None
        )
    return out


def report(
    start: str | None = None,
    codes: list[str] | None = None,
    min_day_yi: float = DEFAULT_MIN_DAY_YI,
) -> dict[str, Any]:
    """组合级盈亏：单 ETF 汇总 + 板块聚合 + 护盘批次明细。"""
    meta_by_code = {m["code"]: m for m in universe.all_metas()}
    code_list = [c for c in (codes or list(meta_by_code.keys())) if c]
    limit = _limit_for_start(start)

    calendar: list[str] = []
    share_maps: dict[str, dict[str, float]] = {}
    try:
        calendar = [p["date"] for p in etf_service._kline_series("510300", limit=limit)]
        if calendar:
            share_maps = exchange.ensure_many(code_list, calendar, budget=120)
    except Exception:  # noqa: BLE001
        calendar, share_maps = [], {}

    def _one(code: str) -> tuple[dict[str, Any], list[dict[str, Any]]]:
        flows = _sliced_flows(code, start, limit, share_maps.get(code, {}))
        acc = position_summary(flows)
        meta = meta_by_code.get(code, {})
        eps = episodes(flows, min_day_yi=min_day_yi)
        for e in eps:
            e["code"] = code
            e["name"] = meta.get("name", "")
            e["sector"] = meta.get("sector", "")
        row = {
            "code": code,
            "name": meta.get("name", ""),
            "issuer": meta.get("issuer", ""),
            "sector": meta.get("sector", ""),
            "priority": meta.get("priority", 9),
            **acc,
        }
        return row, eps

    by_etf: list[dict[str, Any]] = []
    all_episodes: list[dict[str, Any]] = []
    if code_list:
        with ThreadPoolExecutor(max_workers=max(1, min(6, len(code_list)))) as pool:
            for row, eps in pool.map(_one, code_list):
                by_etf.append(row)
                all_episodes.extend(eps)

    # 板块聚合
    sectors: dict[str, dict[str, float]] = {}
    for it in by_etf:
        sector = it.get("sector") or "其他"
        bucket = sectors.setdefault(
            sector, {"cost_yi": 0.0, "market_value_yi": 0.0, "pnl_yi": 0.0}
        )
        bucket["cost_yi"] += it.get("position_cost_yi") or 0.0
        bucket["market_value_yi"] += it.get("market_value_yi") or 0.0
        bucket["pnl_yi"] += it.get("unrealized_pnl_yi") or 0.0
    by_sector = sorted(
        (
            {
                "sector": sector,
                "cost_yi": round(v["cost_yi"], 2),
                "market_value_yi": round(v["market_value_yi"], 2),
                "pnl_yi": round(v["pnl_yi"], 2),
                "pnl_pct": round(v["pnl_yi"] / v["cost_yi"] * 100, 2) if v["cost_yi"] else None,
            }
            for sector, v in sectors.items()
        ),
        key=lambda x: -(x["pnl_yi"] or 0),
    )

    tot_cost = sum((e.get("position_cost_yi") or 0.0) for e in by_etf)
    tot_mv = sum((e.get("market_value_yi") or 0.0) for e in by_etf)
    tot_unreal = sum((e.get("unrealized_pnl_yi") or 0.0) for e in by_etf)
    summary = {
        "fund_count": len(by_etf),
        "bought_yi": round(sum((e.get("bought_yi") or 0.0) for e in by_etf), 2),
        "realized_pnl_yi": round(sum((e.get("realized_pnl_yi") or 0.0) for e in by_etf), 2),
        "position_shares_yi": round(sum((e.get("position_shares_yi") or 0.0) for e in by_etf), 4),
        "position_cost_yi": round(tot_cost, 2),
        "market_value_yi": round(tot_mv, 2),
        "unrealized_pnl_yi": round(tot_unreal, 2),
        "unrealized_pnl_pct": round(tot_unreal / tot_cost * 100, 2) if tot_cost else None,
        "total_pnl_yi": round(
            sum((e.get("total_pnl_yi") or 0.0) for e in by_etf), 2
        ),
    }

    # 批次按浮盈从高到低
    all_episodes.sort(key=lambda e: -(e.get("pnl_yi") or 0))

    return {
        "start": start or (calendar[0] if calendar else ""),
        "end": calendar[-1] if calendar else "",
        "price_source": "tencent_qfq_close",
        "share_source": "exchange" if share_maps else "snapshot",
        "min_day_yi": min_day_yi,
        "summary": summary,
        "by_etf": by_etf,
        "by_sector": by_sector,
        "episodes": all_episodes,
        "note": (
            "基于 ETF 总份额净申赎推算的「代理持仓」盈亏：只看得见份额变化、看不见买家，"
            "可能混入普通投资者；且为基线日起的增量持仓盈亏，无法还原历史存量。仅供参考。"
        ),
    }
