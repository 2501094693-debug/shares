"""外资券商席位监控（高盛 / 摩根大通 / 瑞银）。

- :mod:`money.foreign_seat.entities`  营业部/席位名称 → 实体（含排除词）+ 种子 orgcode
- :mod:`money.foreign_seat.store`     按交易日事件落盘 + orgcode 登记表
- :mod:`money.foreign_seat.service`   东财每日发现 + 同花顺 orgcode/画像 + 汇总/龙虎榜三分/个股/回补
- :mod:`money.foreign_seat.api`       FastAPI 路由（/api/money/foreign-seat/...）

⚠️ 口径：龙虎榜披露的是营业部席位，这里匹配这三家在华券商子公司
（高盛(中国)证券、摩根大通证券(中国)、瑞银证券）的营业部通道，仅近似追踪其
"通道活跃"，不等于母公司自营 / QFII 持仓，仅供参考。
"""

from __future__ import annotations

from money.foreign_seat import service, store
from money.foreign_seat.entities import (
    ENTITY_CODES,
    ENTITY_LABELS,
    SEED_ORGCODES,
    classify_orgcode,
    classify_seat,
    entity_label,
    normalize_entity,
)

__all__ = [
    "ENTITY_CODES",
    "ENTITY_LABELS",
    "SEED_ORGCODES",
    "classify_orgcode",
    "classify_seat",
    "entity_label",
    "normalize_entity",
    "store",
    "service",
]
