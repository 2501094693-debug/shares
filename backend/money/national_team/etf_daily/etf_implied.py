"""国家队借道ETF的基金层面持仓推算。

把ETF每日份额变化，折算为资金流入/流出金额，得到国家队（假设全部归因）
在各基金（ETF）层面的持仓变化与累计持仓。

输出维度是**基金**，不拆解到个股：

- 今日持仓规模（基金总市值 = 总份额 × 收盘价）
- 今日净变化（份额差分 × 收盘价）
- 累计推算持仓（最近 250 个交易日每日份额差分 × 收盘价累加）

份额与净变化优先用沪深交易所每日披露的总份额（比 push2 快照更新、按交易日对齐）；
交易所不可用时退回本地快照口径。

局限（务必知悉）：
- 份额增量里混着普通投资者申赎，无法100%归因国家队，结果为**上限估算**；
- 仅反映通过ETF的间接持仓，不是国家队全部持仓。
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from typing import Any

from money.national_team.etf_daily import exchange, service, store, universe

# 累计推算的回看交易日数（约一年）
LOOKBACK_DAYS = 250


def _snapshot_items(
    codes: list[str],
    items_by_code: dict[str, dict[str, Any]],
) -> dict[str, dict[str, Any]]:
    """兜底口径：用本地快照逐日差分累加（交易所日频不可用时）。"""
    all_dates = store.list_dates()
    cumulative: dict[str, float] = {code: 0.0 for code in codes}
    prev_shares: dict[str, float | None] = {code: None for code in codes}

    for d in all_dates:
        snap = store.load_snapshot(d)
        if not snap:
            continue
        for row in snap.get("rows", []):
            code = row.get("code")
            if code not in cumulative:
                continue
            shares = row.get("shares")
            nav = row.get("nav_unit")
            if shares is None:
                continue
            if prev_shares[code] is not None and nav is not None:
                cumulative[code] += (shares - prev_shares[code]) * nav
            prev_shares[code] = shares

    out: dict[str, dict[str, Any]] = {}
    for code in codes:
        it = items_by_code.get(code, {})
        meta = universe.by_code(code)
        cum = cumulative.get(code, 0.0)
        curr_mv = it.get("market_value")
        est_today = it.get("est_net_buy") or 0.0
        out[code] = {
            "code": code,
            "name": it.get("name") or (meta["name"] if meta else ""),
            "issuer": it.get("issuer") or (meta["issuer"] if meta else ""),
            "sector": it.get("sector") or (universe.sector_of(code) or ""),
            "priority": it.get("priority", 9),
            "prev_shares": it.get("prev_shares"),
            "curr_shares": it.get("shares"),
            "shares_chg": it.get("shares_chg"),
            "shares_pct_chg": it.get("shares_pct_chg"),
            "nav_unit": it.get("nav_unit"),
            "est_net_buy_today": round(est_today, 2),
            "est_net_buy_today_yi": round(est_today / 1e8, 2),
            "curr_market_value": curr_mv,
            "curr_market_value_yi": round(curr_mv / 1e8, 2) if curr_mv else None,
            "cumulative_net_buy": round(cum, 2),
            "cumulative_net_buy_yi": round(cum / 1e8, 2),
            "cumulative_ratio": round(cum / curr_mv, 4) if curr_mv else None,
        }
    return out


def fund_positions(date: str | None = None, codes: list[str] | None = None) -> dict[str, Any]:
    """各基金（ETF）层面的持仓推算。

    返回：
      - items: 每只ETF的昨日/今日份额、今日净变化、今日市值、累计推算持仓（近 250 交易日）
      - summary: 全部ETF汇总
      - by_sector: 按板块聚合
    """
    target_date = (date or "").strip()
    report = service.report(refresh=False, date=target_date or None)
    items_by_code = {it["code"]: it for it in report.get("items", [])}

    if codes is None:
        codes = [m["code"] for m in universe.all_metas()]

    calendar: list[str] = []
    share_maps: dict[str, dict[str, float]] = {}
    try:
        calendar = [p["date"] for p in service._kline_series("510300", limit=LOOKBACK_DAYS + 20)]
        if calendar:
            with ThreadPoolExecutor(max_workers=min(6, max(1, len(codes)))) as pool:
                list(pool.map(lambda c: service._kline_series(c, limit=LOOKBACK_DAYS + 5), codes))
            share_maps = exchange.ensure_many(codes, calendar, budget=90)
    except Exception:  # noqa: BLE001
        calendar, share_maps = [], {}

    exchange_items: dict[str, dict[str, Any]] = {}
    if share_maps:
        for code in codes:
            try:
                flows = service._flow_series(
                    code,
                    limit=LOOKBACK_DAYS + 5,
                    shares_by_date=share_maps.get(code, {}),
                )
            except Exception:  # noqa: BLE001
                flows = []
            rows = [f for f in flows if f.get("shares_yi") is not None]
            if target_date:
                rows = [f for f in rows if str(f.get("date") or "") <= target_date]
            if not rows:
                continue
            rows = rows[-LOOKBACK_DAYS:]
            last = rows[-1]
            prev = rows[-2] if len(rows) >= 2 else None
            sh_yi = last["shares_yi"]
            prev_sh_yi = prev["shares_yi"] if prev else None
            chg_yi = (sh_yi - prev_sh_yi) if prev_sh_yi is not None else None
            pct = (chg_yi / prev_sh_yi * 100) if (chg_yi is not None and prev_sh_yi) else None
            close = last.get("close")
            today_yi = last.get("net_buy_yi") or 0.0
            cum_yi = sum((f.get("net_buy_yi") or 0.0) for f in rows)
            mv_yi = (sh_yi * close) if close is not None else None
            meta = universe.by_code(code) or {}
            item = items_by_code.get(code, {})
            exchange_items[code] = {
                "code": code,
                "name": item.get("name") or meta.get("name", ""),
                "issuer": item.get("issuer") or meta.get("issuer", ""),
                "sector": item.get("sector") or universe.sector_of(code) or "",
                "priority": item.get("priority", meta.get("priority", 9)),
                "prev_shares": round(prev_sh_yi * 1e8, 2) if prev_sh_yi is not None else None,
                "curr_shares": round(sh_yi * 1e8, 2),
                "shares_chg": round(chg_yi * 1e8, 2) if chg_yi is not None else None,
                "shares_pct_chg": round(pct, 3) if pct is not None else None,
                "nav_unit": close,
                "est_net_buy_today": round(today_yi * 1e8, 2),
                "est_net_buy_today_yi": round(today_yi, 2),
                "curr_market_value": round(mv_yi * 1e8, 2) if mv_yi is not None else None,
                "curr_market_value_yi": round(mv_yi, 2) if mv_yi is not None else None,
                "cumulative_net_buy": round(cum_yi * 1e8, 2),
                "cumulative_net_buy_yi": round(cum_yi, 2),
                "cumulative_ratio": round(cum_yi / mv_yi, 4) if mv_yi else None,
            }

    snapshot_items = _snapshot_items(codes, items_by_code)
    items: list[dict[str, Any]] = []
    for code in codes:
        item = exchange_items.get(code) or snapshot_items.get(code)
        if item:
            items.append(item)

    total_today = sum((i.get("est_net_buy_today") or 0) for i in items)
    total_cum = sum(i.get("cumulative_net_buy") or 0 for i in items)
    total_mv = sum(i.get("curr_market_value") or 0 for i in items)

    summary: dict[str, Any] = {
        "etf_count": len(items),
        "today_net_buy": round(total_today, 2),
        "today_net_buy_yi": round(total_today / 1e8, 2),
        "cumulative_net_buy": round(total_cum, 2),
        "cumulative_net_buy_yi": round(total_cum / 1e8, 2),
        "total_market_value": round(total_mv, 2),
        "total_market_value_yi": round(total_mv / 1e8, 2),
    }

    sectors: dict[str, dict[str, Any]] = {}
    for it in items:
        sector = it.get("sector") or "其他"
        b = sectors.setdefault(
            sector,
            {
                "sector": sector,
                "count": 0,
                "today_net_buy": 0.0,
                "cumulative": 0.0,
                "market_value": 0.0,
            },
        )
        b["count"] += 1
        b["today_net_buy"] += it.get("est_net_buy_today") or 0
        b["cumulative"] += it.get("cumulative_net_buy") or 0
        b["market_value"] += it.get("curr_market_value") or 0

    by_sector = sorted(
        (
            {
                "sector": b["sector"],
                "count": b["count"],
                "today_net_buy_yi": round(b["today_net_buy"] / 1e8, 2),
                "cumulative_yi": round(b["cumulative"] / 1e8, 2),
                "market_value_yi": round(b["market_value"] / 1e8, 2),
            }
            for b in sectors.values()
        ),
        key=lambda x: -(x["cumulative_yi"]),
    )

    return {
        "date": report.get("date") or target_date,
        "lookback_days": LOOKBACK_DAYS,
        "summary": summary,
        "by_sector": by_sector,
        "items": items,
        "note": "累计推算持仓 = 最近 250 个交易日每日份额差分×收盘价累加（交易所每日份额）；假设份额增量全部归因国家队，实际为上限估算，非官方持仓。",
    }
