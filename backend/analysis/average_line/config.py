"""均线斜率穿零 / 站稳均线筛选：默认参数与并发。"""

from __future__ import annotations

from company.analysis.line.evaluate.core import DEFAULT_BAND
from company.analysis.line.evaluate.service import DEFAULT_INDEX
from company.analysis.line.indicator.normal.average_line.core import DEFAULT_PERIODS

# 回溯自然日（稳定区间 / 前低打分）
DEFAULT_LOOKBACK_DAYS = 240

# 综合分权重：前低均分 / 股指反向日占比分
DEFAULT_W_PRIOR = 0.70
DEFAULT_W_DIV = 0.30

# 信号类别：全部（分桶）/ 斜率穿零 / 站稳均线
SIGNAL_TYPE_ALL = "all"
SIGNAL_TYPE_CROSS = "cross"
SIGNAL_TYPE_HOLD = "hold"
ALLOWED_SIGNAL_TYPES = (SIGNAL_TYPE_ALL, SIGNAL_TYPE_CROSS, SIGNAL_TYPE_HOLD)
DEFAULT_SIGNAL_TYPE = SIGNAL_TYPE_ALL

DEFAULT_FACTOR = "close"
DEFAULT_ADJUST = "qfq"
DEFAULT_WORKERS = 16
MIN_WORKERS = 1
MAX_WORKERS = 32

PROGRESS_EVERY = 5

# 区间回测：最多覆盖的交易日数
MAX_RANGE_DAYS = 50
# 区间回测落盘键版本（alr4：去掉峰谷/涨停炸板/收盘排名，保留 periods 周期明细）
RANGE_CACHE_TAG = "alr4"

# 落盘键版本（al2：斜率穿零 / 站稳均线）
CACHE_TAG = "al2"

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
    "DEFAULT_BAND",
    "DEFAULT_FACTOR",
    "DEFAULT_INDEX",
    "DEFAULT_LOOKBACK_DAYS",
    "DEFAULT_PERIODS",
    "DEFAULT_SIGNAL_TYPE",
    "DEFAULT_W_DIV",
    "DEFAULT_W_PRIOR",
    "DEFAULT_WORKERS",
    "MAX_RANGE_DAYS",
    "MAX_WORKERS",
    "MIN_WORKERS",
    "PROGRESS_EVERY",
    "RANGE_CACHE_TAG",
    "SIGNAL_TYPE_ALL",
    "SIGNAL_TYPE_CROSS",
    "SIGNAL_TYPE_HOLD",
]
