"""新闻收集报告 — 确定性 Markdown 渲染。"""

from __future__ import annotations

from typing import Any

from agent.news_collector.prompts import build_report_header


def _one_line(value: Any) -> str:
    return " ".join(str(value or "").split())


def _cell(value: Any) -> str:
    return _one_line(value).replace("|", "\\|")


def _link(title: str, url: str) -> str:
    safe_title = _cell(title) or "（无标题）"
    if url:
        return f"[{safe_title}]({url})"
    return safe_title


def _item_factors(item: dict[str, Any]) -> list[str]:
    factors = item.get("related_factors") or []
    if isinstance(factors, str):
        factors = [factors]
    return [str(f).strip() for f in factors if str(f or "").strip()]


def _render_item(item: dict[str, Any], index: int) -> list[str]:
    lines = [f"#### {index}. {_one_line(item.get('title')) or '（无标题）'}", ""]
    lines.append(f"- **新闻类型**：{_one_line(item.get('news_type')) or '其他'}")
    lines.append(f"- **发布时间**：{_one_line(item.get('published_at')) or '未注明'}")
    lines.append(f"- **影响方向**：{_one_line(item.get('impact')) or '待验证'}")
    factors = _item_factors(item)
    lines.append(f"- **关联因素**：{'、'.join(factors) if factors else '未明确'}")
    summary = _one_line(item.get("summary")) or _one_line(item.get("snippet"))[:160]
    lines.append(f"- **摘要**：{summary or '（无摘要）'}")
    relevance = _one_line(item.get("relevance"))
    if relevance:
        lines.append(f"- **相关性**：{relevance}")
    engines = item.get("engines") or []
    if engines:
        lines.append(f"- **搜索引擎**：{'、'.join(str(e) for e in engines)}")
    queries = item.get("queries") or []
    if queries:
        lines.append(f"- **检索词**：{'；'.join(str(q) for q in queries)}")
    url = str(item.get("url") or "")
    lines.append(f"- **原文链接**：{url or '无'}")
    lines.append("")
    return lines


def render_report(state: dict[str, Any]) -> str:
    stock_name = state.get("stock_name", "")
    report_filename = state.get("report_filename", "")
    report_date = state.get("report_date", "")
    collect_date = state.get("collect_date", "")
    queries = state.get("queries") or []
    news_items = state.get("news_items") or []
    engines = state.get("engines_used") or []
    raw_news = state.get("raw_news") or []
    errors = state.get("search_errors") or []

    header = build_report_header(
        stock_name=stock_name,
        stock_code=state.get("stock_code", ""),
        report_filename=report_filename,
        report_date=report_date,
        collect_date=collect_date,
        query_count=len(queries),
        news_count=len(news_items),
        engines=engines,
    )

    lines: list[str] = [header.rstrip(), ""]

    lines.extend(["## 一、收集概览", ""])
    overview = _one_line(state.get("overview"))
    lines.append(overview or "（模型未生成概览）")
    lines.append("")
    lines.append(f"- 检索查询：{len(queries)} 条")
    lines.append(f"- 原始去重结果：{len(raw_news)} 条")
    lines.append(f"- 筛选后有效新闻：{len(news_items)} 条")
    lines.append(f"- 使用搜索引擎：{'、'.join(engines) if engines else '无'}")
    plan_notes = _one_line(state.get("plan_notes"))
    if plan_notes:
        lines.append(f"- 检索规划说明：{plan_notes}")
    lines.append("")

    lines.extend(["## 二、新闻总览", ""])
    if news_items:
        lines.append("| # | 新闻标题 | 类型 | 发布时间 | 影响方向 | 关联因素 | 搜索引擎 |")
        lines.append("|---|---|---|---|---|---|---|")
        for idx, item in enumerate(news_items, 1):
            lines.append(
                "| "
                f"{idx} | {_link(item.get('title', ''), str(item.get('url') or ''))} | "
                f"{_cell(item.get('news_type') or '其他')} | "
                f"{_cell(item.get('published_at') or '未注明')} | "
                f"{_cell(item.get('impact') or '待验证')} | "
                f"{_cell('、'.join(_item_factors(item)) or '未明确')} | "
                f"{_cell('、'.join(str(e) for e in (item.get('engines') or [])))} |"
            )
    else:
        lines.append("本次检索未找到符合条件、与公司或影响因素相关的新闻。")
    lines.append("")

    lines.extend(["## 三、按影响因素分组", ""])
    factor_order: list[str] = []
    for item in news_items:
        for factor in _item_factors(item):
            if factor not in factor_order:
                factor_order.append(factor)

    if factor_order:
        lines.append("> 提示：一条新闻可能关联多个因素，会在多个分组中出现。")
        lines.append("")
        for factor in factor_order:
            related = [item for item in news_items if factor in _item_factors(item)]
            lines.extend([f"### {factor}", ""])
            for index, item in enumerate(related, 1):
                lines.extend(_render_item(item, index))
    else:
        lines.append("筛选后的新闻未标注明确的关联因素。")
        lines.append("")

    unfactored = [item for item in news_items if not _item_factors(item)]
    if unfactored:
        lines.extend(["## 四、其他公司相关新闻", ""])
        for index, item in enumerate(unfactored, 1):
            lines.extend(_render_item(item, index))

    lines.extend(["## 五、未检索到相关新闻的因素", ""])
    unmatched = state.get("unmatched_factors") or []
    if unmatched:
        for factor in unmatched:
            lines.append(f"- {_one_line(factor)}")
    else:
        lines.append("- 无（或模型未列出具体缺口）")
    lines.append("")

    lines.extend(["## 六、检索记录与说明", ""])
    if queries:
        lines.append("### 检索词")
        lines.append("")
        for idx, query in enumerate(queries, 1):
            q_text = _one_line(query.get("query"))
            factors = query.get("related_factors") or []
            purpose = _one_line(query.get("purpose"))
            line = f"{idx}. `{q_text}`"
            if factors:
                line += f"（关联因素：{'、'.join(str(f) for f in factors)}）"
            if purpose:
                line += f" — {purpose}"
            lines.append(line)
        lines.append("")

    if errors:
        lines.append("### 检索失败/无结果记录")
        lines.append("")
        for error in errors:
            lines.append(f"- {_one_line(error)}")
        lines.append("")

    notes = _one_line(state.get("analysis_notes"))
    lines.append("### 说明与局限")
    lines.append("")
    lines.append(notes or "新闻摘要基于搜索引擎返回的标题与片段生成，未逐篇打开原文核验；请以原文链接为准。")
    lines.append("")
    return "\n".join(lines).rstrip() + "\n"
