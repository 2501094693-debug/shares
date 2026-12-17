"""线程内进度上报：供 LangGraph 节点与采集逻辑写入当前任务状态。"""

from __future__ import annotations

import threading
from datetime import datetime, timezone
from typing import Any

_lock = threading.Lock()
_job: dict[str, Any] | None = None

AGENT_LABELS: dict[str, str] = {
    "be_init": "解析公司",
    "be_fetch": "采集资料",
    "be_explain": "生成简述",
    "be_save": "保存报告",
    "cf_load": "读取报告",
    "cf_extract": "提炼因素",
    "cf_audit": "覆盖度复查",
    "cf_write": "撰写分析",
    "cf_save": "保存报告",
    "nc_load": "读取因素报告",
    "nc_plan": "规划检索词",
    "nc_collect": "收集新闻",
    "nc_classify": "筛选归类",
    "nc_save": "生成报告",
}

PHASE_LABELS: dict[str, str] = {
    "start": "启动",
    "resolve": "解析标的",
    "fetch_data": "采集数据",
    "fetch_section": "采集数据",
    "fetch_pdf": "抽取公告 PDF",
    "fetch_data_done": "数据采集完成",
    "llm": "LLM 生成",
    "llm_done": "生成完成",
    "report_load": "读取报告",
    "report_load_done": "报告已读取",
    "factor_extract": "提炼因素",
    "factor_extract_done": "因素提炼完成",
    "factor_audit": "覆盖度复查",
    "factor_audit_done": "复查完成",
    "factor_write": "撰写分析",
    "factor_write_done": "分析完成",
    "news_plan": "规划检索词",
    "news_plan_done": "检索词已规划",
    "news_collect": "收集新闻",
    "news_collect_done": "新闻收集完成",
    "news_classify": "筛选归类",
    "news_classify_done": "筛选归类完成",
    "analyze": "规则分析",
    "save_file": "写入文件",
    "skip": "跳过",
    "done": "已完成",
    "failed": "失败",
}

ALL_AGENTS = ["be_init", "be_fetch", "be_explain", "be_save"]
CORE_FACTOR_AGENTS = ["cf_load", "cf_extract", "cf_audit", "cf_write", "cf_save"]
NEWS_COLLECTOR_AGENTS = ["nc_load", "nc_plan", "nc_collect", "nc_classify", "nc_save"]


def normalize_node(node: str) -> str:
    return (node or "").replace("-", "_")


def bind(job: dict[str, Any], lock: threading.Lock | None = None) -> None:
    global _job, _lock
    _job = job
    if lock is not None:
        _lock = lock


def unbind() -> None:
    global _job
    _job = None


def _now() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def init_agents_state(keys: list[str] | None = None) -> dict[str, dict[str, str]]:
    return {
        key: {
            "status": "pending",
            "phase": "",
            "message": "等待中",
            "updated_at": "",
        }
        for key in (keys or ALL_AGENTS)
    }


def init_business_explainer_agents() -> dict[str, dict[str, str]]:
    return init_agents_state(ALL_AGENTS)


def init_core_factor_agents() -> dict[str, dict[str, str]]:
    return init_agents_state(CORE_FACTOR_AGENTS)


def init_news_collector_agents() -> dict[str, dict[str, str]]:
    return init_agents_state(NEWS_COLLECTOR_AGENTS)


def report(
    node: str,
    message: str,
    *,
    phase: str = "",
    status: str = "running",
    level: str = "info",
) -> None:
    node_key = normalize_node(node)
    entry = {
        "node": node_key,
        "label": AGENT_LABELS.get(node_key, node_key),
        "phase": phase,
        "phase_label": PHASE_LABELS.get(phase, phase),
        "message": message,
        "status": status,
        "level": level,
        "at": _now(),
    }
    with _lock:
        if not _job:
            return
        log = _job.setdefault("activity_log", [])
        log.append(entry)
        if len(log) > 200:
            _job["activity_log"] = log[-200:]

        _job["current"] = {
            "node": node_key,
            "label": entry["label"],
            "phase": phase,
            "phase_label": entry["phase_label"],
            "message": message,
            "at": entry["at"],
        }

        agents = _job.setdefault("agents", {})
        if node_key in agents:
            agents[node_key] = {
                "status": status,
                "phase": phase,
                "phase_label": entry["phase_label"],
                "message": message,
                "updated_at": entry["at"],
            }
        _job["updated_at"] = entry["at"]
