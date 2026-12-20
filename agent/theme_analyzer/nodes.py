"""题材热点解析智能体 — 节点实现。"""

from __future__ import annotations

import json
import logging
import re
from datetime import date
from typing import Any

from langchain_core.messages import HumanMessage, SystemMessage

from agent.config import LLM_MODEL, REPORTS_DIR
from agent.theme_analyzer.data_fetcher import fetch_theme_data
from agent.theme_analyzer.prompts import (
    ANALYZER_SYSTEM,
    build_analyzer_user_prompt,
    build_single_point_prompt,
    build_single_theme_prompt,
    extract_json,
)
from agent.theme_analyzer.state import ThemeAnalyzerState
from agent.tools.llm import get_llm
from agent.tools.progress import report as emit_progress

logger = logging.getLogger(__name__)

_LEVELS = ("高", "中", "偏弱", "弱")
_HORIZONS = ("短线", "中线", "长线")


def _as_int(value: Any, default: int = 50) -> int:
    try:
        num = int(round(float(value)))
    except (TypeError, ValueError):
        return default
    return max(0, min(100, num))


def _as_list(value: Any, limit: int = 4) -> list[str]:
    if isinstance(value, str):
        value = [value]
    if not isinstance(value, list):
        return []
    out = [str(v).strip() for v in value if str(v).strip()]
    return out[:limit]


def _level_from_score(score: int, raw_level: Any) -> str:
    text = str(raw_level or "").strip()
    if text in _LEVELS:
        return text
    if score >= 80:
        return "高"
    if score >= 55:
        return "中"
    if score >= 30:
        return "偏弱"
    return "弱"


def normalize_speculation(raw: Any) -> dict[str, Any]:
    raw = raw if isinstance(raw, dict) else {}
    score = _as_int(raw.get("score"))
    level = _level_from_score(score, raw.get("level"))
    horizon = str(raw.get("horizon") or "").strip()
    if horizon not in _HORIZONS:
        horizon = "中线"
    return {
        "score": score,
        "level": level,
        "horizon": horizon,
        "reason": str(raw.get("reason") or "").strip(),
        "catalysts": _as_list(raw.get("catalysts")),
        "risks": _as_list(raw.get("risks")),
    }


def normalize_theme_analysis(
    raw: dict[str, Any],
    fallback_name: str,
    source_item: dict[str, Any] | None = None,
) -> dict[str, Any]:
    src = source_item or {}
    leaders = []
    for row in src.get("leaders") or []:
        if isinstance(row, dict) and str(row.get("name") or "").strip():
            leaders.append(
                {
                    "name": str(row.get("name") or "").strip(),
                    "zdf": str(row.get("zdf") or "").strip(),
                }
            )
    labels = [str(x) for x in (src.get("labels") or []) if str(x).strip()]
    return {
        "name": str(raw.get("name") or fallback_name).strip() or fallback_name,
        "explain": str(raw.get("explain") or "").strip(),
        "speculation": normalize_speculation(raw.get("speculation")),
        "labels": labels,
        "related": bool(src.get("related")),
        "board_zdf": str(src.get("board_zdf") or "").strip(),
        "leaders": leaders[:5],
    }


def normalize_point_analysis(
    raw: dict[str, Any],
    fallback_title: str,
    source_item: dict[str, Any] | None = None,
) -> dict[str, Any]:
    src = source_item or {}
    return {
        "title": str(raw.get("title") or fallback_title).strip() or fallback_title,
        "explain": str(raw.get("explain") or "").strip(),
        "speculation": normalize_speculation(raw.get("speculation")),
        "update_date": str(src.get("update_date") or "").strip(),
    }


def init_stock(state: ThemeAnalyzerState) -> dict:
    """确认股票代码与名称（名称由采集阶段回填）。"""
    code = str(state.get("code") or "").strip()
    if not code:
        raise ValueError("缺少股票代码 code")
    emit_progress("ta_init", f"准备解析 {code} 的题材热点…", phase="resolve", status="running")
    emit_progress("ta_init", f"已确认代码 {code}", phase="done", status="done")
    return {"data_cutoff_date": date.today().isoformat(), "stock_code": code}


