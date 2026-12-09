"""前低/前高贴近：默认参数。

最近约三年日线 → 门控（前低/前高真实间隔）→ ``local_extrema`` 交替峰谷
→ 相对价距硬阈值入选。
贴谷：收盘或最低价贴近谷；贴峰：收盘或最高价贴近峰。
支持 ``[start, end]`` 区间逐日扫描。
"""

from __future__ import annotations

# 约 3 年交易日
DEFAULT_LOOKBACK_BARS = 756
LOOKBACK_CALENDAR_DAYS = int(DEFAULT_LOOKBACK_BARS * 365 / 252) + 60

DEFAULT_LAYERS = 3
DEFAULT_SMOOTH = 1
DEFAULT_SERIES = "close"

# 相对价距 |ref − extrema| / extrema
DEFAULT_THRESHOLD = 0.03
MIN_THRESHOLD = 0.005
MAX_THRESHOLD = 0.10

DEFAULT_ADJUST = "qfq"
ALLOWED_ADJUSTS = ("qfq", "hfq", "none")

# all=贴谷或贴峰；trough=仅贴谷；peak=仅贴峰
SIDE_ALL = "all"
SIDE_TROUGH = "trough"
SIDE_PEAK = "peak"
ALLOWED_SIDES = (SIDE_ALL, SIDE_TROUGH, SIDE_PEAK)
DEFAULT_SIDE = SIDE_ALL

# 门控：过门才算三级峰谷（仅前低/前高真实间隔）
DEFAULT_USE_GATE = True
DEFAULT_MIN_PRIOR_SESSIONS = 60
MIN_PRIOR_SESSIONS = 20
MAX_PRIOR_SESSIONS = 2000
DEFAULT_GATE_SERIES = "close"

DEFAULT_WORKERS = 16
MIN_WORKERS = 1
MAX_WORKERS = 32
PROGRESS_EVERY = 20

# 区间扫描最多覆盖的交易日（逐日全市场较重）
MAX_RANGE_DAYS = 60

# l4：仅前低/前高间隔门控
CACHE_TAG = "l4"

__all__ = [
    "ALLOWED_ADJUSTS",
    "ALLOWED_SIDES",
    "CACHE_TAG",
    "DEFAULT_ADJUST",
    "DEFAULT_GATE_SERIES",
    "DEFAULT_LAYERS",
    "DEFAULT_LOOKBACK_BARS",
    "DEFAULT_MIN_PRIOR_SESSIONS",
    "DEFAULT_SERIES",
    "DEFAULT_SIDE",
    "DEFAULT_SMOOTH",
    "DEFAULT_THRESHOLD",
    "DEFAULT_USE_GATE",
    "DEFAULT_WORKERS",
    "LOOKBACK_CALENDAR_DAYS",
    "MAX_PRIOR_SESSIONS",
    "MAX_RANGE_DAYS",
    "MAX_THRESHOLD",
    "MAX_WORKERS",
    "MIN_PRIOR_SESSIONS",
    "MIN_THRESHOLD",
    "MIN_WORKERS",
    "PROGRESS_EVERY",
    "SIDE_ALL",
    "SIDE_PEAK",
    "SIDE_TROUGH",
]
