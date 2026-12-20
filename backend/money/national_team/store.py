"""国家队监控：每日 ETF 份额快照的落盘与读取。

落盘为 ``backend/cache/national_team/snapshots/YYYY-MM-DD.json``（每天一份），
便于"今日 vs 昨日"差分。全部走 JSON，无需数据库，贴合仓库其他轻量模块风格。
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from core.paths import CACHE_DIR

SNAP_DIR = CACHE_DIR / "national_team" / "snapshots"


def _path(date: str) -> Path:
    return SNAP_DIR / f"{date.strip()}.json"


def save_snapshot(date: str, payload: dict[str, Any]) -> Path:
    SNAP_DIR.mkdir(parents=True, exist_ok=True)
    path = _path(date)
    path.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return path


def load_snapshot(date: str) -> dict[str, Any] | None:
    path = _path(date)
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def list_dates() -> list[str]:
    """已存快照的交易日，升序。"""
    if not SNAP_DIR.exists():
        return []
    dates = [p.stem for p in SNAP_DIR.glob("*.json") if p.stem]
    return sorted(dates)


def prev_date(date: str) -> str | None:
    """给定日期之前、最近一个有快照的交易日。"""
    earlier = [d for d in list_dates() if d < date.strip()]
    return earlier[-1] if earlier else None
