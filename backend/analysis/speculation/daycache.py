"""涨跌停行业聚合按日缓存：历史日落盘冻结，当日盘中短 TTL。"""

from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any

from company.line.session import cn_now, is_cn_market_live
from core.paths import ANALYSIS_CACHE_DIR, ensure_cache_dirs

# 聚合结构变更时递增，旧文件自动失效
CACHE_VERSION = 1


def normalize_date_raw(date: str) -> str:
    raw = str(date or "").replace("-", "")[:8]
    if len(raw) != 8 or not raw.isdigit():
        raise ValueError("date 须为 YYYYMMDD 或 YYYY-MM-DD")
    return raw


def today_raw() -> str:
    return cn_now().strftime("%Y%m%d")


def is_live_date(date_raw: str) -> bool:
    return date_raw == today_raw() and is_cn_market_live()


def day_sealed(date_raw: str) -> bool:
    """已收盘（或更早）交易日可长期复用磁盘缓存。"""
    today = today_raw()
    if date_raw < today:
        return True
    if date_raw > today:
        return False
    return not is_cn_market_live()


def _dir() -> Path:
    ensure_cache_dirs()
    path = ANALYSIS_CACHE_DIR / "speculation"
    path.mkdir(parents=True, exist_ok=True)
    return path


def disk_path(date_raw: str) -> Path:
    return _dir() / f"{date_raw}.json"


def load_day(date_raw: str) -> dict[str, Any] | None:
    path = disk_path(date_raw)
    if not path.exists():
        return None
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    if not isinstance(payload, dict):
        return None
    if int(payload.get("version") or 0) != CACHE_VERSION:
        return None
    data = payload.get("data")
    return data if isinstance(data, dict) else None


def save_day(date_raw: str, data: dict[str, Any]) -> None:
    path = disk_path(date_raw)
    try:
        path.write_text(
            json.dumps(
                {
                    "version": CACHE_VERSION,
                    "cached_at": time.time(),
                    "data": data,
                },
                ensure_ascii=False,
                separators=(",", ":"),
            ),
            encoding="utf-8",
        )
    except OSError:
        return
