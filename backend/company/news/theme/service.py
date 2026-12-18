"""同花顺 F10「概念题材」整合入口（带 TTL 缓存）。

``get_theme`` 返回移动端 F10「相关概念」的 chip 列表：

- 概念名 / 角标（最相关、今日异动…）/ 相关性 ``bond`` / 题材 ``cid``
- 概念解析（``short`` 截断 + ``long`` 完整）
- 领涨龙头 / 人气龙头（带现价、涨跌幅）
- chip 涨幅：题材 cid → 概念板块代码 → 板块实时涨跌幅

``get_key_points`` 返回桌面 F10「题材要点」（要点 N + 正文 + 更新日期）。
"""

from __future__ import annotations

import time
from concurrent.futures import ThreadPoolExecutor
from typing import Any

from core.cache import TtlCache
from core.codes import safe_str

from company.news.theme import source

_THEME_TTL = 300
_KEY_TTL = 1800
_BOARD_TTL = 12 * 3600

_theme_cache = TtlCache(_THEME_TTL)
_key_cache = TtlCache(_KEY_TTL)
_board_cache = TtlCache(_BOARD_TTL)
_stock_cache = TtlCache(_BOARD_TTL)
_inline_cache = TtlCache(_BOARD_TTL)
_quote_cache = TtlCache(60)


def _board_cached(cid: int | str) -> str:
    key = f"board:{cid}"
    hit = _board_cache.get(key)
    if isinstance(hit, str):
        return hit
    board = ""
    for attempt in range(2):
        try:
            board = source.board_of(cid)
        except Exception as exc:  # noqa: BLE001
            source.logger.info("题材 %s 板块映射失败: %s", cid, exc)
            board = ""
        if board:
            break
        time.sleep(0.3 * (attempt + 1))
    if board:
        _board_cache.put(key, board)
    return board


def _quote_cached(board: str) -> dict[str, Any]:
    hit = _quote_cache.get(board)
    if isinstance(hit, dict):
        return hit
    row: dict[str, Any] = {}
    for attempt in range(3):
        try:
            row = source.board_realhead(board)
        except Exception as exc:  # noqa: BLE001
            source.logger.info("板块 %s 快照失败: %s", board, exc)
            row = {}
        if row:
            break
        time.sleep(0.4 * (attempt + 1))
    if row:
        _quote_cache.put(board, row)
    return row


def _concept_quote(cid: int) -> tuple[str, dict[str, Any]]:
    """单个题材：cid → 板块代码 → 板块实时快照；无板块指数时兜底内嵌涨跌幅。"""
    board = _board_cached(cid)
    if board:
        return board, _quote_cached(board)
    change = _inline_change_cached(cid)
    if change is not None:
        return "", {"199112": str(change)}
    return "", {}


def _inline_change_cached(cid: int) -> float | None:
    """老式概念页（无 88xxxx 板块指数）内嵌的「板块涨幅」兜底，带缓存。"""
    key = f"inline:{cid}"
    hit = _inline_cache.get(key)
    if isinstance(hit, dict):
        return hit.get("change")
    change: float | None = None
    try:
        change = source.inline_concept_change(cid)
    except Exception as exc:  # noqa: BLE001
        source.logger.info("题材 %s 内嵌涨跌幅失败: %s", cid, exc)
        change = None
    if change is not None:
        _inline_cache.put(key, {"change": change})
    return change


def _constituents_cached(cid: int) -> list[dict[str, Any]]:
    """题材成分股（概念详情页首屏），用于 leader 缺失时兜底。"""
    key = f"stocks:{cid}"
    hit = _stock_cache.get(key)
    if isinstance(hit, list):
        return hit
    rows: list[dict[str, Any]] = []
    for attempt in range(2):
        try:
            rows = source.constituents_of(cid)
        except Exception as exc:  # noqa: BLE001
            source.logger.info("题材 %s 成分股失败: %s", cid, exc)
            rows = []
        if rows:
            break
        time.sleep(0.3 * (attempt + 1))
    if rows:
        _stock_cache.put(key, rows)
    return rows


def _resolve_concepts(cids: list[int]) -> dict[int, tuple[str, dict[str, Any]]]:
    """并发解析每个题材的板块代码与快照。"""
    uniq = list(dict.fromkeys(int(c) for c in cids))
    if not uniq:
        return {}
    workers = min(10, len(uniq))
    with ThreadPoolExecutor(max_workers=workers) as pool:
        rows = list(pool.map(_concept_quote, uniq))
    return dict(zip(uniq, rows))


def _leaders(item: dict[str, Any]) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for group in item.get("leader") or []:
        if not isinstance(group, dict):
            continue
        title = safe_str(group.get("title"))
        for row in group.get("data") or []:
            if not isinstance(row, dict):
                continue
            out.append(
                {
                    "group": title,
                    "code": safe_str(row.get("code")),
                    "name": safe_str(row.get("name")),
                    "marketid": safe_str(row.get("marketid")),
                    "price": None,
                    "zdf": "",
                    "change": None,
                }
            )
    return out


def _labels(item: dict[str, Any]) -> list[str]:
    labels = []
    for row in item.get("label") or []:
        if isinstance(row, dict):
            name = safe_str(row.get("name"))
            if name:
                labels.append(name)
        elif safe_str(row):
            labels.append(safe_str(row))
    return labels


