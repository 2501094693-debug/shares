"""成交量异常：默认参数。"""

from __future__ import annotations

# 回看交易日窗口（不含当日）
DEFAULT_WINDOW = 60
ALLOWED_WINDOWS = (20, 60, 120)

# |z| 超过该阈值记为异常
DEFAULT_Z_THRESHOLD = 3.0

DEFAULT_ADJUST = "qfq"
ALLOWED_ADJUSTS = ("qfq", "hfq", "none")

# 为凑够 window 根交易日，起始日前多拉的自然日（约 2.5 倍）
WARMUP_CALENDAR_MULT = 2.5

DEFAULT_WORKERS = 16
MIN_WORKERS = 1
MAX_WORKERS = 32
PROGRESS_EVERY = 20

# 全市场区间扫描最多覆盖的交易日
MAX_RANGE_DAYS = 120
CACHE_TAG = "r1"

__all__ = [
    "ALLOWED_ADJUSTS",
    "ALLOWED_WINDOWS",
    "CACHE_TAG",
    "DEFAULT_ADJUST",
    "DEFAULT_WINDOW",
    "DEFAULT_WORKERS",
    "DEFAULT_Z_THRESHOLD",
    "MAX_RANGE_DAYS",
    "MAX_WORKERS",
    "MIN_WORKERS",
    "PROGRESS_EVERY",
    "WARMUP_CALENDAR_MULT",
]
