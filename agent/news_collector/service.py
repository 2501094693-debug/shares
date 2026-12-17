"""新闻收集任务编排：后台运行 LangGraph，跟踪进度。"""

from __future__ import annotations

import logging
import os
import threading
import traceback
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from agent.news_collector.report_source import resolve_factor_report

logger = logging.getLogger(__name__)

_jobs: dict[str, dict[str, Any]] = {}
_lock = threading.Lock()


def _now_iso() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def _ensure_ai_deps() -> None:
    try:
        import langgraph  # noqa: F401
    except ImportError:
        raise RuntimeError(
            "缺少 AI 依赖 langgraph（需要 >=1.0）。请在当前 Python 环境执行：\n"
            "  pip install -r requirements.txt\n"
            "或：pip install \"langgraph>=1.0\" langchain langchain-openai python-dotenv"
        ) from None


def _run_news_collector_job(job_id: str, initial_state: dict[str, Any]) -> None:
    job = _jobs[job_id]
    try:
        _ensure_ai_deps()
        from agent.news_collector.graph import compile_app
        from agent.tools.progress import bind

        bind(job, _lock)
        app = compile_app()

        result: dict[str, Any] = {}
        for event in app.stream(initial_state, stream_mode="updates"):
            for _node, update in event.items():
                result.update(update)

        job["status"] = "completed"
        analysis = result.get("analysis") or ""
        job["result"] = {
            "report_path": result.get("output_path", ""),
            "analysis": analysis,
            "report": analysis,
            "source_report": initial_state.get("report_filename", ""),
            "stock_code": result.get("stock_code") or initial_state.get("stock_code", ""),
            "stock_name": result.get("stock_name") or initial_state.get("stock_name", ""),
            "report_date": result.get("report_date") or initial_state.get("report_date", ""),
            "collect_date": result.get("collect_date") or initial_state.get("collect_date", ""),
            "overview": result.get("overview", ""),
            "queries": result.get("queries", []),
            "engines_used": result.get("engines_used", []),
            "search_errors": result.get("search_errors", []),
            "raw_count": len(result.get("raw_news") or []),
            "news_count": len(result.get("news_items") or []),
            "news_items": result.get("news_items", []),
            "unmatched_factors": result.get("unmatched_factors", []),
        }
        job["current"] = {
            "node": "",
            "label": "全部完成",
            "phase": "done",
            "phase_label": "已完成",
            "message": "新闻收集已完成",
            "at": _now_iso(),
        }
        job["updated_at"] = _now_iso()
    except Exception as exc:  # noqa: BLE001
        logger.exception("新闻收集任务 %s 失败: %s", job_id, exc)
        job["status"] = "failed"
        job["error"] = str(exc)
        job["traceback"] = traceback.format_exc()
        job["updated_at"] = _now_iso()
        try:
            from agent.tools.progress import report as emit_progress

            emit_progress(
                "nc_save",
                f"任务失败：{exc}",
                phase="failed",
                status="failed",
                level="error",
            )
        except Exception:  # noqa: BLE001
            pass
    finally:
        try:
            from agent.tools.progress import unbind

            unbind()
        except Exception:  # noqa: BLE001
            pass


def start_news_collector_job(
    *,
    filename: str = "",
    company: str = "",
    report_path: str = "",
) -> dict[str, Any]:
    filename = (filename or "").strip()
    company = (company or "").strip()
    report_path = (report_path or "").strip()

    if not filename and not company and not report_path:
        raise ValueError("缺少影响因素报告文件名或公司名称")

    if not os.getenv("OPENAI_API_KEY"):
        raise ValueError("未配置 OPENAI_API_KEY，无法启动新闻收集")

    _ensure_ai_deps()

    info = resolve_factor_report(filename=filename, company=company, report_path=report_path)

    from agent.tools.progress import init_news_collector_agents

    job_id = uuid.uuid4().hex[:12]
    source_report = info["filename"]
    stock = {"code": info.get("stock_code", ""), "name": info.get("stock_name", "")}
    display_company = info.get("stock_name") or company or Path(source_report).stem

    job = {
        "id": job_id,
        "company": display_company,
        "type": "news_collector",
        "source_report": source_report,
        "status": "running",
        "progress": [],
        "agents": init_news_collector_agents(),
        "activity_log": [],
        "current": None,
        "result": None,
        "error": None,
        "stock": stock,
        "created_at": _now_iso(),
        "updated_at": _now_iso(),
    }
    with _lock:
        _jobs[job_id] = job

    initial_state = {
        "company": company or display_company,
        "report_filename": source_report,
        "report_path": info.get("path", ""),
        "report_text": info["text"],
        "stock_code": stock["code"],
        "stock_name": stock["name"],
        "report_date": info.get("report_date", ""),
        "source_brief": info.get("source_brief", ""),
    }

    thread = threading.Thread(
        target=_run_news_collector_job,
        args=(job_id, initial_state),
        daemon=True,
        name=f"ai-news-collector-{job_id}",
    )
    thread.start()
    return public_news_collector_job(job)


def list_news_collector_jobs(*, limit: int = 20) -> list[dict[str, Any]]:
    with _lock:
        jobs = list(_jobs.values())
    running = [job for job in jobs if job.get("status") == "running"]
    others = [job for job in jobs if job.get("status") != "running"]
    running.sort(key=lambda job: job.get("updated_at") or "", reverse=True)
    others.sort(key=lambda job: job.get("updated_at") or "", reverse=True)
    return [
        public_news_collector_job(job, include_full_result=False)
        for job in (running + others)[: max(1, limit)]
    ]


def get_news_collector_job(job_id: str, *, include_full_result: bool = True) -> dict[str, Any] | None:
    with _lock:
        job = _jobs.get(job_id)
        if not job:
            return None
        snapshot = job
    return public_news_collector_job(snapshot, include_full_result=include_full_result)


def public_news_collector_job(
    job: dict[str, Any], *, include_full_result: bool = True
) -> dict[str, Any]:
    activity_log = job.get("activity_log") or []
    if len(activity_log) > 120:
        activity_log = activity_log[-120:]

    out = {
        "id": job["id"],
        "company": job["company"],
        "type": "news_collector",
        "source_report": job.get("source_report", ""),
        "status": job["status"],
        "agents": job.get("agents", {}),
        "activity_log": activity_log,
        "current": job.get("current"),
        "stock": job.get("stock"),
        "created_at": job.get("created_at"),
        "updated_at": job.get("updated_at"),
    }
    if job["status"] == "completed" and job.get("result"):
        result = job["result"]
        filename = Path(result.get("report_path") or "").name
        if include_full_result:
            out["result"] = {**result, "filename": filename}
        else:
            out["result"] = {
                "report_path": result.get("report_path", ""),
                "filename": filename,
                "source_report": result.get("source_report", ""),
                "stock_code": result.get("stock_code", ""),
                "stock_name": result.get("stock_name", ""),
                "news_count": result.get("news_count", 0),
                "ready": True,
            }
    if job["status"] == "failed":
        out["error"] = job.get("error", "未知错误")
    return out
