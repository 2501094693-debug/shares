"""同花顺 F10「概念题材」数据源。

对应移动端 F10「简况 → 概念题材 → 相关概念」的按钮墙（chip 列表 + 涨幅）：

- ``api/stockph/conceptdetail/{code}/``：相关概念列表（名称、角标、解析、
  领涨/人气龙头、题材 cid、相关性权重 bond）
- ``mobile/{code}/concept.html``：仅用来抓隐藏域里的公司简称 / F10 marketId
- ``fuyao/.../theme_key_points?subject={market}-{code}``：桌面 F10「题材要点」
- ``q.10jqka.com.cn/gn/detail/code/{cid}/``：题材 cid → 概念板块代码（88xxxx）
- ``d.10jqka.com.cn/multimarketreal/{bk|hs}/{codes}/10_199112``：批量实时行情
  （10=现价，199112=涨跌幅%）

这些都不是公开文档接口，全部是官网前端 XHR，字段可能随改版变化。
"""

from __future__ import annotations

import json
import logging
import re
import time
from typing import Any

from core.codes import normalize_code, safe_str
from core.http import browser_get

logger = logging.getLogger(__name__)

SOURCE = "tonghuashun"
F10_HOST = "https://basic.10jqka.com.cn"

CONCEPT_API = f"{F10_HOST}/api/stockph/conceptdetail/{{code}}/"
KEY_POINTS_API = f"{F10_HOST}/fuyao/f10_stock_index/concept/v1/theme_key_points"
MOBILE_PAGE = f"{F10_HOST}/mobile/{{code}}/concept.html"
DESKTOP_PAGE = f"{F10_HOST}/{{code}}/concept.html"
GN_DETAIL = "https://q.10jqka.com.cn/gn/detail/code/{cid}/"
MULTI_QUOTE = "https://d.10jqka.com.cn/multimarketreal/{market}/{codes}/10_199112"
REALHEAD = "https://d.10jqka.com.cn/v2/realhead/bk_{board}/last.js"

# 批量行情接口对单次代码数量敏感，且偶发限流返回空，小块 + 拆分重试最稳。
BOARD_CHUNK = 8
LEADER_CHUNK = 10

_BOARD_RE = re.compile(r"\b(88\d{4})\b")


def _headers(code: str = "") -> dict[str, str]:
    referer = MOBILE_PAGE.format(code=code) if code else F10_HOST
    return {
        "Referer": referer,
        "Accept": "application/json, text/javascript, */*",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        "X-Requested-With": "XMLHttpRequest",
    }


def _get_text(url: str, *, code: str = "", timeout: int = 25) -> str:
    resp = browser_get(url, headers=_headers(code), timeout=timeout)
    resp.raise_for_status()
    raw = resp.content or b""
    try:
        return raw.decode("utf-8")
    except UnicodeDecodeError:
        return raw.decode("gb18030", "replace")


def _jsonp_json(text: str) -> Any:
    """剥掉 ``callback(`` / ``)`` 包装，返回内部 JSON。"""
    body = text.strip()
    left = body.find("(")
    right = body.rfind(")")
    if left >= 0 and right > left:
        body = body[left + 1 : right]
    return json.loads(body)


def _num(value: Any) -> float | None:
    text = safe_str(value).replace("%", "").replace(",", "")
    if not text or text in ("-", "--"):
        return None
    try:
        return round(float(text), 3)
    except ValueError:
        return None


def query_page_meta(code: str) -> dict[str, str]:
    """抓移动端 F10 页隐藏域：公司简称 + marketId（题材要点要用）。"""
    try:
        text = _get_text(MOBILE_PAGE.format(code=code), code=code)
    except Exception as exc:  # noqa: BLE001
        logger.info("移动端 F10 页抓取失败 %s: %s", code, exc)
        return {"name": "", "market": "", "page": DESKTOP_PAGE.format(code=code)}
    meta: dict[str, str] = {"page": DESKTOP_PAGE.format(code=code)}
    for key, pattern in (
        ("name", "stockname"),
        ("market", "stockMarketId"),
        ("code", "stockcode"),
    ):
        m = re.search(
            rf'<input[^>]+id="{pattern}"[^>]*value="([^"]*)"', text, re.I
        )
        meta[key] = safe_str(m.group(1)) if m else ""
    return meta


