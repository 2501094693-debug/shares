"""涨跌停日池 → 申万一/二/三级炒作 / 退潮聚合（纯函数）。

炒作：该行业当日涨停家数 ≥ 1。
退潮：该行业当日跌停家数 ≥ 1。
同一行业可同时出现在两侧。
"""

from __future__ import annotations

from typing import Any

UNCLASSIFIED = "未分类"
_LEVELS = ("l1", "l2", "l3")
_NAME_KEYS = {"l1": "l1_name", "l2": "l2_name", "l3": "l3_name"}


def _board(row: dict[str, Any]) -> int:
    try:
        value = int(row.get("board_count") or 0)
    except (TypeError, ValueError):
        return 0
    return value if value > 0 else 0


def _ratio(count: int, total: int) -> float | None:
    if total <= 0:
        return None
    return round(count / total, 6)


def _industry_key(row: dict[str, Any], level: str) -> tuple[str, str]:
    name = str(row.get(_NAME_KEYS[level]) or "").strip()
    if not name:
        return UNCLASSIFIED, ""
    code = ""
    if level == "l3":
        code = str(row.get("l3_code") or "").strip()
    return name, code


def _empty_bucket(name: str, code: str, level: str, total: int) -> dict[str, Any]:
    return {
        "level": level,
        "name": name,
        "code": code,
        "up_count": 0,
        "down_count": 0,
        "total": total,
        "up_ratio": _ratio(0, total),
        "down_ratio": _ratio(0, total),
        "max_board": 0,
    }


def _lookup_total(
    totals: dict[str, dict[str, int]], level: str, name: str, code: str
) -> int:
    if name == UNCLASSIFIED:
        return 0
    level_map = totals.get(level) or {}
    if level == "l3" and code:
        hit = level_map.get(f"code:{code}")
        if hit is not None:
            return int(hit)
    return int(level_map.get(name) or 0)


def _accumulate(
    buckets: dict[str, dict[str, Any]],
    rows: list[dict[str, Any]],
    *,
    level: str,
    side: str,
    totals: dict[str, dict[str, int]],
) -> None:
    for row in rows:
        name, code = _industry_key(row, level)
        key = f"{name}\0{code}" if level == "l3" else name
        bucket = buckets.get(key)
        if bucket is None:
            total = _lookup_total(totals, level, name, code)
            bucket = _empty_bucket(name, code, level, total)
            buckets[key] = bucket
        if side == "up":
            bucket["up_count"] += 1
            board = _board(row)
            if board > int(bucket["max_board"] or 0):
                bucket["max_board"] = board
        else:
            bucket["down_count"] += 1


def _finalize_rows(
    buckets: dict[str, dict[str, Any]], *, side: str
) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for bucket in buckets.values():
        up = int(bucket["up_count"])
        down = int(bucket["down_count"])
        if side == "up" and up <= 0:
            continue
        if side == "down" and down <= 0:
            continue
        total = int(bucket["total"] or 0)
        row = dict(bucket)
        row["up_ratio"] = _ratio(up, total)
        row["down_ratio"] = _ratio(down, total)
        rows.append(row)

    if side == "up":

        def sort_key(item: dict[str, Any]) -> tuple:
            total = int(item["total"] or 0)
            up = int(item["up_count"])
            ratio = (up / total) if total > 0 else -1.0
            return (-up, -ratio, -int(item.get("max_board") or 0), str(item.get("name") or ""))

    else:

        def sort_key(item: dict[str, Any]) -> tuple:
            total = int(item["total"] or 0)
            down = int(item["down_count"])
            ratio = (down / total) if total > 0 else -1.0
            return (-down, -ratio, str(item.get("name") or ""))

    rows.sort(key=sort_key)
    return rows