def get_theme(
    code: str,
    *,
    with_percent: bool = True,
    with_points: bool = False,
    force: bool = False,
) -> dict[str, Any]:
    """相关概念 chips。

    ``with_percent=False`` 跳过板块涨幅（少发请求）；
    ``with_points=True`` 同时带「题材要点」（桌面 F10 口径，比移动页还多一条）。
    """
    stock = source.normalize_code_or_empty(code)
    if not stock:
        raise ValueError("无效股票代码")

    cache_key = f"theme:v2:{stock}:{int(bool(with_percent))}:{int(bool(with_points))}"
    now = time.time()
    cached = None if force else _theme_cache.get(cache_key)
    if isinstance(cached, dict):
        return cached

    meta = source.query_page_meta(stock)
    raw_items = source.query_concepts(stock)
    if not raw_items:
        pack = {
            "code": stock,
            "name": meta.get("name", ""),
            "market": meta.get("market", ""),
            "source": source.SOURCE,
            "channel": "theme",
            "count": 0,
            "items": [],
            "page": meta.get("page") or source.DESKTOP_PAGE.format(code=stock),
        }
        _theme_cache.put(cache_key, pack, cached_at=now)
        return pack

    items: list[dict[str, Any]] = []
    for row in raw_items:
        items.append(
            {
                "name": safe_str(row.get("title")),
                "labels": _labels(row),
                "related": safe_str(row.get("bond")) == "1",
                "cid": int(row.get("cid") or 0),
                "board": "",
                "zdf": "",
                "change": None,
                "short": safe_str(row.get("short")),
                "long": safe_str(row.get("long")),
                "leaders": _leaders(row),
            }
        )

    if with_percent:
        resolved = _resolve_concepts([it["cid"] for it in items if it["cid"]])
        for it in items:
            board, quote = resolved.get(it["cid"], ("", {}))
            it["board"] = board
            if quote:
                row = source.quote_row(quote)
                it["zdf"] = row["zdf"]
                it["change"] = row["change"]

    leader_codes = [l["code"] for it in items for l in it["leaders"] if l["code"]]
    if with_percent and leader_codes:
        quotes = source.leaders_quote(leader_codes)
        for it in items:
            for leader in it["leaders"]:
                quote = quotes.get(leader["code"])
                if quote:
                    row = source.quote_row(quote)
                    leader["price"] = row["price"]
                    leader["zdf"] = row["zdf"]
                    leader["change"] = row["change"]

    # 同花顺对部分题材（如「海南旅游岛」）conceptdetail 不给 leader，
    # 回退到概念详情页的「成分股涨跌排行」，让这类题材也能列出相关股票。
    for it in items:
        if it["leaders"] or not it["cid"]:
            continue
        stocks = _constituents_cached(it["cid"])
        if stocks:
            it["leaders"] = [
                {
                    "group": "成分股",
                    "code": safe_str(s.get("code")),
                    "name": safe_str(s.get("name")),
                    "marketid": "",
                    "price": None,
                    "zdf": safe_str(s.get("zdf")),
                    "change": source._num(s.get("zdf")),
                }
                for s in stocks
            ]

    pack = {
        "code": stock,
        "name": meta.get("name", ""),
        "market": meta.get("market", ""),
        "source": source.SOURCE,
        "channel": "theme",
        "count": len(items),
        "items": items,
        "page": meta.get("page") or source.DESKTOP_PAGE.format(code=stock),
    }
    if with_points:
        try:
            points = get_key_points(
                stock,
                market=meta.get("market", ""),
                name=meta.get("name", ""),
                force=force,
            )
        except Exception as exc:  # noqa: BLE001
            source.logger.info("题材要点失败 %s: %s", stock, exc)
            points = {}
        pack["point_count"] = int(points.get("count") or 0)
        pack["key_points"] = points.get("items") or []
    _theme_cache.put(cache_key, pack, cached_at=now)
    return pack


def get_key_points(
    code: str,
    *,
    market: str = "",
    name: str = "",
    force: bool = False,
) -> dict[str, Any]:
    """桌面 F10「题材要点」，比移动页「题材要点」还多「要点一」（最新交易/事件）。"""
    stock = source.normalize_code_or_empty(code)
    if not stock:
        raise ValueError("无效股票代码")

    cache_key = f"keypoints:v1:{stock}"
    now = time.time()
    cached = None if force else _key_cache.get(cache_key)
    if isinstance(cached, dict):
        return cached

    market_id = safe_str(market)
    stock_name = safe_str(name)
    if not market_id or not stock_name:
        meta = source.query_page_meta(stock)
        market_id = market_id or meta.get("market", "")
        stock_name = stock_name or meta.get("name", "")
    if not market_id:
        raise ValueError("无法确定 F10 marketId，可用 market 参数指定")

    payload = source.query_key_points(stock, market_id)
    status = payload.get("status_code")
    rows = payload.get("data") if isinstance(payload.get("data"), list) else []
    items = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        content = safe_str(row.get("content"))
        items.append(
            {
                "title": safe_str(row.get("title")),
                "content": content,
                "summary": content[:72] + "…" if len(content) > 72 else content,
                "update_date": safe_str(row.get("update_date")),
            }
        )
    pack = {
        "code": stock,
        "name": stock_name,
        "market": market_id,
        "source": source.SOURCE,
        "channel": "theme-key-points",
        "status_code": status,
        "status_msg": safe_str(payload.get("status_msg")),
        "count": len(items),
        "items": items,
        "page": source.DESKTOP_PAGE.format(code=stock),
    }
    if status in (0, "0"):
        _key_cache.put(cache_key, pack, cached_at=now)
    return pack
