"""新闻收集智能体 — 节点实现。

流程：读取影响因素报告 → 规划检索词 → 多引擎收集新闻 → 筛选归类 → 生成报告。
"""

from __future__ import annotations

import json
import re
from datetime import date
from typing import Any

from langchain_core.messages import HumanMessage, SystemMessage

from agent.config import NEWS_MAX_QUERIES, NEWS_RESULTS_PER_QUERY, REPORTS_DIR
from agent.news_collector.prompts import (
    CLASSIFY_SYSTEM,
    build_classify_user_prompt,
    build_plan_system,
    build_plan_user_prompt,
)
from agent.news_collector.report_render import render_report
from agent.news_collector.report_source import resolve_factor_report
from agent.news_collector.state import NewsCollectorState
from agent.tools.llm import get_llm
from agent.tools.progress import report as emit_progress
from agent.tools.web_search import search_web_results

_IMPACTS = {"正面", "负面", "中性", "待验证"}
_SNIPPET_MAX_CHARS = 800


def _message_text(response: Any) -> str:
    content = getattr(response, "content", response)
    if isinstance(content, list):
        parts: list[str] = []
        for item in content:
            if isinstance(item, dict):
                parts.append(str(item.get("text") or item.get("content") or ""))
            else:
                parts.append(str(item))
        return "".join(parts)
    return str(content or "")


def _parse_json_object(text: str) -> dict[str, Any]:
    raw = (text or "").strip()
    fence = re.search(r"```(?:json)?\s*(.*?)```", raw, re.S | re.I)
    if fence:
        raw = fence.group(1).strip()

    def _load(candidate: str) -> dict[str, Any] | None:
        try:
            data = json.loads(candidate)
        except json.JSONDecodeError:
            return None
        return data if isinstance(data, dict) else None

    parsed = _load(raw)
    if parsed is not None:
        return parsed

    start, end = raw.find("{"), raw.rfind("}")
    if start != -1 and end > start:
        slice_ = raw[start : end + 1]
        parsed = _load(slice_)
        if parsed is not None:
            return parsed
        cleaned = re.sub(r",\s*([}\]])", r"\1", slice_)
        parsed = _load(cleaned)
        if parsed is not None:
            return parsed

    preview = raw[:200].replace("\n", " ")
    raise ValueError(f"模型输出不是合法 JSON 对象：{preview}")


def _str_list(value: Any) -> list[str]:
    if isinstance(value, str):
        value = [value]
    if not isinstance(value, list):
        return []
    out: list[str] = []
    seen: set[str] = set()
    for item in value:
        text = str(item or "").strip()
        if text and text not in seen:
            seen.add(text)
            out.append(text)
    return out


def _normalize_url_key(url: str) -> str:
    key = str(url or "").strip().lower().split("#", 1)[0].rstrip("/")
    return key


def _normalize_queries(raw: Any, stock_name: str, stock_code: str) -> list[dict[str, Any]]:
    if not isinstance(raw, list):
        return []
    queries: list[dict[str, Any]] = []
    seen: set[str] = set()
    for item in raw:
        if not isinstance(item, dict):
            continue
        query = " ".join(str(item.get("query") or "").split())
        if not query:
            continue
        key = query.lower()
        if key in seen:
            continue
        seen.add(key)
        queries.append(
            {
                "query": query,
                "related_factors": _str_list(item.get("related_factors")),
                "purpose": str(item.get("purpose") or "").strip(),
            }
        )
        if len(queries) >= NEWS_MAX_QUERIES:
            break
    if not queries:
        fallback = " ".join(part for part in (stock_name, stock_code, "最新 新闻 公告") if part).strip()
        queries.append(
            {
                "query": fallback,
                "related_factors": [],
                "purpose": "公司最新动态（默认检索词）",
            }
        )
    return queries


def load_factors_report(state: NewsCollectorState) -> dict[str, Any]:
    """定位并读取影响因素报告，解析公司元信息。"""
    emit_progress("nc_load", "正在读取影响因素报告…", phase="report_load", status="running")

    info = resolve_factor_report(
        filename=state.get("report_filename", ""),
        company=state.get("company", ""),
        report_path=state.get("report_path", ""),
        report_text=state.get("report_text", ""),
    )
    text = info["text"]
    if len(text.strip()) < 100:
        raise ValueError(f"影响因素报告内容过短，无法用于新闻收集: {info['filename']}")

    stock_name = info.get("stock_name") or state.get("stock_name") or state.get("company") or ""
    stock_code = info.get("stock_code") or state.get("stock_code") or ""
    emit_progress(
        "nc_load",
        f"已读取：{info['filename']}（{stock_name or '未知公司'} {stock_code}）",
        phase="report_load_done",
        status="done",
    )
    return {
        "report_text": text,
        "report_path": info.get("path", ""),
        "report_filename": info["filename"],
        "stock_name": stock_name,
        "stock_code": stock_code,
        "report_date": info.get("report_date", ""),
        "source_brief": info.get("source_brief", ""),
        "collect_date": date.today().isoformat(),
    }


