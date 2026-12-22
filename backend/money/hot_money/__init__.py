"""游资动向统计（基于东财龙虎榜营业部席位）。

- :mod:`money.hot_money.entities`  游资席位识别与归一（排除机构专用 / 沪深股通）
- :mod:`money.hot_money.store`     按交易日席位事件落盘
- :mod:`money.hot_money.service`   抓取 / 聚合 / 成交额榜 / 胜率榜 / 明细 / 回补
- :mod:`money.hot_money.api`       FastAPI 路由（/api/money/hot-money/...）

⚠️ 口径：龙虎榜披露的是营业部席位而非个人资金，这里把普通营业部席位视为
「游资」，胜率为其净买入后指定期限（默认次日）涨跌幅为正的占比，仅供参考。
"""

from __future__ import annotations

from money.hot_money import service, store
from money.hot_money.entities import is_hot_seat, normalize_dept, seat_category

__all__ = [
    "is_hot_seat",
    "normalize_dept",
    "seat_category",
    "store",
    "service",
]
