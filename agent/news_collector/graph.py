"""新闻收集智能体 — LangGraph 工作流。"""

from __future__ import annotations

from langgraph.graph import END, START, StateGraph

from agent.news_collector.nodes import (
    classify_news,
    collect_news,
    load_factors_report,
    plan_queries,
    save_report,
)
from agent.news_collector.state import NewsCollectorState


def build_graph() -> StateGraph:
    """流程: 读取影响因素报告 → 规划检索词 → 收集新闻 → 筛选归类 → 生成报告。"""
    graph = StateGraph(NewsCollectorState)

    graph.add_node("load", load_factors_report)
    graph.add_node("plan", plan_queries)
    graph.add_node("collect", collect_news)
    graph.add_node("classify", classify_news)
    graph.add_node("save", save_report)

    graph.add_edge(START, "load")
    graph.add_edge("load", "plan")
    graph.add_edge("plan", "collect")
    graph.add_edge("collect", "classify")
    graph.add_edge("classify", "save")
    graph.add_edge("save", END)

    return graph


def compile_app():
    return build_graph().compile()
