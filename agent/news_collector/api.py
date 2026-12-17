"""新闻收集 HTTP 路由。"""

from __future__ import annotations

from fastapi import APIRouter, Query

from agent.news_collector.service import (
    get_news_collector_job,
    list_news_collector_jobs,
    start_news_collector_job,
)
from core.api import err, ok

router = APIRouter()


@router.post("/api/ai/news-collector")
def ai_start_news_collector(
    company: str = Query("", description="公司名称或代码（自动选取最新影响因素报告）"),
    filename: str = Query("", description="影响因素报告文件名"),
):
    company = company.strip()
    filename = filename.strip()
    if not company and not filename:
        return err("缺少参数 company 或 filename", 400)
    try:
        job = start_news_collector_job(company=company, filename=filename)
        return ok(job)
    except FileNotFoundError as exc:
        return err(str(exc), 404)
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/api/ai/news-collector/jobs")
def ai_list_news_collector_jobs():
    try:
        return ok(list_news_collector_jobs())
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/api/ai/news-collector/{job_id}")
def ai_get_news_collector_job(job_id: str, full: str = Query("0", description="1=返回完整报告与新闻列表")):
    job = get_news_collector_job(job_id.strip(), include_full_result=full == "1")
    if not job:
        return err("任务不存在", 404)
    return ok(job)