def query_concepts(code: str) -> list[dict[str, Any]]:
    """相关概念原始列表（conceptdetail 的 ``data``）。"""
    text = _get_text(CONCEPT_API.format(code=code), code=code)
    payload = json.loads(text)
    if not isinstance(payload, dict):
        return []
    if payload.get("errorcode") not in (0, "0", None):
        logger.info("conceptdetail %s 返回异常: %s", code, payload.get("errormsg"))
        return []
    data = payload.get("data")
    return [row for row in data or [] if isinstance(row, dict)]


def query_key_points(code: str, market: str) -> dict[str, Any]:
    """桌面 F10「题材要点」。返回 ``{status_code, data, status_msg}``。"""
    subject = f"{market}-{code}"
    resp = browser_get(
        KEY_POINTS_API,
        params={"subject": subject},
        headers=_headers(code),
        timeout=25,
    )
    resp.raise_for_status()
    text = resp.content.decode("utf-8", "replace")
    payload = json.loads(text)
    return payload if isinstance(payload, dict) else {}


def board_of(cid: int | str) -> str:
    """题材 cid（30xxxx）→ 概念板块代码（88xxxx）。"""
    text = _get_text(GN_DETAIL.format(cid=int(cid)), timeout=20)
    m = _BOARD_RE.search(text)
    return m.group(1) if m else ""


def board_realhead(board: str) -> dict[str, Any]:
    """单个概念板块的实时快照（``realhead`` 比批量接口稳）。"""
    if not board:
        return {}
    text = _get_text(REALHEAD.format(board=board), timeout=15)
    try:
        payload = _jsonp_json(text)
    except Exception as exc:  # noqa: BLE001
        logger.info("板块快照解析失败 %s: %s", board, exc)
        return {}
    items = payload.get("items") if isinstance(payload, dict) else None
    return items if isinstance(items, dict) else {}


def _fetch_quote_chunk(
    market: str,
    part: list[str],
    out: dict[str, dict[str, Any]],
    *,
    depth: int = 0,
) -> None:
    """取一小块行情；缺的代码对半拆开重试（接口偶发限流返回空）。"""
    if not part:
        return
    url = MULTI_QUOTE.format(market=market, codes="_".join(part))
    try:
        payload = _jsonp_json(_get_text(url, timeout=20))
    except Exception as exc:  # noqa: BLE001
        logger.info("批量行情失败 %s: %s", url, exc)
        payload = {}
    bucket = payload.get(market) if isinstance(payload, dict) else None
    if isinstance(bucket, dict):
        for key, row in bucket.items():
            if isinstance(row, dict):
                out[safe_str(key)] = row
    missing = [c for c in part if c not in out]
    if not missing:
        return
    if depth >= 3:
        return
    time.sleep(0.3 + 0.3 * depth)
    if len(missing) == 1:
        _fetch_quote_chunk(market, missing, out, depth=depth + 1)
        return
    mid = (len(missing) + 1) // 2
    _fetch_quote_chunk(market, missing[:mid], out, depth=depth + 1)
    _fetch_quote_chunk(market, missing[mid:], out, depth=depth + 1)


def _quotes(market: str, codes: list[str], *, chunk: int) -> dict[str, dict[str, Any]]:
    """批量实时行情，``market`` 取 ``bk``（板块）或 ``hs``（个股）。

    接口会偶发限流返回空 JSON，所以按小块请求、缺代码对半拆分重试。
    """
    out: dict[str, dict[str, Any]] = {}
    uniq = [c for c in dict.fromkeys(codes) if c]
    for start in range(0, len(uniq), chunk):
        part = uniq[start : start + chunk]
        _fetch_quote_chunk(market, part, out)
        time.sleep(0.15)
    return out


def boards_quote(boards: list[str]) -> dict[str, dict[str, Any]]:
    return _quotes("bk", boards, chunk=BOARD_CHUNK)


def leaders_quote(codes: list[str]) -> dict[str, dict[str, Any]]:
    return _quotes("hs", codes, chunk=LEADER_CHUNK)


def quote_row(row: dict[str, Any]) -> dict[str, Any]:
    """把行情行规范成 ``{price, zdf, change, name}``。"""
    if not isinstance(row, dict):
        return {"price": None, "zdf": "", "change": None, "name": ""}
    return {
        "price": _num(row.get("10")),
        "zdf": safe_str(row.get("199112")),
        "change": _num(row.get("199112")),
        "name": safe_str(row.get("name")),
    }


def normalize_code_or_empty(code: str) -> str:
    return normalize_code(code) or safe_str(code)
