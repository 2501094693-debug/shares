"""国家队（平准资金）监控。

分三个子包：日频 ETF 监控、季度持仓穿透，以及基于两者的持仓盈亏推算。

1. :mod:`money.national_team.etf_daily` —— **ETF 每日监控（日频，快）**：
   国家队护盘主要申购头部宽基 ETF，靠"每日份额快照差分"估算净申购金额，叠加
   "逆势护盘"等特征给出带可信度的信号。

   - :mod:`~money.national_team.etf_daily.universe`  按板块划分的"最可能使用"宽基 ETF 清单
   - :mod:`~money.national_team.etf_daily.exchange`  沪深交易所每日总份额披露（历史日频，可回填）
   - :mod:`~money.national_team.etf_daily.fetcher`   东财 push2 抓单只 ETF 份额 / 市值 / 成交额
   - :mod:`~money.national_team.etf_daily.store`     每日快照落盘
   - :mod:`~money.national_team.etf_daily.service`   快照编排 + 对上日差分 + 汇总
   - :mod:`~money.national_team.etf_daily.signals`   护盘信号评估
   - :mod:`~money.national_team.etf_daily.etf_implied`  ETF 份额净申购 → 基金层面持仓推算

2. :mod:`money.national_team.quarterly` —— **季度持仓穿透（准，季度级）**：
   扫描十大股东，识别汇金 / 证金 / 社保等户名，统计累计持仓市值、只数与环比。

   - :mod:`~money.national_team.quarterly.entities`  国家队股东户名识别
   - :mod:`~money.national_team.quarterly.holdings`  季报持仓扫描与累计聚合

3. :mod:`money.national_team.pnl` —— **持仓盈亏推算（浮动盈亏）**：
   基于 ETF 每日总份额净申赎 + 前复权收盘价做成本记账，推出"护盘净申购推算持仓"的
   成本 / 市值 / 浮动盈亏。含加权平均成本净持仓、护盘批次（Episode）两种模型。

   - :mod:`~money.national_team.pnl.service`  记账、批次与聚合逻辑

    python -m money.national_team --report                       # 今日 ETF 监控看板
    python -m money.national_team --snapshot                     # 只抓 ETF 快照落盘
    python -m money.national_team --sync-shares                  # 回填交易所每日份额（默认 800 交易日）
    python -m money.national_team --history 510300               # 单只 ETF 份额趋势
    python -m money.national_team --holdings 601398,600036       # 国家队季报累计持仓
    python -m money.national_team --implied                      # 借道ETF的基金层面持仓推算
"""

from __future__ import annotations

from money.national_team import etf_daily, pnl, quarterly

# 兼容旧的扁平导入写法（from money.national_team import service 等）
from money.national_team.etf_daily import (
    etf_implied,
    exchange,
    fetcher,
    service,
    signals,
    store,
    universe,
)
from money.national_team.quarterly import entities, holdings

__all__ = [
    "etf_daily",
    "pnl",
    "quarterly",
    "entities",
    "etf_implied",
    "exchange",
    "fetcher",
    "holdings",
    "service",
    "signals",
    "store",
    "universe",
]
