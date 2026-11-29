"""最近几个交易日的涨停 / 跌停股票，按天区分。

主源同花顺涨停聚焦（约一年），近窗失败回退东财。
"""

from .service import DEFAULT_DAYS, MAX_DAYS, service

__all__ = ["DEFAULT_DAYS", "MAX_DAYS", "service"]
