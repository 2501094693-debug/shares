"""业务简述报告定位与元信息解析。"""

from __future__ import annotations

import re
from pathlib import Path

from agent.config import REPORTS_DIR

BRIEF_REPORT_TAGS: tuple[str, ...] = ("业务简述", "近一年业务", "业务解读")

_NAME_RE = re.compile(r"^#\s+(.+?)\s*业务简述\s*$", re.MULTILINE)
_CODE_RE = re.compile(r"代码[:：]\s*([0-9]{6})")
_CUTOFF_RE = re.compile(r"数据截止[:：]\s*([0-9]{4}-[0-9]{2}-[0-9]{2})")
_CODE_ANY_RE = re.compile(r"(?<!\d)([0-9]{6})(?!\d)")


def is_brief_report(path: Path) -> bool:
    return any(tag in path.name for tag in BRIEF_REPORT_TAGS)


def list_brief_reports() -> list[Path]:
    """按修改时间倒序列出业务简述报告。"""
    if not REPORTS_DIR.exists():
        return []
    files = [p for p in REPORTS_DIR.glob("*.md") if is_brief_report(p)]
    files.sort(key=lambda p: p.stat().st_mtime, reverse=True)
    return files


def parse_report_meta(text: str, filename: str = "") -> dict[str, str]:
    """从业务简述 Markdown 头部解析公司名、代码与数据截止日。"""
    stock_name = ""
    m = _NAME_RE.search(text)
    if m:
        stock_name = m.group(1).strip()

    stock_code = ""
    m = _CODE_RE.search(text)
    if m:
        stock_code = m.group(1)

    data_cutoff_date = ""
    m = _CUTOFF_RE.search(text)
    if m:
        data_cutoff_date = m.group(1)

    if not stock_name and filename:
        stem = Path(filename).stem
        for tag in BRIEF_REPORT_TAGS:
            if tag in stem:
                stock_name = stem.split(tag)[0].strip(" _-")
                break
        stock_name = stock_name or stem

    if not stock_code:
        m = _CODE_ANY_RE.search(text[:2000])
        if m:
            stock_code = m.group(1)

    return {
        "stock_name": stock_name,
        "stock_code": stock_code,
        "data_cutoff_date": data_cutoff_date,
    }


def _company_tokens(company: str) -> list[str]:
    return [t for t in re.split(r"[\s,，、/]+", (company or "").strip()) if t]


def find_brief_report(company: str) -> Path:
    """按公司名称/代码找到最新的业务简述报告。"""
    tokens = _company_tokens(company)
    if not tokens:
        raise ValueError("缺少公司名称或代码")

    partial: Path | None = None
    for path in list_brief_reports():
        try:
            head = path.read_text(encoding="utf-8", errors="replace")[:4000]
        except OSError:
            head = ""
        blob = f"{path.name}\n{head}"
        if all(token in blob for token in tokens):
            return path
        if partial is None and any(token in blob for token in tokens):
            partial = path

    if partial is not None:
        return partial
    raise FileNotFoundError(
        f"未找到「{company}」的业务简述报告，请先生成业务简述"
        f"（报告目录：{REPORTS_DIR}）"
    )


def resolve_report(
    *,
    filename: str = "",
    company: str = "",
    report_path: str = "",
    report_text: str = "",
) -> dict[str, str]:
    """定位并读取业务简述报告，返回正文、路径和解析出的元信息。"""
    if report_text and report_text.strip():
        meta = parse_report_meta(report_text, filename)
        return {
            "text": report_text,
            "path": "",
            "filename": filename or "（直接输入）",
            **meta,
        }

    candidate: Path | None = None
    if report_path:
        p = Path(report_path)
        if p.exists() and p.is_file():
            candidate = p
        else:
            raise FileNotFoundError(f"业务简述报告不存在: {report_path}")

    if candidate is None and filename:
        p = REPORTS_DIR / Path(filename).name
        if p.exists() and p.is_file():
            candidate = p
        else:
            raise FileNotFoundError(f"业务简述报告不存在: {filename}")

    if candidate is None and company:
        candidate = find_brief_report(company)

    if candidate is None:
        raise ValueError("请提供业务简述报告文件名（filename）或公司名称（company）")

    text = candidate.read_text(encoding="utf-8")
    meta = parse_report_meta(text, candidate.name)
    return {
        "text": text,
        "path": str(candidate),
        "filename": candidate.name,
        **meta,
    }
