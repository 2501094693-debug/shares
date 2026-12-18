"""题材热点解析智能体 — LangGraph 工作流。"""

from __future__ import annotations

from langgraph.graph import END, START, StateGraph

from agent.theme_analyzer.nodes import analyze, fetch_data, init_stock, save_report
from agent.theme_analyzer.state import ThemeAnalyzerState


def build_graph() -> StateGraph:
    """流程: 初始化 → 采集题材/要点 → LLM 研判 → 保存报告。"""
    graph = StateGraph(ThemeAnalyzerState)

    graph.add_node("init", init_stock)
    graph.add_node("fetch", fetch_data)
    graph.add_node("analyze", analyze)
    graph.add_node("save", save_report)

    graph.add_edge(START, "init")
    graph.add_edge("init", "fetch")
    graph.add_edge("fetch", "analyze")
    graph.add_edge("analyze", "save")
    graph.add_edge("save", END)

    return graph


def compile_app():
    return build_graph().compile()
