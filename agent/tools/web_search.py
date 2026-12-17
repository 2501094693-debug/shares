"""联网搜索补充：Tavily、必应国内版、DuckDuckGo 全部尝试并聚合结果。

官方披露（交易所 / 巨潮 / 七网）仍是业务简述主线；本模块只补充最新财报解读、
行业报告等公开网页，不得覆盖主线事实。
"""

from __future__ import annotations

import logging
from typing import Any, Callable

import requests
from lxml import html

from agent.config import ENABLE_WEB_SEARCH, TAVILY_API_KEY, WEB_SEARCH_MAX_RESULTS

logger = logging.getLogger(__name__)

_BING_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/124.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
}

BUSINESS_SEARCH_QUERIES: tuple[str, ...] = (
    "最新年报 半年报 季报 商业模式 主营业务 收入结构",
    "行业报告 市场份额 竞争格局",
    "护城河 竞争优势 飞轮 平台效应",
    "客户价值 业务矩阵 协同 产品",
)


def is_web_search_available() -> bool:
    return web_search_status()[0]


def web_search_status() -> tuple[bool, str]:
    """返回 (是否可用, 原因/引擎)。"""
    if not ENABLE_WEB_SEARCH:
        return False, "ENABLE_WEB_SEARCH 已关闭，请在 .env 设为 true"
    if TAVILY_API_KEY:
        return True, "Tavily"
    return True, "必应国内版（可直接联网；配置 TAVILY_API_KEY 效果更好）"


def _ddg_available() -> bool:
    try:
        from ddgs import DDGS  # noqa: F401

        return True
    except ImportError:
        try:
            from duckduckgo_search import DDGS  # noqa: F401

            return True
        except ImportError:
            return False


def _fmt_results(results: list[dict[str, Any]], *, max_snippet: int = 600) -> str:
    if not results:
        return "（未找到相关搜索结果）"
    lines: list[str] = []
    for i, item in enumerate(results, 1):
        title = item.get("title", "")
        url = item.get("url", "") or item.get("href", "")
        content = (item.get("content") or item.get("body") or "")[:max_snippet]
        lines.append(f"{i}. **{title}**\n   来源: {url}\n   {content}")
    return "\n\n".join(lines)


def _result_key(item: dict[str, Any]) -> str:
    """跨引擎去重键：优先使用规范化后的 URL，其次使用标题 + 摘要。"""
    url = str(item.get("url") or item.get("href") or "").strip().lower()
    url = url.split("#", 1)[0].rstrip("/")
    if url:
        return url
    title = str(item.get("title") or "").strip().lower()
    content = str(item.get("content") or item.get("body") or "").strip().lower()[:80]
    return f"{title}|{content}" if (title or content) else ""


def _search_tavily(query: str, max_results: int) -> list[dict[str, Any]]:
    from tavily import TavilyClient

    client = TavilyClient(api_key=TAVILY_API_KEY)
    response = client.search(query=query, max_results=max_results, search_depth="advanced")
    return response.get("results", []) or []


def _search_ddg(query: str, max_results: int) -> list[dict[str, Any]]:
    try:
        from ddgs import DDGS
    except ImportError:
        from duckduckgo_search import DDGS

    with DDGS(timeout=20) as ddgs:
        rows = list(ddgs.text(query, max_results=max_results))
    return [
        {
            "title": r.get("title", ""),
            "url": r.get("href", ""),
            "content": r.get("body", ""),
        }
        for r in rows
    ]


def _search_bing_cn(query: str, max_results: int) -> list[dict[str, Any]]:
    """国内可访问的必应网页搜索，作为免 Key 兜底。"""
    resp = requests.get(
        "https://cn.bing.com/search",
        params={"q": query, "setlang": "zh-CN"},
        headers=_BING_HEADERS,
        timeout=20,
    )
    resp.raise_for_status()
    tree = html.fromstring(resp.content)
    results: list[dict[str, Any]] = []
    for item in tree.xpath('//li[contains(@class,"b_algo")]'):
        anchors = item.xpath(".//h2/a")
        if not anchors:
            continue
        title = (anchors[0].text_content() or "").strip()
        url = (anchors[0].get("href") or "").strip()
        if not title or not url:
            continue
        paras = item.xpath(".//p")
        snippet = (paras[0].text_content() or "").strip() if paras else ""
        results.append({"title": title, "url": url, "content": snippet})
        if len(results) >= max_results:
            break
    return results


