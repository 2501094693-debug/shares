"""影响因素分析智能体 — LangGraph 工作流。"""

from __future__ import annotations

from langgraph.graph import END, START, StateGraph

from agent.core_factors.nodes import (
    audit_coverage,
    extract_factors,
    load_report,
    save_analysis,
    write_analysis,
)
from agent.core_factors.state import CoreFactorState


def build_graph() -> StateGraph:
    """流程: 读取业务简述 → 全维度提炼 → 覆盖度复查 → 撰写分析 → 保存。"""
    graph = StateGraph(CoreFactorState)

    graph.add_node("load", load_report)
    graph.add_node("extract", extract_factors)
    graph.add_node("audit", audit_coverage)
    graph.add_node("write", write_analysis)
    graph.add_node("save", save_analysis)

    graph.add_edge(START, "load")
    graph.add_edge("load", "extract")
    graph.add_edge("extract", "audit")
    graph.add_edge("audit", "write")
    graph.add_edge("write", "save")
    graph.add_edge("save", END)

    return graph


def compile_app():
    return build_graph().compile()
