"""CMF：蔡金资金流量。

- ``compute_cmf``  纯函数：在日线序列上算 CLV / 资金流 / CMF
- ``analyze_cmf``  主入口：拉日线后调用 ``compute_cmf``

默认周期：20。CMF = Σ(CLV×Volume) / Σ Volume（近 period 根）。
"""

from __future__ import annotations

from company.analysis.line.indicator.volume.CMF.core import (
    DEFAULT_PERIOD,
    compute_cmf,
    money_flow_multiplier,
)
from company.analysis.line.indicator.volume.CMF.service import analyze_cmf

__all__ = [
    "DEFAULT_PERIOD",
    "analyze_cmf",
    "compute_cmf",
    "money_flow_multiplier",
]
