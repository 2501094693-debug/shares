"""MACD 稳定区间筛选：默认参数与并发。"""

from __future__ import annotations

from company.analysis.line.evaluate.core import DEFAULT_BAND
from company.analysis.line.evaluate.service import DEFAULT_INDEX
from company.analysis.line.indicator.trend.MACD.core import (
    DEFAULT_FAST,
    DEFAULT_SIGNAL,
    DEFAULT_SLOW,
)

# 回溯自然日（稳定区间 / 前低打分）；金叉本身只看截止日最近两根 K
DEFAULT_LOOKBACK_DAYS = 240

# 即将金叉相对缺口阈值；与速度外推任一命中即可
DEFAULT_NEAR_RATIO = 0.10
# 综合分权重：前低均分 / 股指反向日占比分
DEFAULT_W_PRIOR = 0.70
DEFAULT_W_DIV = 0.30

# 信号类别：全部 / 水下类（水下金叉+即将水下金叉）/ 水上类（水上金叉+即将水上金叉）
CROSS_TYPE_ALL = "all"
CROSS_TYPE_UNDER = "under"
CROSS_TYPE_OVER = "over"
ALLOWED_CROSS_TYPES = (CROSS_TYPE_ALL, CROSS_TYPE_UNDER, CROSS_TYPE_OVER)
DEFAULT_CROSS_TYPE = CROSS_TYPE_ALL

DEFAULT_FACTOR = "close"
DEFAULT_ADJUST = "qfq"
DEFAULT_WORKERS = 16
MIN_WORKERS = 1
MAX_WORKERS = 32

# 进度推送间隔（完成 N 只推一次）；过大会让前端长时间停在 1/总数
PROGRESS_EVERY = 5

# 区间回测：最多覆盖的交易日数（逐日全市场扫描很重；约覆盖默认「最近两个月」）
MAX_RANGE_DAYS = 50
# 区间回测落盘键版本（r21：评分加入峰谷/炒作/收盘排名/近谷结构因子）
RANGE_CACHE_TAG = "r21"

# 各金叉日：取 date≤信号日 的最近 N 根算三级交替峰谷；
# 再取 date<信号日 的最近峰，以及 date<峰日 的最近谷
RANGE_EXTREMA_BARS = 240
RANGE_EXTREMA_LAYERS = 3
RANGE_EXTREMA_SMOOTH = 1
RANGE_EXTREMA_SERIES = "close"
# 拉日线用的自然日余量（交易日×日历近似 + 缓冲），保证首个信号日也有约 N 根
RANGE_EXTREMA_CALENDAR_DAYS = int(RANGE_EXTREMA_BARS * 365 / 252) + 60

# 金叉日收盘在截至当日最近 N 个交易日收盘中的从高到低名次（1 = 最高）
RANGE_CLOSE_RANK_BARS = 480
RANGE_CLOSE_RANK_CALENDAR_DAYS = int(RANGE_CLOSE_RANK_BARS * 365 / 252) + 60

# 排序评分：当日截面分位与全样本分位的混合系数
# z = w_day * z_day + (1 - w_day) * z_pool，w_day = n_day / (n_day + K)
RANK_DAY_K = 5.0
# 权重拟合门槛：可用交易日数 / 最小 |Rank IC| / 最小 |ICIR|
RANK_MIN_IC_DAYS = 10
RANK_MIN_IC = 0.02
RANK_MIN_ICIR = 0.15
# 结构因子阈值：峰谷距软/硬分界；炒作触板中性档
RANK_SPAN_SOFT = 0.30
RANK_SPAN_HARD = 0.60
RANK_BOARD_NEUTRAL = 1
RANK_BOARD_BAD = 2
# 旧 prior 因子块 / 新结构因子块权重合计
RANK_OLD_BLOCK_WEIGHT = 0.30
RANK_NEW_BLOCK_WEIGHT = 0.70

# 落盘键版本，算法变更后与旧缓存隔离
CACHE_TAG = "m3"

ALLOWED_BANDS = (0.05, 0.09, 0.12)
ALLOWED_FACTORS = ("open", "high", "low", "close", "all")
ALLOWED_INDEXES = ("000001", "399001", "000300")
ALLOWED_ADJUSTS = ("qfq", "hfq", "none")

__all__ = [
    "ALLOWED_ADJUSTS",
    "ALLOWED_BANDS",
    "ALLOWED_CROSS_TYPES",
    "ALLOWED_FACTORS",
    "ALLOWED_INDEXES",
    "CACHE_TAG",
    "CROSS_TYPE_ALL",
    "CROSS_TYPE_OVER",
    "CROSS_TYPE_UNDER",
    "DEFAULT_ADJUST",
    "DEFAULT_BAND",
    "DEFAULT_CROSS_TYPE",
    "DEFAULT_FACTOR",
    "DEFAULT_FAST",
    "DEFAULT_INDEX",
    "DEFAULT_LOOKBACK_DAYS",
    "DEFAULT_NEAR_RATIO",
    "DEFAULT_SIGNAL",
    "DEFAULT_SLOW",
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
    "RANK_BOARD_BAD",
    "RANK_BOARD_NEUTRAL",
    "RANK_DAY_K",
    "RANK_MIN_IC",
    "RANK_MIN_IC_DAYS",
    "RANK_MIN_ICIR",
    "RANK_NEW_BLOCK_WEIGHT",
    "RANK_OLD_BLOCK_WEIGHT",
    "RANK_SPAN_HARD",
    "RANK_SPAN_SOFT",
]