def plan_queries(state: NewsCollectorState) -> dict[str, Any]:
    """LLM 根据影响因素报告规划新闻检索词。"""
    emit_progress("nc_plan", "正在规划新闻检索词…", phase="news_plan", status="running")

    prompt = build_plan_user_prompt(
        stock_name=state.get("stock_name", ""),
        stock_code=state.get("stock_code", ""),
        report_filename=state.get("report_filename", ""),
        report_date=state.get("report_date", ""),
        collect_date=state.get("collect_date", ""),
        report_text=state.get("report_text", ""),
    )
    llm = get_llm()
    response = llm.invoke(
        [SystemMessage(content=build_plan_system(NEWS_MAX_QUERIES)), HumanMessage(content=prompt)]
    )
    payload = _parse_json_object(_message_text(response))

    queries = _normalize_queries(
        payload.get("queries"),
        state.get("stock_name", ""),
        state.get("stock_code", ""),
    )
    aliases = _str_list(payload.get("company_aliases"))
    stock_name = state.get("stock_name", "")
    if stock_name and stock_name not in aliases:
        aliases.insert(0, stock_name)
    plan_notes = str(payload.get("plan_notes") or "").strip()

    emit_progress(
        "nc_plan",
        f"规划完成：{len(queries)} 条检索词",
        phase="news_plan_done",
        status="done",
    )
    return {
        "queries": queries,
        "company_aliases": aliases,
        "plan_notes": plan_notes,
    }


def collect_news(state: NewsCollectorState) -> dict[str, Any]:
    """逐个检索词调用多引擎搜索，收集并跨查询、跨引擎去重。"""
    emit_progress("nc_collect", "开始收集相关新闻…", phase="news_collect", status="running")

    queries = state.get("queries") or []
    engines_used: list[str] = []
    search_errors: list[str] = []
    raw_news: list[dict[str, Any]] = []
    by_url: dict[str, dict[str, Any]] = {}

    total = len(queries)
    for idx, query_item in enumerate(queries, 1):
        query_text = str(query_item.get("query") or "").strip()
        if not query_text:
            continue
        emit_progress(
            "nc_collect",
            f"正在检索 {idx}/{total}：{query_text}",
            phase="news_collect",
            status="running",
        )
        try:
            payload = search_web_results(query_text, max_results=NEWS_RESULTS_PER_QUERY)
        except Exception as exc:  # noqa: BLE001
            search_errors.append(f"{query_text}: {exc}")
            continue

        results = payload.get("results") or []
        for engine in payload.get("engines") or []:
            if engine and engine not in engines_used:
                engines_used.append(engine)
        for error in payload.get("errors") or []:
            search_errors.append(f"{query_text} · {error}")
        if not results:
            search_errors.append(f"{query_text}: 无结果")
            continue

        related_factors = list(query_item.get("related_factors") or [])
        for result in results:
            title = str(result.get("title") or "").strip()
            url = str(result.get("url") or "").strip()
            snippet = str(result.get("content") or "").strip()[:_SNIPPET_MAX_CHARS]
            if not title and not url:
                continue
            key = _normalize_url_key(url) or title.lower()
            engine = str(result.get("engine") or "").strip()
            existing = by_url.get(key)
            if existing is not None:
                if engine and engine not in existing["engines"]:
                    existing["engines"].append(engine)
                if query_text not in existing["queries"]:
                    existing["queries"].append(query_text)
                for factor in related_factors:
                    if factor and factor not in existing["related_factors"]:
                        existing["related_factors"].append(factor)
                continue
            item = {
                "id": len(raw_news) + 1,
                "title": title,
                "url": url,
                "snippet": snippet,
                "engines": [engine] if engine else [],
                "queries": [query_text],
                "related_factors": list(related_factors),
            }
            raw_news.append(item)
            by_url[key] = item

    emit_progress(
        "nc_collect",
        f"收集完成：{len(raw_news)} 条去重结果（引擎：{'、'.join(engines_used) or '无'}）",
        phase="news_collect_done",
        status="done",
    )
    return {
        "raw_news": raw_news,
        "engines_used": engines_used,
        "search_errors": search_errors,
    }


