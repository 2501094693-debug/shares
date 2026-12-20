"""题材热点解析任务编排：后台运行 LangGraph，跟踪进度。"""

from __future__ import annotations

import json
import logging
import threading
import traceback
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from agent.config import REPORTS_DIR

logger = logging.getLogger(__name__)

_THEME_REPORT_TAGS = ("题材热点解析",)

_jobs: dict[str, dict[str, Any]] = {}
_lock = threading.Lock()


def _now_iso() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def _ensure_ai_deps() -> None:
    try:
        import langgraph  # noqa: F401
    except ImportError:
        raise RuntimeError(
            "缺少 AI 依赖 langgraph（需要 >=1.0）。请执行：pip install -r requirements.txt"
        ) from None


def _run_job(job_id: str, code: str) -> None:
    job = _jobs[job_id]
    try:
        _ensure_ai_deps()
        from agent.theme_analyzer.graph import compile_app
        from agent.tools.progress import bind, report as emit_progress, unbind

        bind(job, _lock)
        emit_progress("ta_init", f"启动题材热点解析：{code}", phase="start", status="running")

        app = compile_app()
        initial_state = {"code": code, "stock_code": code}

        result: dict[str, Any] = {}
        for event in app.stream(initial_state, stream_mode="updates"):
            for _node, update in event.items():
                if isinstance(update, dict):
                    result.update(update)

        job["status"] = "completed"
        job["result"] = {
            "report_path": result.get("report_path", ""),
            "stock_code": result.get("stock_code") or code,
            "stock_name": result.get("stock_name") or "",
            "themes": result.get("analysis_themes", []),
            "key_points": result.get("analysis_points", []),
            "report_markdown": result.get("report_markdown", ""),
            "sources_used": result.get("sources_used", []),
        }
        job["current"] = {
            "node": "",
            "label": "全部完成",
            "phase": "done",
            "phase_label": "已完成",
            "message": "题材热点解析已完成",
            "at": _now_iso(),
        }
        job["updated_at"] = _now_iso()
    except Exception as exc:  # noqa: BLE001
        logger.exception("题材热点解析任务 %s 失败: %s", job_id, exc)
        job["status"] = "failed"
        job["error"] = str(exc)
        job["traceback"] = traceback.format_exc()
        job["updated_at"] = _now_iso()
        try:
            from agent.tools.progress import report as emit_progress

            emit_progress("ta_analyze", f"任务失败：{exc}", phase="failed", status="failed", level="error")
        except Exception:
            pass
    finally:
        try:
            from agent.tools.progress import unbind

            unbind()
        except Exception:
            pass


def _new_job(code: str) -> dict[str, Any]:
    from agent.tools.progress import init_theme_analyzer_agents

    job_id = uuid.uuid4().hex[:12]
    job = {
        "id": job_id,
        "type": "theme_analysis",
        "code": code,
        "status": "running",
        "progress": [],
        "agents": init_theme_analyzer_agents(),
        "activity_log": [],
        "current": None,
        "result": None,
        "error": None,
        "created_at": _now_iso(),
        "updated_at": _now_iso(),
    }
    with _lock:
        _jobs[job_id] = job
    return job


def start_theme_analysis(code: str) -> dict[str, Any]:
    code = (code or "").strip()
    if not code:
        raise ValueError("缺少股票代码 code")

    import os

    if not os.getenv("OPENAI_API_KEY"):
        raise ValueError("未配置 OPENAI_API_KEY，无法启动题材热点解析")

    _ensure_ai_deps()
    job = _new_job(code)
    thread = threading.Thread(
        target=_run_job,
        args=(job["id"], code),
        daemon=True,
        name=f"ai-theme-{job['id']}",
    )
    thread.start()
    return public_job(job)


def list_jobs(*, limit: int = 20) -> list[dict[str, Any]]:
    with _lock:
        jobs = list(_jobs.values())
    running = [j for j in jobs if j.get("status") == "running"]
    others = [j for j in jobs if j.get("status") != "running"]
    running.sort(key=lambda j: j.get("updated_at") or "", reverse=True)
    others.sort(key=lambda j: j.get("updated_at") or "", reverse=True)
    return [
        public_job(j, include_full_result=False)
        for j in (running + others)[: max(1, limit)]
    ]


def get_job(job_id: str, *, include_full_result: bool = True) -> dict[str, Any] | None:
    with _lock:
        job = _jobs.get(job_id)
        if not job:
            return None
        snapshot = job
    return public_job(snapshot, include_full_result=include_full_result)


