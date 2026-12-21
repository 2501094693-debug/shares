"""ETF 每日监控（日频）。

通过头部宽基 ETF 的每日总份额申赎差分，估算国家队借道 ETF 的净申购与护盘信号。

- :mod:`universe`   按板块划分的"最可能使用"宽基 ETF 清单
- :mod:`exchange`   沪深交易所每日总份额披露（历史日频，可回填）
- :mod:`fetcher`    东财 push2 抓单只 ETF 份额 / 市值 / 成交额
- :mod:`store`      每日快照落盘（backend/cache/national_team/snapshots）
- :mod:`service`    快照编排 + 对上日差分 + 汇总 + 日频序列
- :mod:`signals`    护盘信号评估（份额突变 / 大额净申购 / 逆势护盘）
- :mod:`etf_implied`  ETF 份额净申购 → 基金层面的今日 / 累计持仓推算
"""

from __future__ import annotations

from money.national_team.etf_daily import (
    etf_implied,
    exchange,
    fetcher,
    service,
    signals,
    store,
    universe,
)

__all__ = [
    "etf_implied",
    "exchange",
    "fetcher",
    "service",
    "signals",
    "store",
    "universe",
]
