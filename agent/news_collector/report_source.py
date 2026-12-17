"""影响因素报告定位与元信息解析。"""

from __future__ import annotations

import re
from datetime import date, datetime
from pathlib import Path
from typing import Any

from agent.config import REPORTS_DIR

FACTOR_REPORT_TAGS: tuple[str, ...] = ("影响因素", "影响公司", "核心因素", "核心驱动")

_NAME_RE = re.compile(r"^#\s+(.+?)\s+(?:影响因素分析|核心因素分析|影响因素|核心因素)\s*$", re.MULTILINE)
_CODE_RE = re.compile(r"代码[:：]\s*([0-9]{6})")
_SOURCE_BRIEF_RE = re.compile(r"基于报告[:：]\s*([^|\n]+)")
_ANALYSIS_DATE_RE = re.compile(r"分析日期[:：]\s*([0-9]{4}-[0-9]{2}-[0-9]{2})")
_CUTOFF_DATE_RE = re.compile(r"报告数据截止[:：]\s*([0-9]{4}-[0-9]{2}-[0-9]{2})")
_FILENAME_DATE_RE = re.compile(r"(20\d{6})")


def is_factor_report(path: Path) -> bool:
    return any(tag in path.name for tag in FACTOR_REPORT_TAGS)


def list_factor_reports() -> list[Path]:
    if not REPORTS_DIR.exists():
        return []
    files = [p for p in REPORTS_DIR.glob("*.md") if is_factor_report(p)]
    files.sort(key=lambda p: p.stat().st_mtime, reverse=True)
    return files


def parse_factor_report_meta(text: str, filename: str = "") -> dict[str, str]:
    name = ""
    match = _NAME_RE.search(text)
    if match:
        name = match.group(1).strip()
    code = ""
    match = _CODE_RE.search(text)
    if match:
        code = match.group(1)
    source_brief = ""
    match = _SOURCE_BRIEF_RE.search(text)
    if match:
        source_brief = match.group(1).strip()
    report_date = ""
    for pattern in (_ANALYSIS_DATE_RE, _CUTOFF_DATE_RE):
        match = pattern.search(text)
        if match:
            report_date = match.group(1)
            break

    if not name and filename:
        stem = Path(filename).stem
        for tag in FACTOR_REPORT_TAGS:
            if tag in stem:
                name = stem.split(tag)[0].strip(" _-")
                break
        if not name:
            name = stem
    if not report_date and filename:
        match = _FILENAME_DATE_RE.search(Path(filename).stem)
        if match:
            raw = match.group(1)
            report_date = f"{raw[:4]}-{raw[4:6]}-{raw[6:8]}"
    return {
        "stock_name": name,
        "stock_code": code,
        "report_date": report_date,
        "source_brief": source_brief,
    }


def _company_tokens(company: str) -> list[str]:
    return [token for token in re.split(r"[\s,，、/]+", (company or "").strip()) if token]


def _report_blob(path: Path) -> str:
    try:
        head = path.read_text(encoding="utf-8", errors="replace")[:5000]
    except OSError:
        head = ""
    return f"{path.name}\n{head}"


def find_factor_report(company: str) -> Path:
    tokens = _company_tokens(company)
    if not tokens:
        raise ValueError("请提供公司名称/代码或报告文件名")

    partial: Path | None = None
    for path in list_factor_reports():
        blob = _report_blob(path)
        if all(token in blob for token in tokens):
            return path
        if partial is None and any(token in blob for token in tokens):
            partial = path
    if partial is not None:
        return partial
    raise FileNotFoundError(
        f"未找到 {company} 的影响因素报告，请先生成「影响因素分析」报告"
    )


def resolve_factor_report(
    *,
    filename: str = "",
    company: str = "",
    report_path: str = "",
    report_text: str = "",
) -> dict[str, Any]:
    """定位并读取影响因素报告，返回正文、路径与元信息。"""
    filename = (filename or "").strip()
    company = (company or "").strip()
    report_path = (report_path or "").strip()
    report_text = report_text or ""

    if report_text.strip():
        display_name = filename or "（直接输入）"
        meta = parse_factor_report_meta(report_text, display_name)
        return {
            "text": report_text,
            "path": "",
            "filename": display_name,
            "stock_name": meta["stock_name"],
            "stock_code": meta["stock_code"],
            "report_date": meta["report_date"] or date.today().isoformat(),
            "source_brief": meta["source_brief"],
        }

    candidate: Path | None = None
    if report_path:
        path = Path(report_path)
        if path.exists() and path.is_file():
            candidate = path
        else:
            raise FileNotFoundError(f"影响因素报告不存在: {report_path}")

    if candidate is None and filename:
        path = REPORTS_DIR / Path(filename).name
        if path.exists() and path.is_file():
            candidate = path
        else:
            raise FileNotFoundError(f"影响因素报告不存在: {filename}")

    if candidate is None and company:
        candidate = find_factor_report(company)

    if candidate is None:
        raise ValueError("缺少影响因素报告文件名或公司名称")

    text = candidate.read_text(encoding="utf-8")
    meta = parse_factor_report_meta(text, candidate.name)
    report_date = meta["report_date"]
    if not report_date:
        try:
            report_date = datetime.fromtimestamp(candidate.stat().st_mtime).date().isoformat()
        except OSError:
            report_date = date.today().isoformat()
    return {
        "text": text,
        "path": str(candidate),
        "filename": candidate.name,
        "stock_name": meta["stock_name"],
        "stock_code": meta["stock_code"],
        "report_date": report_date,
        "source_brief": meta["source_brief"],
    }