def fetch_data(state: ThemeAnalyzerState) -> dict:
    code = state.get("stock_code") or state.get("code") or ""
    emit_progress("ta_fetch", "正在采集相关题材与题材要点…", phase="fetch_data", status="running")
    try:
        pack = fetch_theme_data(code)
    except Exception as exc:  # noqa: BLE001
        emit_progress("ta_fetch", f"题材采集失败：{exc}", phase="failed", status="failed", level="error")
        raise

    themes = pack.get("themes") or []
    points = pack.get("key_points") or []
    if not pack.get("data_available"):
        emit_progress("ta_fetch", "未获取到任何题材数据", phase="fetch_data_done", status="done")
    else:
        emit_progress(
            "ta_fetch",
            f"采集完成：{len(themes)} 个概念题材、{len(points)} 条题材要点",
            phase="fetch_data_done",
            status="done",
        )

    return {
        "stock_code": pack.get("code") or code,
        "stock_name": pack.get("name") or "",
        "stock_market": pack.get("market") or "",
        "themes": themes,
        "key_points": points,
        "sources_used": [f"同花顺 F10 · 概念题材 + 题材要点（{pack.get('source', 'tonghuashun')}）"],
        "data_available": bool(pack.get("data_available")),
    }


def _batch_analyze(stock_name: str, stock_code: str, themes, points) -> dict[str, Any]:
    llm = get_llm()
    prompt = build_analyzer_user_prompt(stock_name, stock_code, themes, points)
    response = llm.invoke(
        [SystemMessage(content=ANALYZER_SYSTEM), HumanMessage(content=prompt)]
    )
    payload = extract_json(response.content or "")
    if not isinstance(payload, dict):
        raise ValueError("批次解析结果不是 JSON 对象")
    return payload


def _single_theme(stock_name: str, stock_code: str, item: dict[str, Any]) -> dict[str, Any]:
    llm = get_llm()
    resp = llm.invoke(
        [
            SystemMessage(content=ANALYZER_SYSTEM),
            HumanMessage(content=build_single_theme_prompt(stock_name, stock_code, item)),
        ]
    )
    payload = extract_json(resp.content or "")
    return normalize_theme_analysis(
        payload if isinstance(payload, dict) else {}, item.get("name", ""), item
    )


def _single_point(stock_name: str, stock_code: str, item: dict[str, Any]) -> dict[str, Any]:
    llm = get_llm()
    resp = llm.invoke(
        [
            SystemMessage(content=ANALYZER_SYSTEM),
            HumanMessage(content=build_single_point_prompt(stock_name, stock_code, item)),
        ]
    )
    payload = extract_json(resp.content or "")
    return normalize_point_analysis(
        payload if isinstance(payload, dict) else {}, item.get("title", ""), item
    )


def analyze(state: ThemeAnalyzerState) -> dict:
    """一次批量研判所有题材/要点，失败则逐条兜底。"""
    themes = state.get("themes") or []
    points = state.get("key_points") or []
    stock_name = state.get("stock_name") or state.get("stock_code") or ""
    stock_code = state.get("stock_code") or ""

    if not themes and not points:
        emit_progress("ta_analyze", "无可解析题材", phase="done", status="done")
        return {"analysis_themes": [], "analysis_points": [], "report_markdown": ""}

    emit_progress(
        "ta_analyze",
        f"正在研判 {len(themes)} 个题材、{len(points)} 条要点（模型 {LLM_MODEL}）…",
        phase="llm",
        status="running",
    )

    analysis_themes: list[dict[str, Any]] = []
    analysis_points: list[dict[str, Any]] = []

    try:
        payload = _batch_analyze(stock_name, stock_code, themes, points)
        raw_themes = payload.get("themes") if isinstance(payload.get("themes"), list) else []
        raw_points = payload.get("key_points") if isinstance(payload.get("key_points"), list) else []
        if themes and len(raw_themes) != len(themes):
            raise ValueError("题材条数与输入不一致")
        if points and len(raw_points) != len(points):
            raise ValueError("要点条数与输入不一致")
        for i, item in enumerate(themes):
            row = raw_themes[i] if i < len(raw_themes) and isinstance(raw_themes[i], dict) else {}
            analysis_themes.append(normalize_theme_analysis(row, item.get("name", ""), item))
        for i, item in enumerate(points):
            row = raw_points[i] if i < len(raw_points) and isinstance(raw_points[i], dict) else {}
            analysis_points.append(normalize_point_analysis(row, item.get("title", ""), item))
        emit_progress("ta_analyze", "批量研判完成", phase="llm_done", status="done")
    except Exception as exc:  # noqa: BLE001
        logger.warning("批量研判失败，转逐条解析: %s", exc)
        emit_progress("ta_analyze", f"批量解析失败，改为逐条研判：{exc}", phase="llm")

        for idx, item in enumerate(themes, 1):
            emit_progress("ta_analyze", f"研判题材 {idx}/{len(themes)}：{item.get('name', '')}", phase="llm")
            try:
                analysis_themes.append(_single_theme(stock_name, stock_code, item))
            except Exception as err:  # noqa: BLE001
                logger.warning("题材 %s 研判失败: %s", item.get("name"), err)
                analysis_themes.append(
                    {"name": item.get("name", ""), "explain": "", "speculation": normalize_speculation({})}
                )

        for idx, item in enumerate(points, 1):
            emit_progress("ta_analyze", f"研判要点 {idx}/{len(points)}：{item.get('title', '')}", phase="llm")
            try:
                analysis_points.append(_single_point(stock_name, stock_code, item))
            except Exception as err:  # noqa: BLE001
                logger.warning("要点 %s 研判失败: %s", item.get("title"), err)
                analysis_points.append(
                    {"title": item.get("title", ""), "explain": "", "speculation": normalize_speculation({})}
                )
        emit_progress("ta_analyze", "逐条研判完成", phase="llm_done", status="done")

    report = render_markdown(state, analysis_themes, analysis_points)
    return {
        "analysis_themes": analysis_themes,
        "analysis_points": analysis_points,
        "report_markdown": report,
    }


