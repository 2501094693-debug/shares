"""国家队借道ETF的基金层面持仓推算。

把ETF每日份额变化，折算为资金流入/流出金额，得到国家队（假设全部归因）
在各基金（ETF）层面的持仓变化与累计持仓。

输出维度是**基金**，不拆解到个股：

- 今日持仓规模（基金总市值 = 总份额 × 单位净值，即 f116）
- 今日净变化（份额差分 × 单位净值，即 est_net_buy）
- 累计推算持仓（从首个快照开始，每日份额差分 × 净值累加）

局限（务必知悉）：
- 份额增量里混着普通投资者申赎，无法100%归因国家队，结果为**上限估算**；
- 仅反映通过ETF的间接持仓，不是国家队全部持仓；
- 累计值依赖快照连续性，中间断天会导致累计偏差。
"""

from __future__ import annotations

from typing import Any

from money.national_team import service, store, universe


def fund_positions(date: str | None = None, codes: list[str] | None = None) -> dict[str, Any]:
    """各基金（ETF）层面的持仓推算。

    返回：
      - items: 每只ETF的昨日/今日份额、今日净变化、今日市值、累计推算持仓
      - summary: 全部ETF汇总
      - by_sector: 按板块聚合
    """
    target_date = (date or "").strip()
    report = service.report(refresh=False, date=target_date or None)
    items_by_code = {it["code"]: it for it in report.get("items", [])}

    if codes is None:
        codes = [m["code"] for m in universe.all_metas()]

    # 累计：遍历所有历史快照，对每只ETF计算相邻日期的份额差分 × 净值，累加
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
                chg = shares - prev_shares[code]
                cumulative[code] += chg * nav
            prev_shares[code] = shares

    items: list[dict[str, Any]] = []
    for code in codes:
        it = items_by_code.get(code, {})
        meta = universe.by_code(code)
        cum = cumulative.get(code, 0.0)
        curr_mv = it.get("market_value")
        est_today = it.get("est_net_buy") or 0.0
        items.append(
            {
                "code": code,
                "name": it.get("name") or (meta["name"] if meta else ""),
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
        )

    # 全部汇总
    total_today = sum((i.get("est_net_buy_today") or 0) for i in items)
    total_cum = sum(i.get("cumulative_net_buy") or 0 for i in items)
    total_mv = sum((i.get("curr_market_value") or 0) for i in items)

    summary: dict[str, Any] = {
        "etf_count": len(items),
        "today_net_buy": round(total_today, 2),
        "today_net_buy_yi": round(total_today / 1e8, 2),
        "cumulative_net_buy": round(total_cum, 2),
        "cumulative_net_buy_yi": round(total_cum / 1e8, 2),
        "total_market_value": round(total_mv, 2),
        "total_market_value_yi": round(total_mv / 1e8, 2),
    }

    # 按板块聚合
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
        "summary": summary,
        "by_sector": by_sector,
        "items": items,
        "note": "累计推算持仓 = 从首个快照开始，每日份额差分 × 净值累加；假设份额增量全部归因国家队，实际为上限估算，非官方持仓。",
    }
