"""同花顺涨停聚焦：按交易日拉涨停池 / 跌停池。

接口约保留近一年；``date`` 超出窗口时返回 ``status_code=-1``。
"""

from __future__ import annotations

import re
import time
from datetime import datetime, timedelta, timezone
from typing import Any

from core.fmt import to_float
from core.http import get_json

_BASE = "https://data.10jqka.com.cn/dataapi/limit_up"
_HEADERS = {
    "Referer": "https://data.10jqka.com.cn/datacenterph/limitup/limtupInfo.html",
    "Accept": "application/json, text/plain, */*",
}
_PAGE_SIZE = 200
_CN_TZ = timezone(timedelta(hours=8))

# 涨停池 / 连板池常用字段 ID（页面照抄）
_UP_FIELD = (
    "199112,10,9001,330323,330324,330325,9002,330329,"
    "133971,133970,1968584,3475914,9003,9004"
)
_DOWN_FIELD = "199112,10,48,1968584,19,3475914,9003,9004,9001,9002"
_FILTER = "HS,GEM2STAR"

_BOARD_RE = re.compile(r"(\d+)\s*连?板")
_BOARD_DAYS_RE = re.compile(r"(\d+)\s*天\s*(\d+)\s*板")


class ThsDateError(ValueError):
    """同花顺拒绝该交易日（通常超出约一年窗口）。"""


def _ymd(date: str | None = None) -> str:
    text = str(date or "").strip().replace("-", "")
    if len(text) == 8 and text.isdigit():
        return text
    return datetime.now(_CN_TZ).strftime("%Y%m%d")


def _name(value: Any) -> str:
    return "".join(str(value or "").split())


def _fmt_unix(value: Any) -> str:
    if value is None or value == "":
        return ""
    try:
        ts = int(value)
    except (TypeError, ValueError):
        return str(value).strip()
    if ts <= 0:
        return ""
    return datetime.fromtimestamp(ts, _CN_TZ).strftime("%H:%M:%S")


def _board_count(item: dict[str, Any]) -> int:
    raw = item.get("high_days_value")
    if raw is not None:
        try:
            number = int(raw)
        except (TypeError, ValueError):
            number = 0
        if number > 0:
            return max(number >> 16, 1)

    text = str(item.get("high_days") or "").strip()
    if not text:
        return 1
    if "首板" in text:
        return 1
    matched = _BOARD_DAYS_RE.search(text)
    if matched:
        return max(int(matched.group(2)), 1)
    matched = _BOARD_RE.search(text)
    if matched:
        return max(int(matched.group(1)), 1)
    return 1


def _fetch_pool(endpoint: str, date: str, field: str, order_field: str) -> list[dict[str, Any]]:
    page = 1
    out: list[dict[str, Any]] = []
    total = None
    while True:
        payload = get_json(
            f"{_BASE}/{endpoint}",
            params={
                "page": str(page),
                "limit": str(_PAGE_SIZE),
                "field": field,
                "filter": _FILTER,
                "order_field": order_field,
                "order_type": "0",
                "date": date,
                "_": str(int(time.time() * 1000)),
            },
            headers=_HEADERS,
            timeout=(5, 15),
            retries=2,
        )
        if not isinstance(payload, dict):
            break
        status = payload.get("status_code")
        if status not in (0, "0", None):
            msg = str(payload.get("status_msg") or payload.get("msg") or status)
            lower = msg.lower()
            if "date" in lower or "参数不合法" in msg:
                raise ThsDateError(f"{date}: {msg}")
            raise RuntimeError(f"同花顺 {endpoint} 失败: {msg}")

        data = payload.get("data") or {}
        if not isinstance(data, dict):
            break
        info = data.get("info") or []
        if isinstance(info, dict):
            info = list(info.values())
        rows = [item for item in info if isinstance(item, dict)]
        out.extend(rows)

        page_meta = data.get("page") if isinstance(data.get("page"), dict) else {}
        if total is None:
            total = int(to_float(page_meta.get("total")) or 0)
        pages = int(to_float(page_meta.get("count")) or 0)
        done = (
            not rows
            or len(rows) < _PAGE_SIZE
            or (total > 0 and len(out) >= total)
            or (pages > 0 and page >= pages)
        )
        if done:
            break
        page += 1
        if page > 20:
            break
    return out


