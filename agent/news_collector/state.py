"""新闻收集智能体 — 状态定义。"""

from __future__ import annotations

from typing import TypedDict


class NewsCollectorState(TypedDict):
    """新闻收集工作流状态。"""

    company: str
    report_filename: str
    report_path: str
    report_text: str

    stock_code: str
    stock_name: str
    report_date: str
    collect_date: str
    source_brief: str

    company_aliases: list[str]
    queries: list[dict]
    plan_notes: str

    raw_news: list[dict]
    engines_used: list[str]
    search_errors: list[str]

    news_items: list[dict]
    overview: str
    unmatched_factors: list[str]
    analysis_notes: str

    analysis: str
    output_path: str
