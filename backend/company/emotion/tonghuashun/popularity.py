"""同花顺个股人气排名（市场关注排名 / 人气排行）历史与快照。

对应同花顺 APP「简况(F10) → 市场观点 → 人气排行」那条近一月曲线，以及
F10 概览里的「市场关注排名 / 行业关注排名」。数据全部来自
``basic.10jqka.com.cn`` 移动 APP 的 ``mapp`` JSON，需带 F10 页 Referer。

接口（均为 GET，返回 ``{status_code, status_msg, data}``，status_code=0 成功，
-2 表示「interface not found」）：

- ``/mapp/{code}/a_focus_month_rank_change.json``          近一月市场人气排名每日序列
- ``/mapp/{code}/a_focus_industry_month_rank_change.json``  行业口径同上
- ``/mapp/{code}/a_stock_foucs.json``                        当前排名快照
- ``/mapp/{code}/a_focus_rank.json``                         人气排行榜首屏（前 10）
- ``/mapp/api/kql/?primary={code}&page={n}&tpl=a_focus_rank`` 人气排行榜翻页

历史口径固定为「近一月」，无日期参数。
"""

from __future__ import annotations

import json
import logging
from typing import Any

from core.codes import normalize_code, safe_str
from core.http import browser_get

from company.emotion.tonghuashun._common import (
    CHANNEL_POPULARITY,
    SOURCE,
    cli_print,
    empty_pack,
    resolve_keyword,
    to_int,
)

logger = logging.getLogger(__name__)

F10_HOST = "https://basic.10jqka.com.cn"

HISTORY_API = f"{F10_HOST}/mapp/{{code}}/a_focus_month_rank_change.json"
HISTORY_INDUSTRY_API = f"{F10_HOST}/mapp/{{code}}/a_focus_industry_month_rank_change.json"
SNAPSHOT_API = f"{F10_HOST}/mapp/{{code}}/a_stock_foucs.json"
BOARD_API = f"{F10_HOST}/mapp/{{code}}/a_focus_rank.json"
BOARD_PAGE_API = (
    f"{F10_HOST}/mapp/api/kql/?primary={{code}}&page={{page}}&tpl=a_focus_rank"
)


def page_url(code: str = "") -> str:
    stock = normalize_code(code) or safe_str(code)
    return f"{F10_HOST}/{stock}/" if stock else F10_HOST


def _headers(code: str) -> dict[str, str]:
    return {
        "Referer": page_url(code),
        "Accept": "application/json, text/javascript, */*",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        "X-Requested-With": "XMLHttpRequest",
    }


def _get_data(url: str, code: str, *, timeout: int = 20) -> Any:
    """请求 mapp JSON，返回 ``data``（可能是 list 或 dict）。"""
    resp = browser_get(url, headers=_headers(code), timeout=timeout)
    resp.raise_for_status()
    text = resp.content.decode("utf-8", "replace")
    payload = json.loads(text) if text.strip() else {}
    if not isinstance(payload, dict):
        return {}
    status = payload.get("status_code")
    if status not in (0, "0", None):
        msg = safe_str(payload.get("status_msg")) or f"status_code={status}"
        raise RuntimeError(msg)
    return payload.get("data")


def _fmt_date(raw: Any) -> str:
    """``20261218`` → ``2026-12-18``。"""
    text = safe_str(raw)
    if len(text) == 8 and text.isdigit():
        return f"{text[:4]}-{text[4:6]}-{text[6:8]}"
    return text


def _history_items(raw: Any) -> list[dict[str, Any]]:
    """每日序列 → ``{date, rank, total, change}``（保持接口原始倒序，最新在前）。"""
    rows = raw if isinstance(raw, list) else []
    out: list[dict[str, Any]] = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        out.append(
            {
                "date": _fmt_date(row.get("date")),
                "rank": to_int(row.get("rank")),
                "total": to_int(row.get("stock_num")),
                "change": to_int(row.get("rank_change")),
            }
        )
    return out


def query_history(code: str, *, industry: bool = False, timeout: int = 20) -> list[dict[str, Any]]:
    """近一月人气排名每日序列（最新在前）。``industry=True`` 取行业内口径。"""
    stock = normalize_code(code) or safe_str(code)
    if not stock:
        return []
    url = (HISTORY_INDUSTRY_API if industry else HISTORY_API).format(code=stock)
    return _history_items(_get_data(url, stock, timeout=timeout))


def query_snapshot(code: str, *, timeout: int = 20) -> dict[str, Any]:
    """当前排名快照：``{all_rank, all_num, industry_rank, industry_num}``。"""
    stock = normalize_code(code) or safe_str(code)
    if not stock:
        return {}
    data = _get_data(SNAPSHOT_API.format(code=stock), stock, timeout=timeout)
    if not isinstance(data, dict):
        return {}
    return {
        "all_rank": to_int(data.get("all_rank")),
        "all_num": to_int(data.get("all_num")),
        "industry_rank": to_int(data.get("industry_rank")),
        "industry_num": to_int(data.get("industry_num")),
    }


