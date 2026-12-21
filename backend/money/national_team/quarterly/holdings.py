"""国家队季报持仓穿透：扫描十大股东，统计累计持仓。

国家队不披露每日持仓，只能通过季报「十大股东 / 十大流通股东」推断。本模块对
一个股票池逐只拉取股东列表，用 :mod:`money.national_team.quarterly.entities` 匹配
国家队系机构，再按报告期 / 实体聚合出"累计持仓市值、持仓只数、环比增减"。

局限（务必知悉）：
- 只能看到**前十大**股东里的国家队；若持仓未进前十则看不到，会低估；
- 只有**季度快照**，滞后披露，不是日频；
- 证金透过资管专户、转融通等形成的持仓，户名各异，可能部分漏识别。
"""

from __future__ import annotations

from typing import Any

from company.statistics.holdings.holders import fetch_top_holders

from money.national_team.quarterly.entities import ENTITY_LABELS, classify_holder


def _match(code: str, stock_name: str, items: list[dict[str, Any]], date: str) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for it in items:
        entity = classify_holder(it.get("name"))
        if not entity:
            continue
        mv = it.get("market_value")
        out.append(
            {
                "code": code,
                "stock_name": stock_name,
                "holder_name": it.get("name"),
                "entity": entity,
                "entity_label": ENTITY_LABELS.get(entity, entity),
                "shares": it.get("shares"),
                "ratio": it.get("ratio"),
                "market_value": mv,
                "market_value_yi": round(mv / 1e8, 4) if mv is not None else None,
                "change": it.get("change"),            # 相对上一报告期的持股增减（股）
                "change_ratio": it.get("change_ratio"),
                "holder_type": it.get("holder_type"),
                "is_org": it.get("is_org"),
                "report_date": date or it.get("report_date"),
            }
        )
    return out


def scan_stock(code: str, scope: str = "free", force: bool = False) -> list[dict[str, Any]]:
    """扫描单只股票最新报告期的国家队持仓记录。"""
    payload = fetch_top_holders(code, scope=scope, force=force)
    stock_name = payload.get("name") or ""
    date = payload.get("report_date") or ""
    items = payload.get("items") or []
    return _match(code, stock_name, items, date)


def scan_pool(
    codes: list[str],
    *,
    scope: str = "free",
    force: bool = False,
) -> dict[str, Any]:
    """扫描一个股票池，返回匹配记录 + 聚合后的累计持仓。

    说明：逐只串行拉取东财，股票池越大越慢，建议一次几十~几百只。
    """
    rows: list[dict[str, Any]] = []
    failed: list[str] = []
    for code in codes:
        code = (code or "").strip()
        if not code:
            continue
        try:
            rows.extend(scan_stock(code, scope=scope, force=force))
        except Exception:  # noqa: BLE001
            failed.append(code)
    return {
        "scope": scope,
        "scanned": len([c for c in codes if (c or "").strip()]),
        "failed": failed,
        **aggregate(rows),
    }


def aggregate(rows: list[dict[str, Any]]) -> dict[str, Any]:
    """按 (报告期, 实体) 聚合累计持仓，并附个股明细。"""
    buckets: dict[tuple[str, str], dict[str, Any]] = {}
    by_code: dict[str, list[dict[str, Any]]] = {}

    for r in rows:
        key = (r.get("report_date") or "", r.get("entity") or "")
        b = buckets.setdefault(
            key,
            {
                "report_date": key[0],
                "entity": key[1],
                "entity_label": r.get("entity_label"),
                "hold_count": 0,
                "total_shares": 0.0,
                "total_market_value": 0.0,
                "net_change_shares": 0.0,
                "stocks": [],
            },
        )
        b["hold_count"] += 1
        if r.get("shares") is not None:
            b["total_shares"] += r["shares"]
        if r.get("market_value") is not None:
            b["total_market_value"] += r["market_value"]
        if r.get("change") is not None:
            b["net_change_shares"] += r["change"]
        b["stocks"].append(
            {
                "code": r["code"],
                "stock_name": r.get("stock_name"),
                "shares": r.get("shares"),
                "ratio": r.get("ratio"),
                "market_value_yi": r.get("market_value_yi"),
                "change": r.get("change"),
            }
        )
        by_code.setdefault(r["code"], []).append(r)

    summary: list[dict[str, Any]] = []
    for b in buckets.values():
        summary.append(
            {
                "report_date": b["report_date"],
                "entity": b["entity"],
                "entity_label": b["entity_label"],
                "hold_count": b["hold_count"],
                "total_shares": round(b["total_shares"], 2),
                "total_market_value": round(b["total_market_value"], 2),
                "total_market_value_yi": round(b["total_market_value"] / 1e8, 2),
                "net_change_shares": round(b["net_change_shares"], 2),
                "stocks": sorted(b["stocks"], key=lambda x: -(x.get("market_value_yi") or 0)),
            }
        )

    # 高市值实体、新报告期在前
    summary.sort(key=lambda x: (x["report_date"] or "", -(x["total_market_value_yi"] or 0)))

    return {
        "matched": len(rows),
        "summary": summary,
        "by_code": by_code,
        "rows": rows,
    }
