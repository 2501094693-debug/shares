"""外资券商席位识别：把龙虎榜营业部名称归类为高盛 / 摩根大通 / 瑞银。

口径说明（务必知悉）：
- 龙虎榜披露的是「营业部/席位」，不是机构本体。这三家在 A 股主要走其在华
  券商子公司（高盛(中国)证券、摩根大通证券(中国)、瑞银证券）的营业部席位，
  因此按营业部名匹配只能追踪其"通道活跃"，不等于其自营 / QFII 持仓。
- 匹配前先排除同业干扰：摩根士丹利（Morgan Stanley）在华主体无证券经纪营业部，
  与摩根大通无关；瑞信（Credit Suisse）与瑞银（UBS）是不同主体。
"""

from __future__ import annotations

import re
from typing import Optional

_EXCLUDE: tuple[re.Pattern[str], ...] = (
    re.compile(r"摩根士丹利|摩根史丹利|Morgan\s*Stanley", re.I),
    re.compile(r"瑞信|Credit\s*Suisse", re.I),
)

# 顺序无关（各实体互斥），但排除词必须先判
SEAT_ENTITIES: tuple[tuple[str, str, re.Pattern[str]], ...] = (
    ("gs", "高盛", re.compile(r"高盛|Goldman", re.I)),
    ("jpm", "摩根大通", re.compile(r"摩根大通|JPMorgan|J\.?\s*P\.?\s*Morgan", re.I)),
    ("ubs", "瑞银", re.compile(r"瑞银|UBS", re.I)),
)

ENTITY_LABELS: dict[str, str] = {code: label for code, label, _ in SEAT_ENTITIES}
ENTITY_CODES: tuple[str, ...] = tuple(ENTITY_LABELS.keys())

# 已知营业部 orgcode（同花顺营业部 ID，实测 2026-12 锁定；扫描时发现新营业部会自动补录）
SEED_ORGCODES: dict[str, dict[str, str]] = {
    "ff5f15dad72400af": {
        "name": "高盛(中国)证券上海浦东新区世纪大道证券营业部",
        "entity": "gs",
    },
    "ac8dd505526de15": {
        "name": "摩根大通证券(中国)上海银城中路证券营业部",
        "entity": "jpm",
    },
    "aad4bf387a9f44dc": {
        "name": "瑞银证券上海花园石桥路证券营业部",
        "entity": "ubs",
    },
}


def classify_seat(name: Optional[str]) -> Optional[str]:
    """营业部/席位名称 → 实体代码（gs/jpm/ubs）；非目标或需排除的返回 None。"""
    if not name:
        return None
    text = str(name).strip()
    if not text:
        return None
    for pat in _EXCLUDE:
        if pat.search(text):
            return None
    for code, _label, pat in SEAT_ENTITIES:
        if pat.search(text):
            return code
    return None


def entity_label(entity: str) -> str:
    return ENTITY_LABELS.get(entity, entity)


def normalize_entity(entity: Optional[str]) -> Optional[str]:
    """接受实体代码（gs/jpm/ubs）或中文标签（高盛/摩根大通/瑞银）；无效返回 None。"""
    text = str(entity or "").strip()
    if not text:
        return None
    low = text.lower()
    if low in ENTITY_LABELS:
        return low
    for code, label in ENTITY_LABELS.items():
        if text == label:
            return code
    aliases = {
        "goldman": "gs", "goldman sachs": "gs", "高盛证券": "gs",
        "jpmorgan": "jpm", "j.p. morgan": "jpm", "摩根大通证券": "jpm",
        "ubs": "ubs", "瑞士银行": "ubs", "瑞银证券": "ubs",
    }
    return aliases.get(low)


def classify_orgcode(orgcode: Optional[str], name: Optional[str] = None) -> Optional[str]:
    """优先用已知 orgcode 判定；否则回退按名称匹配。"""
    oc = (orgcode or "").strip().lower()
    if oc and oc in SEED_ORGCODES:
        return SEED_ORGCODES[oc].get("entity") or None
    return classify_seat(name)