def public_job(job: dict[str, Any], *, include_full_result: bool = True) -> dict[str, Any]:
    activity_log = job.get("activity_log") or []
    if len(activity_log) > 120:
        activity_log = activity_log[-120:]

    out = {
        "id": job["id"],
        "type": "theme_analysis",
        "code": job.get("code"),
        "status": job["status"],
        "agents": job.get("agents", {}),
        "activity_log": activity_log,
        "current": job.get("current"),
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
                "stock_code": result.get("stock_code", ""),
                "stock_name": result.get("stock_name", ""),
                "ready": True,
            }
    if job["status"] == "failed":
        out["error"] = job.get("error", "未知错误")
    return out


def list_reports() -> list[dict[str, Any]]:
    """题材热点解析历史报告（与业务简述报告同目录）。"""
    if not REPORTS_DIR.exists():
        return []
    rows: list[dict[str, Any]] = []
    for path in sorted(
        REPORTS_DIR.glob("*.md"), key=lambda p: p.stat().st_mtime, reverse=True
    ):
        if not any(tag in path.name for tag in _THEME_REPORT_TAGS):
            continue
        stat = path.stat()
        rows.append(
            {
                "filename": path.name,
                "path": str(path),
                "size": stat.st_size,
                "modified_at": datetime.fromtimestamp(stat.st_mtime).isoformat(
                    timespec="seconds"
                ),
            }
        )
    return rows


def read_report(filename: str) -> str:
    safe = Path(filename).name
    path = REPORTS_DIR / safe
    if not path.exists():
        raise FileNotFoundError(f"报告不存在: {safe}")
    return path.read_text(encoding="utf-8")


def read_report_pack(filename: str) -> dict[str, Any]:
    """读取报告：正文 Markdown + 若存在同名 .json sidecar 则带上结构化数据。"""
    safe = Path(filename).name
    path = REPORTS_DIR / safe
    if not path.exists():
        raise FileNotFoundError(f"报告不存在: {safe}")
    pack: dict[str, Any] = {
        "filename": safe,
        "content": path.read_text(encoding="utf-8"),
    }
    sidecar = path.with_suffix(".json")
    if sidecar.exists():
        try:
            data = json.loads(sidecar.read_text(encoding="utf-8"))
        except Exception:  # noqa: BLE001
            data = None
        if isinstance(data, dict):
            pack["stock_name"] = data.get("stock_name") or ""
            pack["stock_code"] = data.get("stock_code") or ""
            pack["data_cutoff_date"] = data.get("data_cutoff_date") or ""
            pack["themes"] = data.get("themes") or []
            pack["key_points"] = data.get("key_points") or []
    return pack


def _coerce_themes(raw: Any) -> list[dict[str, Any]]:
    rows = raw if isinstance(raw, list) else []
    out: list[dict[str, Any]] = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        labels = row.get("labels")
        item = {
            "name": str(row.get("name") or "").strip(),
            "labels": [str(x) for x in labels if str(x).strip()] if isinstance(labels, list) else [],
            "related": bool(row.get("related")),
            "short": str(row.get("short") or "").strip(),
            "long": str(row.get("long") or row.get("explain") or "").strip(),
            "board_change": row.get("change"),
            "board_zdf": str(row.get("zdf") or row.get("board_zdf") or "").strip(),
            "leaders": row.get("leaders") if isinstance(row.get("leaders"), list) else [],
        }
        if item["name"]:
            out.append(item)
    return out


def _coerce_points(raw: Any) -> list[dict[str, Any]]:
    from agent.theme_analyzer.data_fetcher import normalize_point_item

    rows = raw if isinstance(raw, list) else []
    out: list[dict[str, Any]] = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        item = normalize_point_item(row)
        if item["title"] or item["content"]:
            out.append(item)
    return out


def analyze_payload(
    *,
    stock_name: str = "",
    stock_code: str = "",
    themes: Any = None,
    key_points: Any = None,
) -> dict[str, Any]:
    """同步研判：直接接收「相关题材 + 题材要点」并返回结构化结果（不落库、不建任务）。"""
    from agent.theme_analyzer.nodes import analyze

    theme_items = _coerce_themes(themes)
    point_items = _coerce_points(key_points)
    if not theme_items and not point_items:
        raise ValueError("themes 与 key_points 至少提供一个")

    state: dict[str, Any] = {
        "code": stock_code,
        "stock_code": stock_code,
        "stock_name": stock_name,
        "data_cutoff_date": _now_iso()[:10],
        "themes": theme_items,
        "key_points": point_items,
    }
    result = analyze(state)  # type: ignore[arg-type]
    state.update(result)
    return {
        "stock_name": stock_name,
        "stock_code": stock_code,
        "themes": result.get("analysis_themes", []),
        "key_points": result.get("analysis_points", []),
        "report_markdown": result.get("report_markdown", ""),
    }
