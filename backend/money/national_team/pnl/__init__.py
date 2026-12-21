"""国家队 ETF 持仓盈亏监测（浮动盈亏推算）。

基于 ETF 每日总份额净申赎 + 前复权收盘价做成本记账，推出"护盘净申购推算持仓"的
成本 / 市值 / 浮动盈亏。两种互补模型：加权平均成本净持仓、护盘批次（Episode）。

- :mod:`~money.national_team.pnl.service`  记账与聚合逻辑
"""

from __future__ import annotations

from money.national_team.pnl import service

__all__ = ["service"]