def _aggregate_level(
    limit_up: list[dict[str, Any]],
    limit_down: list[dict[str, Any]],
    totals: dict[str, dict[str, int]],
    level: str,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    buckets: dict[str, dict[str, Any]] = {}
    _accumulate(buckets, limit_up, level=level, side="up", totals=totals)
    _accumulate(buckets, limit_down, level=level, side="down", totals=totals)
    return (
        _finalize_rows(buckets, side="up"),
        _finalize_rows(buckets, side="down"),
    )


def _is_strong_up(row: dict[str, Any]) -> bool:
    return _board(row) >= 2


def _stock_card(row: dict[str, Any], *, board: bool = False) -> dict[str, Any]:
    card = {
        "code": str(row.get("code") or "").strip(),
        "name": str(row.get("name") or "").strip(),
        "change_pct": row.get("change_pct"),
        "amount": row.get("amount"),
        "reason_type": str(row.get("reason_type") or "").strip(),
        "l1_name": str(row.get("l1_name") or "").strip(),
        "l2_name": str(row.get("l2_name") or "").strip(),
        "l3_name": str(row.get("l3_name") or "").strip(),
        "l3_code": str(row.get("l3_code") or "").strip(),
    }
    if board:
        card["high_days"] = str(row.get("high_days") or "").strip()
        card["board_count"] = _board(row)
        card["first_seal"] = str(row.get("first_seal") or "").strip()
    return card


def _strong_up_stocks(limit_up: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """炒作强势：连板 ≥ 2。"""
    out = [_stock_card(row, board=True) for row in limit_up if _is_strong_up(row)]
    out.sort(
        key=lambda r: (
            -int(r.get("board_count") or 0),
            str(r.get("high_days") or ""),
            str(r.get("first_seal") or "99"),
            str(r.get("code") or ""),
        )
    )
    return out


def _amount(row: dict[str, Any]) -> float:
    try:
        value = float(row.get("amount"))
    except (TypeError, ValueError):
        return float("-inf")
    return value if value == value else float("-inf")  # NaN → -inf


def _change_pct(row: dict[str, Any]) -> float:
    try:
        value = float(row.get("change_pct"))
    except (TypeError, ValueError):
        return 0.0
    return value if value == value else 0.0


def _strong_down_stocks(limit_down: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """退潮强势：跌停股按成交额降序，无额则按跌幅（更负优先）。"""
    out = [_stock_card(row) for row in limit_down if str(row.get("code") or "").strip()]
    out.sort(
        key=lambda r: (
            -_amount(r),
            _change_pct(r),
            str(r.get("code") or ""),
        )
    )
    return out


def build_industry_totals(stocks: list[dict[str, Any]]) -> dict[str, dict[str, int]]:
    """从全市场索引统计 L1/L2/L3 家数。

    L3 同时按名称与 ``code:{l3_code}`` 计数，便于精确命中。
    """
    l1: dict[str, int] = {}
    l2: dict[str, int] = {}
    l3: dict[str, int] = {}
    for stock in stocks:
        n1 = str(stock.get("l1_name") or "").strip()
        n2 = str(stock.get("l2_name") or "").strip()
        n3 = str(stock.get("l3_name") or "").strip()
        c3 = str(stock.get("l3_code") or "").strip()
        if n1:
            l1[n1] = l1.get(n1, 0) + 1
        if n2:
            l2[n2] = l2.get(n2, 0) + 1
        if n3:
            l3[n3] = l3.get(n3, 0) + 1
        if c3:
            l3[f"code:{c3}"] = l3.get(f"code:{c3}", 0) + 1
    return {"l1": l1, "l2": l2, "l3": l3}


def aggregate_day(
    day: dict[str, Any],
    totals: dict[str, dict[str, int]] | None = None,
) -> dict[str, Any]:
    """单日涨跌停 → 炒作 / 退潮行业榜 + 强势连板个股。"""
    limit_up = [row for row in (day.get("limit_up") or []) if isinstance(row, dict)]
    limit_down = [row for row in (day.get("limit_down") or []) if isinstance(row, dict)]
    industry_totals = totals or {"l1": {}, "l2": {}, "l3": {}}

    speculation: dict[str, Any] = {}
    fade: dict[str, Any] = {}
    for level in _LEVELS:
        up_rows, down_rows = _aggregate_level(
            limit_up, limit_down, industry_totals, level
        )
        speculation[level] = up_rows
        fade[level] = down_rows

    strong_up = _strong_up_stocks(limit_up)
    strong_down = _strong_down_stocks(limit_down)
    speculation["strong"] = strong_up
    fade["strong"] = strong_down

    return {
        "date": str(day.get("date") or ""),
        "date_raw": str(day.get("date_raw") or ""),
        "limit_up_count": int(day.get("limit_up_count") or len(limit_up)),
        "limit_down_count": int(day.get("limit_down_count") or len(limit_down)),
        "speculation": speculation,
        "fade": fade,
        # 兼容旧前端：顶层 strong = 炒作强势
        "strong": strong_up,
        # 右侧明细：按行业过滤用（已挂申万字段）
        "limit_up": [_stock_card(row, board=True) for row in limit_up],
        "limit_down": [_stock_card(row) for row in limit_down],
    }
