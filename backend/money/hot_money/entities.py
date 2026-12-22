"""游资席位识别与归一。

龙虎榜披露的是「营业部 / 席位名称」。这里把「游资」定义为上榜营业部席位：

- 保留：普通证券营业部（东财 ``dept_type`` 为「营业部」的席位）。
- 剔除：机构专用席位、沪深股通（陆股通）专用席位，以及东财对「非营业部」
  的投资者分类标签（自然人 / 中小投资者 / 机构投资者等）。

同一营业部可能因名称写法不同被拆开统计，这里用 ``normalize_dept`` 做轻量归一。
"""

from __future__ import annotations

import re
from typing import Optional

# 命中即判定「非游资」，直接剔除
# - 机构专用：机构席位
# - 沪深/港股通：北向及跨境通道
# - 自然人 / 投资者：东财对「非营业部」的投资者分类标签，不是游资营业部
_EXCLUDE_KEYWORDS: tuple[str, ...] = (
    "机构专用",
    "沪股通",
    "深股通",
    "陆股通",
    "港股通",
    "自然人",
    "中小投资者",
    "机构投资者",
    "其他投资者",
)

# 东财席位类型里代表机构的取值
_INSTITUTION_TYPES = {"机构", "机构专用"}

_SPACE_RE = re.compile(r"\s+")


def normalize_dept(name: Optional[str]) -> str:
    """营业部名称归一：去空白、去首尾标点，便于同名同席位合并。"""
    text = str(name or "").strip()
    if not text:
        return ""
    text = _SPACE_RE.sub("", text)
    return text.strip("　 ")


def is_hot_seat(name: Optional[str], dept_type: Optional[str] = "") -> bool:
    """判断某个上榜席位是否为「游资」（普通营业部，排除机构 / 陆股通 / 投资者分类）。"""
    dept = normalize_dept(name)
    if not dept:
        return False
    if str(dept_type or "").strip() in _INSTITUTION_TYPES:
        return False
    for kw in _EXCLUDE_KEYWORDS:
        if kw in dept:
            return False
    return True


def seat_category(name: Optional[str], dept_type: Optional[str] = "") -> str:
    """席位分类标签：``游资`` / ``机构`` / ``其他``。"""
    dept = normalize_dept(name)
    if not dept:
        return "其他"
    if str(dept_type or "").strip() in _INSTITUTION_TYPES or "机构专用" in dept:
        return "机构"
    if is_hot_seat(dept, dept_type):
        return "游资"
    return "其他"
