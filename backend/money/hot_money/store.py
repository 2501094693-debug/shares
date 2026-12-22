"""游资席位事件存储：按交易日落盘席位事件 JSON。

每条事件 = 某股某日某上榜席位（买方 / 卖方）的成交额、净额、上榜后
1/2/5/10 日涨幅，用于聚合统计各游资的成交额与胜率。
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from core.paths import CACHE_DIR

CACHE = CACHE_DIR / "hot_money"
EVENTS_DIR = CACHE / "events"


def ensure_dirs() -> None:
    EVENTS_DIR.mkdir(parents=True, exist_ok=True)


def _read_json(path: Path, default: Any) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


def _write_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")


def _date_key(date: str) -> str:
    return str(date or "").replace("-", "").strip()


def events_path(date: str) -> Path:
    return EVENTS_DIR / f"{_date_key(date)}.json"


def has_events(date: str) -> bool:
    return events_path(date).is_file()


def save_events(date: str, rows: list[dict[str, Any]]) -> None:
    key = _date_key(date)
    if not key:
        return
    ensure_dirs()
    _write_json(events_path(date), {"date": date, "count": len(rows), "rows": rows})


def load_events(date: str) -> list[dict[str, Any]]:
    payload = _read_json(events_path(date), {})
    rows = payload.get("rows") if isinstance(payload, dict) else None
    return rows if isinstance(rows, list) else []


def event_dates() -> list[str]:
    """已落盘的交易日（``YYYY-MM-DD``，升序）。"""
    if not EVENTS_DIR.is_dir():
        return []
    out: list[str] = []
    for path in EVENTS_DIR.glob("*.json"):
        stem = path.stem
        if len(stem) == 8 and stem.isdigit():
            out.append(f"{stem[:4]}-{stem[4:6]}-{stem[6:]}")
    out.sort()
    return out


def load_recent_events(days: int) -> list[dict[str, Any]]:
    """读取最近 days 个「有席位落盘的交易日」的事件（days<=0 表示全部）。"""
    dates = event_dates()
    if days and days > 0:
        dates = dates[-days:]
    rows: list[dict[str, Any]] = []
    for date in dates:
        rows.extend(load_events(date))
    return rows