def search_web_results(query: str, max_results: int | None = None) -> dict[str, Any]:
    """尝试全部可用引擎，返回结构化结果 + 格式化文本。

    返回 dict:
      results: [{title, url, content, engine}, ...]（跨引擎去重）
      engines: 成功返回结果的引擎名列表
      errors: 失败/无结果说明
      text: 兼容 search_web 的格式化文本
    """
    if not ENABLE_WEB_SEARCH:
        return {"results": [], "engines": [], "errors": [], "text": ""}

    limit = max_results or WEB_SEARCH_MAX_RESULTS
    attempts: list[tuple[str, Callable[[str, int], list[dict[str, Any]]]]] = []
    if TAVILY_API_KEY:
        attempts.append(("Tavily", _search_tavily))
    attempts.append(("BingCN", _search_bing_cn))
    if _ddg_available():
        attempts.append(("DuckDuckGo", _search_ddg))

    blocks: list[str] = []
    engines: list[str] = []
    errors: list[str] = []
    collected: list[dict[str, Any]] = []
    seen_keys: set[str] = set()

    for engine, fn in attempts:
        try:
            results = fn(query, limit)
        except Exception as exc:
            logger.warning("联网搜索失败 engine=%s query=%s: %s", engine, query, exc)
            errors.append(f"{engine}: {exc}")
            continue
        if not results:
            errors.append(f"{engine}: 无结果")
            continue

        unique_results: list[dict[str, Any]] = []
        for item in results:
            key = _result_key(item)
            if not key or key in seen_keys:
                continue
            seen_keys.add(key)
            unique_results.append(item)
            collected.append(
                {
                    "title": str(item.get("title") or "").strip(),
                    "url": str(item.get("url") or item.get("href") or "").strip(),
                    "content": str(item.get("content") or item.get("body") or "").strip(),
                    "engine": engine,
                }
            )

        engines.append(engine)
        if unique_results:
            blocks.append(f"### 搜索引擎：{engine}\n{_fmt_results(unique_results)}")
        else:
            blocks.append(f"### 搜索引擎：{engine}\n（结果与前面引擎重复，已去重）")

    if blocks:
        text = "\n\n".join(blocks)
    elif errors:
        text = f"（联网搜索失败: {'; '.join(errors)}）"
    else:
        text = "（未找到相关搜索结果）"
    return {"results": collected, "engines": engines, "errors": errors, "text": text}


def search_web(query: str, max_results: int | None = None) -> tuple[str, str]:
    """尝试全部可用引擎并聚合结果，返回 (格式化文本, 成功引擎名 + 连接)。"""
    payload = search_web_results(query, max_results=max_results)
    return payload["text"], "+".join(payload["engines"])


def search_company_info(
    company: str,
    query_suffix: str,
    *,
    stock_code: str = "",
    max_results: int | None = None,
) -> tuple[str, str]:
    if not is_web_search_available():
        return "", ""

    code_part = f" {stock_code}" if stock_code else ""
    query = f"{company}{code_part} {query_suffix}".strip()
    return search_web(query, max_results=max_results)


def search_for_business(
    company: str,
    *,
    stock_code: str = "",
    max_results_per_query: int | None = None,
    progress_cb: Callable[[str], None] | None = None,
) -> tuple[str, list[str]]:
    """业务简述专用检索：商业模式、行业报告、护城河、客户价值。"""
    engines: list[str] = []
    blocks: list[str] = []
    per_query = max_results_per_query or max(
        4, WEB_SEARCH_MAX_RESULTS // max(len(BUSINESS_SEARCH_QUERIES), 1)
    )

    for q in BUSINESS_SEARCH_QUERIES:
        if progress_cb:
            progress_cb(q)
        text, engine = search_company_info(
            company,
            q,
            stock_code=stock_code,
            max_results=per_query,
        )
        if text and not text.startswith("（"):
            blocks.append(f"### 检索：{q}\n{text}")
            for name in (engine or "").split("+"):
                if name and name not in engines:
                    engines.append(name)

    if not blocks:
        return "", engines
    return "\n\n".join(blocks), engines

