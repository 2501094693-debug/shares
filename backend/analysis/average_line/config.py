"""均线减速贴线筛选：默认参数与并发。"""

from __future__ import annotations

from company.analysis.line.evaluate.core import DEFAULT_BAND
from company.analysis.line.evaluate.service import DEFAULT_INDEX
from company.analysis.line.indicator.trend.average_line.core import DEFAULT_PERIODS

# 回溯自然日（稳定区间 / 前低打分）；信号本身看截止日最近两根
DEFAULT_LOOKBACK_DAYS = 240

# 加速度「到位」绝对阈值（|accel| ≤ eps）
DEFAULT_ACCEL_EPS = 1e-4
# 贴线「到位」：|diff_p| / close ≤ near_ratio
DEFAULT_NEAR_RATIO = 0.01
# 要求加速度抬升（跌速不再恶化）
DEFAULT_REQUIRE_ACCEL_RISING = True

# 动能 / 贴线共用周期（可选）
ALLOWED_SLOPE_PERIODS = (5, 10, 20)
DEFAULT_SLOPE_PERIOD = 5

# 综合分权重：前低均分 / 股指反向日占比分
DEFAULT_W_PRIOR = 0.70
DEFAULT_W_DIV = 0.30

# 信号类别：全部 / 已减速贴线 / 即将减速贴线
SIGNAL_TYPE_ALL = "all"
SIGNAL_TYPE_TOUCH = "touch"
SIGNAL_TYPE_NEAR = "near"
ALLOWED_SIGNAL_TYPES = (SIGNAL_TYPE_ALL, SIGNAL_TYPE_TOUCH, SIGNAL_TYPE_NEAR)
DEFAULT_SIGNAL_TYPE = SIGNAL_TYPE_ALL

DEFAULT_FACTOR = "close"
DEFAULT_ADJUST = "qfq"
DEFAULT_WORKERS = 16
MIN_WORKERS = 1
MAX_WORKERS = 32

PROGRESS_EVERY = 5

# 区间回测：最多覆盖的交易日数（逐日全市场扫描很重）
MAX_RANGE_DAYS = 50
# 区间回测落盘键版本（alr2：不再计算稳定区间综合分）
RANGE_CACHE_TAG = "alr2"

# 各信号日：取 date≤信号日 的最近 N 根算三级交替峰谷
RANGE_EXTREMA_BARS = 240
RANGE_EXTREMA_LAYERS = 3
RANGE_EXTREMA_CALENDAR_DAYS = int(RANGE_EXTREMA_BARS * 365 / 252) + 60

# 信号日收盘在截至当日最近 N 个交易日收盘中的从高到低名次
RANGE_CLOSE_RANK_BARS = 480
RANGE_CLOSE_RANK_CALENDAR_DAYS = int(RANGE_CLOSE_RANK_BARS * 365 / 252) + 60

# 落盘键版本
CACHE_TAG = "al1"

ALLOWED_BANDS = (0.05, 0.09, 0.12)
ALLOWED_FACTORS = ("open", "high", "low", "close", "all")
ALLOWED_INDEXES = ("000001", "399001", "000300")
ALLOWED_ADJUSTS = ("qfq", "hfq", "none")

__all__ = [
    "ALLOWED_ADJUSTS",
    "ALLOWED_BANDS",
    "ALLOWED_FACTORS",
    "ALLOWED_INDEXES",
    "ALLOWED_SIGNAL_TYPES",
    "ALLOWED_SLOPE_PERIODS",
    "CACHE_TAG",
    "DEFAULT_ACCEL_EPS",
    "DEFAULT_ADJUST",
    "DEFAULT_BAND",
    "DEFAULT_FACTOR",
    "DEFAULT_INDEX",
    "DEFAULT_LOOKBACK_DAYS",
    "DEFAULT_NEAR_RATIO",
    "DEFAULT_PERIODS",
    "DEFAULT_REQUIRE_ACCEL_RISING",
    "DEFAULT_SIGNAL_TYPE",
    "DEFAULT_SLOPE_PERIOD",
    "DEFAULT_W_DIV",
    "DEFAULT_W_PRIOR",
    "DEFAULT_WORKERS",
    "MAX_RANGE_DAYS",
    "MAX_WORKERS",
    "MIN_WORKERS",
    "PROGRESS_EVERY",
    "RANGE_CACHE_TAG",
    "RANGE_CLOSE_RANK_BARS",
    "RANGE_CLOSE_RANK_CALENDAR_DAYS",
    "RANGE_EXTREMA_BARS",
    "RANGE_EXTREMA_CALENDAR_DAYS",
    "RANGE_EXTREMA_LAYERS",
    "SIGNAL_TYPE_ALL",
    "SIGNAL_TYPE_NEAR",
    "SIGNAL_TYPE_TOUCH",
]
