"""个股大宗交易：东财 ``RPT_DATA_BLOCKTRADE``。

按成交记录给出交易日、成交价、折溢价、成交量/额、买卖营业部等，
并汇总笔数、总成交额、溢价/折价笔数，供前端表格与统计展示。

    python -m company.statistics.blocktrade 600519
    python -m company.statistics.blocktrade 600519 --limit 20 --json
"""

from __future__ import annotations

import logging
import time
from typing import Any

from core.cache import TtlCache
from core.codes import normalize_code
from core.fmt import fmt_price, fmt_shares, fmt_yi_wan, to_float
from core.http import get_json

logger = logging.getLogger(__name__)

_API = "https://datacenter-web.eastmoney.com/api/data/v1/get"
_REPORT = "RPT_DATA_BLOCKTRADE"
_HEADERS = {"Referer": "https://data.eastmoney.com/"}
_CACHE_TTL = 10 * 60
_PAGE_SIZE = 500
_MAX_PAGES = 12
_DEFAULT_LIMIT = 500


_cache = TtlCache(_CACHE_TTL)


def _date(value: Any) -> str:
    text = str(value or "").strip()
    return text[:10] if len(text) >= 10 else text


def _fmt_signed_pct(value: Any) -> str:
    """折溢价率：接口是小数（0.02 = +2%），转成带符号百分比字符串。"""
    number = to_float(value)
    if number is None:
        return ""
    sign = "+" if number > 0 else ""
    return f"{sign}{number * 100:.2f}%"


def _dc_page(code: str, *, page: int = 1, page_size: int = _PAGE_SIZE) -> dict[str, Any]:
    payload = get_json(
        _API,
        params={
            "sortColumns": "TRADE_DATE",
            "sortTypes": "-1",
            "pageSize": str(page_size),
            "pageNumber": str(page),
            "reportName": _REPORT,
            "columns": "ALL",
            "filter": f'(SECURITY_CODE="{code}")',
            "source": "WEB",
            "client": "WEB",
        },
        headers=_HEADERS,
        timeout=(6, 25),
        retries=1,
    )
    if not isinstance(payload, dict) or not payload.get("success"):
        message = str((payload or {}).get("message") or "东财大宗交易接口失败")
        raise RuntimeError(message)
    result = payload.get("result")
    if not isinstance(result, dict):
        raise RuntimeError("东财大宗交易返回格式异常")
    return result


def _parse_row(row: dict[str, Any]) -> dict[str, Any] | None:
    if not isinstance(row, dict):
        return None
    day = _date(row.get("TRADE_DATE"))
    price = to_float(row.get("DEAL_PRICE"))
    amount = to_float(row.get("DEAL_AMT"))
    volume = to_float(row.get("DEAL_VOLUME"))
    if not day or (price is None and amount is None):
        return None
    premium = to_float(row.get("PREMIUM_RATIO"))
    return {
        "time": day,
        "price": price,
        "price_fmt": fmt_price(price),
        "close": to_float(row.get("CLOSE_PRICE")),
        "premium": premium,
        "premium_fmt": _fmt_signed_pct(premium),
        "volume": volume,
        "volume_fmt": fmt_shares(volume),
        "amount": amount,
        "amount_fmt": fmt_yi_wan(amount),
        "buyer": str(row.get("BUYER_NAME") or "").strip(),
        "seller": str(row.get("SELLER_NAME") or "").strip(),
        "turnover_rate": to_float(row.get("TURNOVER_RATE")),
        "change_rate": to_float(row.get("CHANGE_RATE")),
    }


def _summarize(items: list[dict[str, Any]]) -> dict[str, Any]:
    total_amount = sum(item["amount"] for item in items if item.get("amount") is not None)
    total_volume = sum(item["volume"] for item in items if item.get("volume") is not None)
    premiums = [item["premium"] for item in items if item.get("premium") is not None]
    premium_count = sum(1 for p in premiums if p > 0)
    discount_count = sum(1 for p in premiums if p < 0)
    flat_count = sum(1 for p in premiums if p == 0)
    avg_premium = sum(premiums) / len(premiums) if premiums else None
    days = sorted({item["time"] for item in items})
    return {
        "count": len(items),
        "total_amount": total_amount,
        "total_amount_fmt": fmt_yi_wan(total_amount),
        "total_volume": total_volume,
        "total_volume_fmt": fmt_shares(total_volume),
        "premium_count": premium_count,
        "discount_count": discount_count,
        "flat_count": flat_count,
        "avg_premium": avg_premium,
        "avg_premium_fmt": _fmt_signed_pct(avg_premium),
        "trade_days": len(days),
        "first_day": days[0] if days else "",
        "last_day": days[-1] if days else "",
    }


def fetch_block_trade(
    code: str,
    *,
    limit: int = _DEFAULT_LIMIT,
    force: bool = False,
) -> dict[str, Any]:
    """拉取一家公司的大宗交易记录（时间升序）与汇总。"""
    code = normalize_code(code)
    if not code:
        raise ValueError("缺少股票代码")

    cap = max(1, min(int(limit or _DEFAULT_LIMIT), _PAGE_SIZE * _MAX_PAGES))
    cache_key = f"block_trade:{code}:{cap}"
    if not force:
        cached = _cache.get(cache_key)
        if cached:
            return dict(cached)

    raw_rows: list[dict[str, Any]] = []
    name = ""
    pages = 1
    page = 1
    last_exc: Exception | None = None

    while page <= pages and page <= _MAX_PAGES and len(raw_rows) < cap:
        try:
            result = _dc_page(code, page=page, page_size=min(_PAGE_SIZE, cap))
        except Exception as exc:  # noqa: BLE001
            last_exc = exc
            logger.info("block trade skip %s page %s: %s", code, page, exc)
            break
        if page == 1:
            try:
                pages = max(1, int(result.get("pages") or 1))
            except (TypeError, ValueError):
                pages = 1
        data = result.get("data") or []
        if not data:
            break
        if not name and isinstance(data[0], dict):
            name = str(data[0].get("SECURITY_NAME_ABBR") or "").strip()
        raw_rows.extend(row for row in data if isinstance(row, dict))
        page += 1

    if not raw_rows and last_exc:
        raise last_exc

    items: list[dict[str, Any]] = []
    seen: set[tuple[str, str, str, str]] = set()
    # 接口按 TRADE_DATE 降序；表格/图要升序。同日多笔用「日期+价+量+买方」去重。
    for row in reversed(raw_rows):
        parsed = _parse_row(row)
        if not parsed:
            continue
        key = (parsed["time"], parsed["price_fmt"], parsed["volume_fmt"], parsed["buyer"])
        if key in seen:
            continue
        seen.add(key)
        items.append(parsed)

    if len(items) > cap:
        items = items[-cap:]

    summary = _summarize(items)
    latest = items[-1] if items else None
    payload = {
        "updated_at": time.strftime("%Y-%m-%d %H:%M:%S"),
        "code": code,
        "name": name,
        "label": "大宗交易",
        "source": "eastmoney" if items else "",
        "count": len(items),
        "summary": summary,
        "latest": latest,
        "items": items,
    }
    _cache.put(cache_key, payload)
    return payload
