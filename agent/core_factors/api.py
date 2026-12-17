"""影响因素分析 HTTP 路由。"""

from __future__ import annotations

from fastapi import APIRouter, Query

from agent.core_factors.service import (
    get_core_factor_job,
    list_core_factor_jobs,
    start_core_factor_job,
)
from core.api import err, ok

router = APIRouter()


@router.post("/api/ai/core-factors")
def ai_start_core_factors(
    company: str = Query("", description="公司名称或代码（自动选取最新业务简述报告）"),
    filename: str = Query("", description="业务简述报告文件名"),
):
    company = company.strip()
    filename = filename.strip()
    if not company and not filename:
        return err("缺少参数 company 或 filename", 400)
    try:
        job = start_core_factor_job(company=company, filename=filename)
        return ok(job)
    except FileNotFoundError as exc:
        return err(str(exc), 404)
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/api/ai/core-factors/jobs")
def ai_list_core_factor_jobs():
    try:
        return ok(list_core_factor_jobs())
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/api/ai/core-factors/{job_id}")
def ai_get_core_factor_job(job_id: str, full: str = Query("0", description="1=返回完整分析正文")):
    job = get_core_factor_job(job_id.strip(), include_full_result=full == "1")
    if not job:
        return err("任务不存在", 404)
    return ok(job)
