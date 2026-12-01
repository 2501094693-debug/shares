"""涨跌停行业炒作 / 退潮：按申万一/二/三级聚合日池。

- ``pulse.aggregate_day``  纯函数
- ``daycache``             历史日磁盘缓存 / 当日短 TTL
- ``service``              拉 steep 日池 + 聚合 + 缓存
"""

from analysis.speculation.pulse import aggregate_day
from analysis.speculation.service import service

__all__ = ["aggregate_day", "service"]
