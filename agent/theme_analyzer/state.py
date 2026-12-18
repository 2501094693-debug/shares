"""题材热点解析智能体 — 状态定义。"""

from __future__ import annotations

from typing import Any, TypedDict


class ThemeAnalyzerState(TypedDict, total=False):
    """单只股票的题材/要点热点解析工作流状态。"""

    code: str

    data_cutoff_date: str
    stock_code: str
    stock_name: str
    stock_market: str

    # 采集到的原始题材与题材要点
    themes: list[dict[str, Any]]
    key_points: list[dict[str, Any]]
    sources_used: list[str]
    data_available: bool

    # LLM 结构化研判结果
    analysis_themes: list[dict[str, Any]]
    analysis_points: list[dict[str, Any]]

    report_markdown: str
    report_path: str
