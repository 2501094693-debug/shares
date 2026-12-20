"""国家队实体识别：把十大股东户名归类为汇金 / 证金 / 社保等。

用于季报持仓穿透：对每只股票的十大股东（或十大流通股东），
若 HOLDER_NAME 命中下列正则，则认定该股东为国家队系机构。
"""

from __future__ import annotations

import re
from typing import Optional

# 顺序敏感：先匹配更具体的，避免 "国新" 抢在 "国新投资" 前面（此处无冲突，保留顺序习惯）
_NATIONAL_ENTITIES: tuple[tuple[str, str, re.Pattern[str]], ...] = (
    ("huijin",   "中央汇金",   re.compile(r"中央汇金|汇金资管")),
    ("zhengjin", "证金公司",   re.compile(r"中国证券金融|证金公司")),
    ("shebao",   "社保基金",   re.compile(r"全国社会保障基金|全国社保基金")),
    ("wutong",   "梧桐树",     re.compile(r"梧桐树投资")),
    ("guoxin",   "国新",       re.compile(r"国新投资|中国国新")),
    ("bigfund",  "大基金",     re.compile(r"国家集成电路产业投资基金")),
)

ENTITY_LABELS = {code: label for code, label, _ in _NATIONAL_ENTITIES}


def classify_holder(name: Optional[str]) -> Optional[str]:
    """返回 entity 代码（'huijin'/'zhengjin'/...），非国家队返回 None。"""
    if not name:
        return None
    text = str(name).strip()
    for code, _label, pat in _NATIONAL_ENTITIES:
        if pat.search(text):
            return code
    return None


def is_national(name: Optional[str]) -> bool:
    return classify_holder(name) is not None
