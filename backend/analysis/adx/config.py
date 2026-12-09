"""ADX / DMI 筛选：默认参数与并发。"""

from __future__ import annotations

from company.analysis.line.evaluate.core import DEFAULT_BAND
from company.analysis.line.evaluate.service import DEFAULT_INDEX
from company.analysis.line.indicator.trend.ADX.core import DEFAULT_PERIOD

# 回溯自然日（稳定区间 / 前低打分）；DI 交叉本身只看截止日最近两根 K
DEFAULT_LOOKBACK_DAYS = 240

# 即将交叉：+DI/−DI 相对缺口阈值；与速度外推任一命中即可
DEFAULT_NEAR_RATIO = 0.10
# ADX 强弱分界（经典 25）；已交叉时可作确认条件
DEFAULT_ADX_THRESHOLD = 25.0
# 已交叉是否要求 ADX 上行或已达阈值（即将交叉不受此限）
DEFAULT_REQUIRE_CONFIRM = True

# 综合分权重：前低均分 / 股指反向日占比分
DEFAULT_W_PRIOR = 0.70
DEFAULT_W_DIV = 0.30

# 信号类别：全部 / 多头类（多头交叉+即将）/ 空头类
SIGNAL_TYPE_ALL = "all"
SIGNAL_TYPE_LONG = "long"
SIGNAL_TYPE_SHORT = "short"
ALLOWED_SIGNAL_TYPES = (SIGNAL_TYPE_ALL, SIGNAL_TYPE_LONG, SIGNAL_TYPE_SHORT)
DEFAULT_SIGNAL_TYPE = SIGNAL_TYPE_ALL

DEFAULT_FACTOR = "close"
DEFAULT_ADJUST = "qfq"
DEFAULT_WORKERS = 16
MIN_WORKERS = 1
MAX_WORKERS = 32

# 进度推送间隔（完成 N 只推一次）
PROGRESS_EVERY = 5

# 区间回测：最多覆盖的交易日数
MAX_RANGE_DAYS = 50
# 区间回测落盘键版本
RANGE_CACHE_TAG = "ar1"

# 各信号日：取 date≤信号日 的最近 N 根算三级交替峰谷
RANGE_EXTREMA_BARS = 240
RANGE_EXTREMA_LAYERS = 3
RANGE_EXTREMA_SMOOTH = 1
RANGE_EXTREMA_SERIES = "close"
RANGE_EXTREMA_CALENDAR_DAYS = int(RANGE_EXTREMA_BARS * 365 / 252) + 60

# 信号日收盘在截至当日最近 N 个交易日收盘中的从高到低名次
RANGE_CLOSE_RANK_BARS = 480
RANGE_CLOSE_RANK_CALENDAR_DAYS = int(RANGE_CLOSE_RANK_BARS * 365 / 252) + 60

# 落盘键版本，算法变更后与旧缓存隔离
CACHE_TAG = "a1"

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
    "CACHE_TAG",
    "DEFAULT_ADJUST",
    "DEFAULT_ADX_THRESHOLD",
    "DEFAULT_BAND",
    "DEFAULT_FACTOR",
    "DEFAULT_INDEX",
    "DEFAULT_LOOKBACK_DAYS",
    "DEFAULT_NEAR_RATIO",
    "DEFAULT_PERIOD",
    "DEFAULT_REQUIRE_CONFIRM",
    "DEFAULT_SIGNAL_TYPE",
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
    "RANGE_EXTREMA_SERIES",
    "RANGE_EXTREMA_SMOOTH",
    "SIGNAL_TYPE_ALL",
    "SIGNAL_TYPE_LONG",
    "SIGNAL_TYPE_SHORT",
]
