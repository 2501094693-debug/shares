"""ADL：累积/派发线。

- ``compute_adl``  纯函数：在日线序列上算 CLV / 资金流 / ADL
- ``analyze_adl``  主入口：拉日线后调用 ``compute_adl``

ADL_t = ADL_{t−1} + CLV_t × Volume；CLV 由收盘在当日高低区间的相对位置决定。
"""

from __future__ import annotations

from company.analysis.line.indicator.volume.ADL.core import (
    compute_adl,
    money_flow_multiplier,
)
from company.analysis.line.indicator.volume.ADL.service import analyze_adl

__all__ = [
    "analyze_adl",
    "compute_adl",
    "money_flow_multiplier",
]
