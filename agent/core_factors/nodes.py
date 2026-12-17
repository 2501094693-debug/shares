"""影响因素分析智能体 — 节点实现。

流程只做「完整识别 + 结构化分析」，不打分、不排序、不筛选。
"""

from __future__ import annotations

import json
import re
from datetime import date
from typing import Any

from langchain_core.messages import HumanMessage, SystemMessage

from agent.config import REPORTS_DIR
from agent.core_factors.prompts import (
    AUDIT_SYSTEM,
    EXTRACT_SYSTEM,
    WRITE_SYSTEM,
    build_analysis_header,
    build_audit_user_prompt,
    build_extract_user_prompt,
    build_write_user_prompt,
)
from agent.core_factors.report_source import resolve_report
from agent.core_factors.state import CoreFactorState
from agent.tools.llm import get_llm
from agent.tools.progress import report as emit_progress

DIMENSION_ORDER = [
    "需求与行业",
    "商业模式与盈利",
    "护城河与竞争",
    "增长与产能",
    "成本与供应链",
    "政策与监管",
    "技术变革",
    "管理层与执行",
    "财务与资本配置",
    "风险与约束",
]
_DIMENSION_INDEX = {name: idx for idx, name in enumerate(DIMENSION_ORDER)}

_DIRECTIONS = {"正面", "负面", "双向", "中性"}
_STATES = {"改善", "恶化", "稳定", "不明"}
_TIME_SCALES = {"短期", "中期", "长期"}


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
    return [str(item).strip() for item in value if str(item or "").strip()]


def _normalize_time_scale(value: Any) -> str:
    text = str(value or "").strip()
    if text in _TIME_SCALES:
        return text
    if "短" in text:
        return "短期"
    if "长" in text:
        return "长期"
    return "中期"


def _normalize_factors(raw: Any) -> list[dict[str, Any]]:
    if isinstance(raw, dict):
        raw = raw.get("factors") or raw.get("missing_factors") or []
    if not isinstance(raw, list):
        return []

    factors: list[dict[str, Any]] = []
    for item in raw:
        if not isinstance(item, dict):
            continue
        name = str(item.get("name") or "").strip()
        if not name:
            continue
        direction = str(item.get("direction") or "中性").strip()
        if direction not in _DIRECTIONS:
            direction = "中性"
        state = str(item.get("current_state") or "不明").strip()
        if state not in _STATES:
            state = "不明"
        factors.append(
            {
                "name": name,
                "dimension": str(item.get("dimension") or "风险与约束").strip(),
                "direction": direction,
                "time_scale": _normalize_time_scale(item.get("time_scale")),
                "mechanism": str(item.get("mechanism") or "").strip(),
                "evidence": _str_list(item.get("evidence")),
                "current_state": state,
                "trend": str(item.get("trend") or "").strip(),
                "leading_indicators": _str_list(item.get("leading_indicators")),
                "counter_conditions": str(item.get("counter_conditions") or "").strip(),
                "financial_link": str(item.get("financial_link") or "").strip(),
            }
        )
    return factors


def _factor_key(name: str) -> str:
    return re.sub(r"[\s，。、,.;；:：（）()\-—_]+", "", name).lower()


