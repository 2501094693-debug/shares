"""影响因素分析智能体 — 状态定义。"""

from __future__ import annotations

from typing import TypedDict


class CoreFactorState(TypedDict):
    """影响因素分析工作流状态。"""

    company: str
    report_filename: str
    report_path: str
    report_text: str

    stock_code: str
    stock_name: str
    data_cutoff_date: str
    analysis_date: str

    candidates: list[dict]
    factors: list[dict]
    coverage_notes: list[str]
    report_gaps: list[str]
    one_line_read: str

    analysis: str
    output_path: str