def classify_news(state: NewsCollectorState) -> dict[str, Any]:
    """LLM 筛选相关新闻并归类、摘要、关联因素。"""
    emit_progress("nc_classify", "正在筛选与归类新闻…", phase="news_classify", status="running")

    raw_news = state.get("raw_news") or []
    if not raw_news:
        unmatched: list[str] = []
        for query in state.get("queries") or []:
            for factor in query.get("related_factors") or []:
                if factor not in unmatched:
                    unmatched.append(factor)
        emit_progress(
            "nc_classify",
            "没有可筛选的搜索结果",
            phase="news_classify_done",
            status="done",
        )
        return {
            "news_items": [],
            "overview": "本次检索未返回有效搜索结果，无法筛选相关新闻。",
            "unmatched_factors": unmatched,
            "analysis_notes": "联网搜索未返回有效结果，请检查网络或搜索引擎可用性后重试。",
        }

    results_payload = [
        {
            "id": item["id"],
            "title": item.get("title", ""),
            "url": item.get("url", ""),
            "snippet": item.get("snippet", ""),
            "engines": item.get("engines", []),
            "queries": item.get("queries", []),
            "related_factors": item.get("related_factors", []),
        }
        for item in raw_news
    ]
    prompt = build_classify_user_prompt(
        stock_name=state.get("stock_name", ""),
        stock_code=state.get("stock_code", ""),
        report_filename=state.get("report_filename", ""),
        report_date=state.get("report_date", ""),
        collect_date=state.get("collect_date", ""),
        report_text=state.get("report_text", ""),
        search_results_json=json.dumps(results_payload, ensure_ascii=False, indent=2),
    )
    llm = get_llm()
    response = llm.invoke([SystemMessage(content=CLASSIFY_SYSTEM), HumanMessage(content=prompt)])
    payload = _parse_json_object(_message_text(response))

    raw_by_id = {item["id"]: item for item in raw_news}
    seen_ids: set[int] = set()
    news_items: list[dict[str, Any]] = []
    raw_items = payload.get("items")
    if isinstance(raw_items, list):
        for entry in raw_items:
            if not isinstance(entry, dict):
                continue
            try:
                item_id = int(entry.get("id"))
            except (TypeError, ValueError):
                continue
            if item_id in seen_ids or item_id not in raw_by_id:
                continue
            seen_ids.add(item_id)
            raw = raw_by_id[item_id]
            impact = str(entry.get("impact") or "待验证").strip()
            if impact not in _IMPACTS:
                impact = "待验证"
            related = _str_list(entry.get("related_factors")) or list(raw.get("related_factors") or [])
            news_items.append(
                {
                    **raw,
                    "news_type": str(entry.get("news_type") or "其他").strip() or "其他",
                    "related_factors": related,
                    "impact": impact,
                    "summary": str(entry.get("summary") or "").strip(),
                    "relevance": str(entry.get("relevance") or "").strip(),
                    "published_at": str(entry.get("published_at") or "未注明").strip() or "未注明",
                }
            )

    emit_progress(
        "nc_classify",
        f"筛选完成：保留 {len(news_items)} / {len(raw_news)} 条相关新闻",
        phase="news_classify_done",
        status="done",
    )
    return {
        "news_items": news_items,
        "overview": str(payload.get("overview") or "").strip(),
        "unmatched_factors": _str_list(payload.get("unmatched_factors")),
        "analysis_notes": str(payload.get("notes") or "").strip(),
    }


def save_report(state: NewsCollectorState) -> dict[str, Any]:
    """渲染并保存新闻收集报告。"""
    emit_progress("nc_save", "正在整理并保存新闻报告…", phase="save_file", status="running")

    analysis = render_report(dict(state))
    stock_name = state.get("stock_name") or state.get("company") or "公司"
    collect_date = state.get("collect_date") or date.today().isoformat()
    safe_name = re.sub(r"[^\w\u4e00-\u9fff-]", "_", stock_name)
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    path = REPORTS_DIR / f"{safe_name}相关新闻_{collect_date.replace('-', '')}.md"
    path.write_text(analysis, encoding="utf-8")

    emit_progress("nc_save", f"已保存至 {path.name}", phase="done", status="done")
    return {"analysis": analysis, "output_path": str(path)}
