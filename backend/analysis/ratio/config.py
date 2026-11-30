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

# 异常日往前：取 date≤信号日 最近 N 根算三级峰谷；
# 再取 date<信号日 的最近峰，以及 date<峰日 的最近谷（口径同 macd）
RANGE_EXTREMA_BARS = 240
RANGE_EXTREMA_LAYERS = 3
RANGE_EXTREMA_SMOOTH = 1
RANGE_EXTREMA_SERIES = "close"
RANGE_EXTREMA_CALENDAR_DAYS = int(RANGE_EXTREMA_BARS * 365 / 252) + 60

# 异常日收盘在截至当日最近 N 个交易日收盘中的从高到低名次（1 = 最高）
RANGE_CLOSE_RANK_BARS = 480
RANGE_CLOSE_RANK_CALENDAR_DAYS = int(RANGE_CLOSE_RANK_BARS * 365 / 252) + 60

# 异常日后观察窗（含异常日）：0 / None = 一直统计到日线最新交易日；
# >0 时才截断为固定 N 根（可选）
DEFAULT_FORWARD_BARS = 0
ALLOWED_FORWARD_BARS = (0, 20, 60, 120)
# 拉 K 线向后余量：默认到最新即可；固定窗时按交易日折自然日
FORWARD_CALENDAR_DAYS = 40

# r4：后期涨跌默认到最新交易日
CACHE_TAG = "r4"

__all__ = [
    "ALLOWED_ADJUSTS",
    "ALLOWED_FORWARD_BARS",
    "ALLOWED_WINDOWS",
    "CACHE_TAG",
    "DEFAULT_ADJUST",
    "DEFAULT_FORWARD_BARS",
    "DEFAULT_WINDOW",
    "DEFAULT_WORKERS",
    "DEFAULT_Z_THRESHOLD",
    "FORWARD_CALENDAR_DAYS",
    "MAX_RANGE_DAYS",
    "MAX_WORKERS",
    "MIN_WORKERS",
    "PROGRESS_EVERY",
    "RANGE_CLOSE_RANK_BARS",
    "RANGE_CLOSE_RANK_CALENDAR_DAYS",
    "RANGE_EXTREMA_BARS",
    "RANGE_EXTREMA_CALENDAR_DAYS",
    "RANGE_EXTREMA_LAYERS",
    "RANGE_EXTREMA_SERIES",
    "RANGE_EXTREMA_SMOOTH",
    "WARMUP_CALENDAR_MULT",
]