def _spec_block(spec: dict[str, Any]) -> str:
    score = spec.get("score", 0)
    level = spec.get("level", "")
    horizon = spec.get("horizon", "")
    lines = [f"**炒作可能：{level}（{score}/100，{horizon}）**"]
    if spec.get("reason"):
        lines.append(f"- 判断依据：{spec['reason']}")
    if spec.get("catalysts"):
        lines.append("- 催化/看点：" + "；".join(spec["catalysts"]))
    if spec.get("risks"):
        lines.append("- 风险/证伪：" + "；".join(spec["risks"]))
    return "\n".join(lines)


def render_markdown(
    state: ThemeAnalyzerState,
    themes: list[dict[str, Any]],
    points: list[dict[str, Any]],
) -> str:
    name = state.get("stock_name") or state.get("stock_code") or ""
    code = state.get("stock_code") or ""
    cutoff = state.get("data_cutoff_date") or date.today().isoformat()

    high = sum(1 for t in themes + points if t["speculation"]["level"] == "高")
    lines = [
        f"# {name} 题材热点解析",
        "",
        f"> 代码: {code} | 数据截止: {cutoff} | "
        f"概念题材 {len(themes)} 个 · 题材要点 {len(points)} 条 | 高炒作可能 {high} 个",
        "",
        "> 本报告仅供研究参考，不构成任何买卖建议。",
        "",
    ]

    if themes:
        lines.append("## 一、相关概念题材")
        lines.append("")
        for i, t in enumerate(themes, 1):
            lines.append(f"### {i}. {t['name']}")
            lines.append("")
            lines.append(t.get("explain") or "（暂无解释）")
            lines.append("")
            lines.append(_spec_block(t["speculation"]))
            lines.append("")

    if points:
        lines.append("## 二、题材要点")
        lines.append("")
        for i, p in enumerate(points, 1):
            lines.append(f"### {i}. {p['title']}")
            lines.append("")
            lines.append(p.get("explain") or "（暂无解释）")
            lines.append("")
            lines.append(_spec_block(p["speculation"]))
            lines.append("")

    if not themes and not points:
        lines.append("（未获取到题材数据）")
        lines.append("")

    return "\n".join(lines)


def save_report(state: ThemeAnalyzerState) -> dict:
    name = state.get("stock_name") or state.get("stock_code") or "未知"
    cutoff = (state.get("data_cutoff_date") or date.today().isoformat()).replace("-", "")
    safe_name = re.sub(r"[^\w\u4e00-\u9fff-]", "_", name)
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    path = REPORTS_DIR / f"{safe_name}题材热点解析_{cutoff}.md"

    emit_progress("ta_save", "正在保存解析报告…", phase="save_file", status="running")
    path.write_text(state.get("report_markdown") or "", encoding="utf-8")

    # 同目录写一份结构化 JSON（同名 .json），供前端「回看历史」时还原卡片样式
    sidecar = path.with_suffix(".json")
    try:
        payload = {
            "stock_name": state.get("stock_name") or "",
            "stock_code": state.get("stock_code") or "",
            "data_cutoff_date": state.get("data_cutoff_date") or "",
            "themes": state.get("analysis_themes") or [],
            "key_points": state.get("analysis_points") or [],
        }
        sidecar.write_text(
            json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8"
        )
    except Exception as exc:  # noqa: BLE001
        logger.info("题材热点解析 JSON sidecar 写入失败 %s: %s", sidecar.name, exc)

    emit_progress("ta_save", f"已保存至 {path.name}", phase="done", status="done")
    return {"report_path": str(path)}
