"""国家队（平准资金）监控。

分两条时间尺度：

1. **日频 ETF 份额代理（快）**：国家队护盘主要申购头部宽基 ETF，靠"每日份额快照
   差分"估算净申购金额，叠加"逆势护盘"等特征给出带可信度的信号。

   - :mod:`universe`  按板块划分的"最可能使用"宽基 ETF 清单
   - :mod:`fetcher`   东财 push2 抓单只 ETF 份额 / 市值 / 成交额
   - :mod:`store`     每日快照落盘（backend/cache/national_team/snapshots）
   - :mod:`service`   快照编排 + 对上日差分 + 汇总
   - :mod:`signals`   护盘信号评估（份额突变 / 大额净申购 / 逆势护盘）

2. **季报持仓穿透（准，季度级）**：扫描十大股东，识别汇金 / 证金 / 社保等户名，
   统计累计持仓市值、只数与环比。

   - :mod:`entities`  国家队股东户名识别
   - :mod:`holdings`  季报持仓扫描与累计聚合
   - :mod:`etf_implied`  ETF份额净申购 → 基金层面的今日/累计持仓推算

    python -m money.national_team --report                       # 今日 ETF 监控看板
    python -m money.national_team --snapshot                     # 只抓 ETF 快照落盘
    python -m money.national_team --history 510300               # 单只 ETF 份额趋势
    python -m money.national_team --holdings 601398,600036       # 国家队季报累计持仓
    python -m money.national_team --implied                      # 借道ETF的基金层面持仓推算
"""

from __future__ import annotations

from money.national_team import (
    entities,
    etf_implied,
    fetcher,
    holdings,
    service,
    signals,
    store,
    universe,
)

__all__ = ["entities", "etf_implied", "fetcher", "holdings", "service", "signals", "store", "universe"]