def _merge_factors(*groups: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """按因素名去重合并，并保持稳定顺序。"""
    merged: dict[str, dict[str, Any]] = {}
    for group in groups:
        for factor in group:
            key = _factor_key(factor["name"])
            if not key:
                continue
            existing = merged.get(key)
            if existing is None:
                merged[key] = dict(factor)
                continue
            for field in ("evidence", "leading_indicators"):
                combined = existing.get(field) or []
                for item in factor.get(field) or []:
                    if item not in combined:
                        combined.append(item)
                existing[field] = combined
    return list(merged.values())


def _order_by_dimension(factors: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return sorted(
        factors,
        key=lambda f: _DIMENSION_INDEX.get(f.get("dimension", ""), len(DIMENSION_ORDER)),
    )


def _dedupe_strings(values: list[str]) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for value in values:
        text = str(value or "").strip()
        if text and text not in seen:
            seen.add(text)
            out.append(text)
    return out


def load_report(state: CoreFactorState) -> dict[str, Any]:
    """定位并读取业务简述报告，解析公司元信息。"""
    emit_progress("cf_load", "正在读取业务简述报告…", phase="report_load", status="running")

    info = resolve_report(
        filename=state.get("report_filename", ""),
        company=state.get("company", ""),
        report_path=state.get("report_path", ""),
        report_text=state.get("report_text", ""),
    )
    text = info["text"]
    if len(text.strip()) < 100:
        raise ValueError(f"业务简述报告内容过短，无法分析: {info['filename']}")

    stock_name = info.get("stock_name") or state.get("stock_name") or state.get("company") or ""
    stock_code = info.get("stock_code") or state.get("stock_code") or ""
    cutoff = info.get("data_cutoff_date") or state.get("data_cutoff_date") or ""

    emit_progress(
        "cf_load",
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
        "data_cutoff_date": cutoff,
        "analysis_date": date.today().isoformat(),
    }


def extract_factors(state: CoreFactorState) -> dict[str, Any]:
    """LLM 全维度提炼影响因素（不打分、不筛选）。"""
    emit_progress("cf_extract", "正在全维度提炼影响因素…", phase="factor_extract", status="running")

    prompt = build_extract_user_prompt(
        stock_name=state.get("stock_name", ""),
        stock_code=state.get("stock_code", ""),
        data_cutoff_date=state.get("data_cutoff_date", ""),
        report_filename=state.get("report_filename", ""),
        report_text=state.get("report_text", ""),
    )
    llm = get_llm()
    response = llm.invoke([SystemMessage(content=EXTRACT_SYSTEM), HumanMessage(content=prompt)])
    payload = _parse_json_object(_message_text(response))

    factors = _normalize_factors(payload.get("factors"))
    if not factors:
        raise ValueError("模型未提炼出有效因素，请检查报告内容或重试")

    emit_progress(
        "cf_extract",
        f"初步提炼出 {len(factors)} 个因素",
        phase="factor_extract_done",
        status="done",
    )
    return {
        "candidates": factors,
        "coverage_notes": _str_list(payload.get("coverage_notes")),
        "report_gaps": _str_list(payload.get("report_gaps")),
        "one_line_read": str(payload.get("one_line_read") or "").strip(),
    }


def audit_coverage(state: CoreFactorState) -> dict[str, Any]:
    """LLM 覆盖度复查，补充遗漏因素；随后去重并按维度整理。"""
    emit_progress("cf_audit", "正在复查维度覆盖并补充遗漏…", phase="factor_audit", status="running")

    existing = state.get("candidates") or []
    prompt = build_audit_user_prompt(
        stock_name=state.get("stock_name", ""),
        report_filename=state.get("report_filename", ""),
        existing_factors_json=json.dumps(existing, ensure_ascii=False, indent=2),
        report_text=state.get("report_text", ""),
    )
    llm = get_llm()
    response = llm.invoke([SystemMessage(content=AUDIT_SYSTEM), HumanMessage(content=prompt)])
    payload = _parse_json_object(_message_text(response))

    missing = _normalize_factors(payload.get("missing_factors"))
    factors = _order_by_dimension(_merge_factors(existing, missing))
    coverage_notes = _dedupe_strings(
        list(state.get("coverage_notes") or []) + _str_list(payload.get("coverage_notes"))
    )

    emit_progress(
        "cf_audit",
        f"复查完成：补充 {len(missing)} 个遗漏，共 {len(factors)} 个因素",
        phase="factor_audit_done",
        status="done",
    )
    return {
        "factors": factors,
        "coverage_notes": coverage_notes,
    }


def write_analysis(state: CoreFactorState) -> dict[str, Any]:
    """LLM 按维度完整撰写影响因素分析报告。"""
    emit_progress("cf_write", "正在撰写影响因素分析…", phase="factor_write", status="running")

    factors_json = json.dumps(state.get("factors") or [], ensure_ascii=False, indent=2)
    prompt = build_write_user_prompt(
        stock_name=state.get("stock_name", ""),
        stock_code=state.get("stock_code", ""),
        data_cutoff_date=state.get("data_cutoff_date", ""),
        report_filename=state.get("report_filename", ""),
        one_line_read=state.get("one_line_read", ""),
        report_gaps=state.get("report_gaps") or [],
        coverage_notes=state.get("coverage_notes") or [],
        factors_json=factors_json,
        report_text=state.get("report_text", ""),
    )
    llm = get_llm()
    response = llm.invoke([SystemMessage(content=WRITE_SYSTEM), HumanMessage(content=prompt)])
    body = _message_text(response).strip()

    header = build_analysis_header(
        stock_name=state.get("stock_name", ""),
        stock_code=state.get("stock_code", ""),
        report_filename=state.get("report_filename", ""),
        data_cutoff_date=state.get("data_cutoff_date", ""),
        analysis_date=state.get("analysis_date") or date.today().isoformat(),
    )
    analysis = header + body

    emit_progress(
        "cf_write",
        f"分析完成（约 {len(analysis)} 字）",
        phase="factor_write_done",
        status="done",
    )
    return {"analysis": analysis}


def save_analysis(state: CoreFactorState) -> dict[str, Any]:
    """保存影响因素分析报告。"""
    emit_progress("cf_save", "正在保存分析报告…", phase="save_file", status="running")

    stock_name = state.get("stock_name") or state.get("company") or "公司"
    cutoff = state.get("data_cutoff_date") or date.today().isoformat()
    safe_name = re.sub(r"[^\w\u4e00-\u9fff-]", "_", stock_name)
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    path = REPORTS_DIR / f"{safe_name}影响因素_{cutoff.replace('-', '')}.md"
    path.write_text(state.get("analysis", ""), encoding="utf-8")

    emit_progress("cf_save", f"已保存至 {path.name}", phase="done", status="done")
    return {"output_path": str(path)}