def _base_row(item: dict[str, Any]) -> dict[str, Any]:
    return {
        "code": str(item.get("code") or "").strip(),
        "name": _name(item.get("name")),
        "market": item.get("market_id"),
        "price": to_float(item.get("latest")),
        "change_pct": to_float(item.get("change_rate")),
        "amount": to_float(item.get("turnover")),
        "float_mv": to_float(item.get("currency_value")),
        "market_cap": to_float(item.get("currency_value")),
        "turnover": to_float(item.get("turnover_rate")),
        "market_type": str(item.get("market_type") or "").strip(),
        "change_tag": str(item.get("change_tag") or "").strip(),
    }


def _parse_limit_up(item: dict[str, Any]) -> dict[str, Any] | None:
    row = _base_row(item)
    if not row["code"]:
        return None
    board = _board_count(item)
    open_num = int(to_float(item.get("open_num")) or 0)
    row.update(
        {
            "board_count": board,
            "first_seal": _fmt_unix(item.get("first_limit_up_time")),
            "last_seal": _fmt_unix(item.get("last_limit_up_time")),
            "seal_fund": to_float(item.get("order_amount")),
            "break_count": open_num,
            "stat_days": board,
            "stat_count": board,
            "high_days": str(item.get("high_days") or "").strip(),
            "reason_type": str(item.get("reason_type") or "").strip(),
            "limit_up_type": str(item.get("limit_up_type") or "").strip(),
            "seal_rate": to_float(item.get("limit_up_suc_rate")),
            "is_again": int(to_float(item.get("is_again_limit")) or 0),
            "order_volume": to_float(item.get("order_volume")),
        }
    )
    return row


def _parse_limit_down(item: dict[str, Any]) -> dict[str, Any] | None:
    row = _base_row(item)
    if not row["code"]:
        return None
    open_num = int(to_float(item.get("open_num")) or 0)
    row.update(
        {
            "down_days": 0,
            "open_count": open_num,
            "first_seal": _fmt_unix(item.get("first_limit_up_time")),
            "last_seal": _fmt_unix(item.get("last_limit_up_time")),
            "seal_fund": to_float(item.get("order_amount")),
            "break_count": open_num,
            "board_amount": to_float(item.get("order_amount")),
            "pe": None,
            "reason_type": str(item.get("reason_type") or "").strip(),
        }
    )
    return row


def fetch_limit_up(date: str | None = None) -> list[dict[str, Any]]:
    """某日涨停名单，按连板数、首次封板时间排序。"""
    date = _ymd(date)
    rows = [
        _parse_limit_up(item)
        for item in _fetch_pool("limit_up_pool", date, _UP_FIELD, "330324")
    ]
    out = [row for row in rows if row]
    out.sort(key=lambda r: (-r["board_count"], r["first_seal"] or "99"))
    return out


def fetch_limit_down(date: str | None = None) -> list[dict[str, Any]]:
    """某日跌停名单，按跌幅排序（同花顺未提供连续跌停天数）。"""
    date = _ymd(date)
    rows = [
        _parse_limit_down(item)
        for item in _fetch_pool("lower_limit_pool", date, _DOWN_FIELD, "199112")
    ]
    out = [row for row in rows if row]
    out.sort(
        key=lambda r: (
            r.get("change_pct") if r.get("change_pct") is not None else 0
        )
    )
    return out


def fetch_day_pools(date: str | None = None) -> dict[str, Any]:
    """某日涨停池 + 跌停池。"""
    date = _ymd(date)
    limit_up = fetch_limit_up(date)
    limit_down = fetch_limit_down(date)
    return {
        "date": f"{date[:4]}-{date[4:6]}-{date[6:8]}",
        "date_raw": date,
        "limit_up_count": len(limit_up),
        "limit_down_count": len(limit_down),
        "limit_up": limit_up,
        "limit_down": limit_down,
        "source": "ths",
    }