def query_board(code: str, *, page: int = 1, timeout: int = 20) -> list[dict[str, Any]]:
    """人气排行榜（前 N 名，每页 10 条）：``{code, name, rank, change, price, pct, market_value}``。"""
    stock = normalize_code(code) or safe_str(code)
    if not stock:
        return []
    if int(page) <= 1:
        url = BOARD_API.format(code=stock)
    else:
        url = BOARD_PAGE_API.format(code=stock, page=int(page))
    data = _get_data(url, stock, timeout=timeout)
    rows = data.get("rank") if isinstance(data, dict) else None
    out: list[dict[str, Any]] = []
    for row in rows or []:
        if not isinstance(row, dict):
            continue
        out.append(
            {
                "code": safe_str(row.get("stock_code")),
                "name": safe_str(row.get("stock_name")),
                "rank": to_int(row.get("rank")),
                "change": to_int(row.get("rank_change")),
                "price": safe_str(row.get("now_price")),
                "pct": safe_str(row.get("quote_change")),
                "market_value": safe_str(row.get("market_value")),
            }
        )
    return out


def fetch_popularity(
    code_or_name: str,
    *,
    industry: bool = False,
    with_board: bool = False,
    board_page: int = 1,
    name: str = "",
    timeout: int = 20,
) -> dict[str, Any]:
    """个股一次拉齐：近一月人气排名历史 + 当前排名快照（可选人气榜）。

    ``items`` 为最新在前的人工标准化序列 ``{date, rank, total, change}``，
    与截图曲线一一对应；``rank/rank_total/rank_change`` 取最新一日，
    ``industry_rank/industry_total`` 来自快照接口。
    """
    resolved = resolve_keyword(code_or_name)
    code = resolved["code"] or normalize_code(code_or_name)
    name = name or resolved["name"]
    page = page_url(code)
    if not code:
        return empty_pack(channel=CHANNEL_POPULARITY, error="缺少股票代码", page=page)

    errors: list[str] = []

    history: list[dict[str, Any]] = []
    try:
        history = query_history(code, industry=industry, timeout=timeout)
    except Exception as exc:  # noqa: BLE001
        logger.warning("同花顺人气历史失败 %s: %s", code, exc)
        errors.append(f"人气历史失败：{exc}")

    snapshot: dict[str, Any] = {}
    try:
        snapshot = query_snapshot(code, timeout=timeout)
    except Exception as exc:  # noqa: BLE001
        logger.warning("同花顺排名快照失败 %s: %s", code, exc)
        errors.append(f"排名快照失败：{exc}")

    latest = history[0] if history else None
    pack: dict[str, Any] = {
        "code": code,
        "name": name,
        "keyword": resolved["keyword"],
        "source": SOURCE,
        "channel": CHANNEL_POPULARITY,
        "industry_scope": bool(industry),
        "count": len(history),
        "total": len(history),
        "items": history,
        "latest": latest,
        "rank": latest["rank"] if latest else to_int(snapshot.get("all_rank")),
        "rank_total": latest["total"] if latest else to_int(snapshot.get("all_num")),
        "rank_change": latest["change"] if latest else None,
        "industry_rank": to_int(snapshot.get("industry_rank")),
        "industry_total": to_int(snapshot.get("industry_num")),
        "page": page,
    }

    if with_board:
        try:
            pack["board"] = query_board(code, page=board_page, timeout=timeout)
        except Exception as exc:  # noqa: BLE001
            logger.warning("同花顺人气榜失败 %s: %s", code, exc)
            errors.append(f"人气榜失败：{exc}")

    if errors:
        pack["error"] = "；".join(errors)
    return pack


def print_popularity(pack: dict[str, Any], limit: int = 10, as_json: bool = False) -> None:
    """人气排名结果打印（CLI 与 --json 共用）。"""
    if as_json:
        payload = dict(pack)
        if limit > 0:
            payload["items"] = (pack.get("items") or [])[:limit]
        cli_print(json.dumps(payload, ensure_ascii=False, indent=2))
        return
    bits = " ".join(p for p in (safe_str(pack.get("code")), safe_str(pack.get("name"))) if p)
    cli_print(
        f"{bits}  人气排名 {pack.get('rank')}/{pack.get('rank_total')}  "
        f"较昨日 {pack.get('rank_change')}  行业 {pack.get('industry_rank')}/{pack.get('industry_total')}  "
        f"count={pack.get('count')}"
    )
    if pack.get("error"):
        cli_print(f"  error: {pack['error']}")
    items = pack.get("items") or []
    shown = items if limit <= 0 else items[:limit]
    if not shown:
        cli_print("  (empty)")
        return
    for i, row in enumerate(shown, 1):
        ch = row.get("change")
        sign = f"{ch:+d}" if isinstance(ch, int) else "-"
        cli_print(f"  [{i}] {row.get('date')}  rank={row.get('rank')}/{row.get('total')}  变动 {sign}")


__all__ = [
    "F10_HOST",
    "fetch_popularity",
    "page_url",
    "print_popularity",
    "query_board",
    "query_history",
    "query_snapshot",
]
