"""题材热点解析 HTTP 路由。"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Body, Query

from agent.theme_analyzer.service import (
    analyze_payload,
    get_job,
    list_jobs,
    list_reports,
    read_report,
    start_theme_analysis,
)
from core.api import err, ok

router = APIRouter()


@router.post("/api/ai/theme-analysis")
def ai_start_theme_analysis(
    code: str = Query("", description="股票代码，如 600519"),
):
    """按股票代码启动题材热点解析（后台任务，前端轮询进度）。"""
    code = code.strip()
    if not code:
        return err("缺少参数 code", 400)
    try:
        return ok(start_theme_analysis(code))
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/api/ai/theme-analysis/jobs")
def ai_list_theme_jobs():
    try:
        return ok(list_jobs())
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/api/ai/theme-analysis/reports")
def ai_list_theme_reports():
    try:
        return ok(list_reports())
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/api/ai/theme-analysis/reports/{filename}")
def ai_get_theme_report(filename: str):
    try:
        content = read_report(filename)
        return ok({"filename": filename, "content": content})
    except FileNotFoundError as exc:
        return err(str(exc), 404)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/api/ai/theme-analysis/{job_id}")
def ai_get_theme_job(
    job_id: str,
    full: str = Query("0", description="1=返回完整研判结果与报告正文"),
):
    job = get_job(job_id.strip(), include_full_result=full == "1")
    if not job:
        return err("任务不存在", 404)
    return ok(job)


@router.post("/api/ai/theme-analysis/direct")
def ai_theme_analysis_direct(
    payload: dict[str, Any] = Body(
        ...,
        description="直接传入 themes 与 key_points 进行同步研判",
        examples=[
            {
                "stock_name": "贵州茅台",
                "stock_code": "600519",
                "themes": [{"name": "白酒", "long": "……", "related": True}],
                "key_points": [{"title": "要点一", "content": "……"}],
            }
        ],
    ),
):
    """直接接收「相关题材 + 题材要点」并同步返回研判（不建任务）。"""
    try:
        return ok(
            analyze_payload(
                stock_name=str(payload.get("stock_name") or "").strip(),
                stock_code=str(payload.get("stock_code") or payload.get("code") or "").strip(),
                themes=payload.get("themes") or payload.get("related_themes"),
                key_points=payload.get("key_points") or payload.get("points"),
            )
        )
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)
