"""投机盘口：区间涨停次数与炸板次数。

- ``compute_boards``  纯函数：在日线序列上判定收盘涨停 / 盘中炸板
- ``analyze_boards``  主入口：拉不复权日线后调用 ``compute_boards``
"""

from __future__ import annotations

from company.analysis.line.speculation.core import (
    compute_boards,
    limit_up_price,
    limit_up_rate,
)
from company.analysis.line.speculation.service import analyze_boards

__all__ = [
    "analyze_boards",
    "compute_boards",
    "limit_up_price",
    "limit_up_rate",
]
