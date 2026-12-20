"""同花顺「手机版」数据接入公共层。

同花顺龙虎榜 / 营业部（游资）相关页面分布在两套域名，实测规律：

- ``data.hexin.cn``（手机版，UTF-8，服务端渲染，免 cookie）
    - ``/market/lhyyb/orgcode/{orgcode}/``     营业部画像（三档统计 + 成功率曲线 + 成交历史）
    - ``/market/longhustock/code/{code}/``     个股龙虎榜（买卖前五营业部，带 orgcode）
- ``data.10jqka.com.cn``（桌面版，GBK，需 Referer）
    - ``/ifmarket/lhbhistory/...``              历史上榜明细（HTML 片段，10 条/页）
    - ``/ifmarket/xtyyb/...``                   携手营业部（HTML 片段）
    - ``/dataapi/limit_up/...``                 涨停池 / 连板 / 板块（JSON）

注意：``ifmarket`` / ``dataapi`` 在 ``data.hexin.cn`` 上要么空返回要么 404，
必须走桌面域名；营业部「画像页」和「个股龙虎榜页」则是手机版独有的那一套。

历史深度：``lhbhistory`` 正序 / 倒序最多到 ~70 页（约近 2~3 个月），再翻是空表。
App 里「1 年 4000+ 条 / 每日成交额前 3 / 净买入柱状图」走的是带签名的私有接口，
公网并未暴露。
"""

from __future__ import annotations

import re
from typing import Any

from core.codes import safe_str
from core.fmt import to_float
from core.http import get_json, get_text

MOBILE_BASE = "https://data.hexin.cn"
DESKTOP_BASE = "https://data.10jqka.com.cn"

SOURCE = "tonghuashun_mobile"

_UA_MOBILE = (
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) "
    "AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
)
_UA_DESKTOP = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36"
)

_ORGCODE_IN_URL = re.compile(r"/orgcode/([0-9a-fA-F]+)")
_ORGCODE_HEX = re.compile(r"[0-9a-fA-F]{8,32}")


def normalize_orgcode(value: Any) -> str:
    """把 orgcode / 详情页 URL 统一成小写 hex 段。

    例如 ``/market/lhyyb/orgcode/ff5f15dad72400af/`` → ``ff5f15dad72400af``。
    解析不出返回空串。
    """
    text = safe_str(value)
    if not text:
        return ""
    match = _ORGCODE_IN_URL.search(text)
    if match:
        return match.group(1).lower()
    match = _ORGCODE_HEX.search(text)
    return match.group(0).lower() if match else ""


def mobile_text(
    path: str,
    *,
    params: dict[str, Any] | None = None,
    referer: str | None = None,
    timeout: float = 20.0,
) -> str:
    """手机版（data.hexin.cn，UTF-8）GET 文本。"""
    url = path if path.startswith("http") else MOBILE_BASE + path
    query = dict(params or {})
    # 不带 source=other 时，data.hexin.cn 会 302 到 eq.10jqka.com.cn 再弹回，
    # 而 core.http 不吃重定向；带上后直接 200。
    query.setdefault("source", "other")
    headers = {
        "User-Agent": _UA_MOBILE,
        "Referer": referer or (MOBILE_BASE + "/"),
    }
    return get_text(url, params=query, headers=headers, timeout=timeout, encoding="utf-8")


def desktop_text(
    path: str,
    *,
    params: dict[str, Any] | None = None,
    referer: str | None = None,
    timeout: float = 20.0,
) -> str:
    """桌面版（data.10jqka.com.cn，GBK）GET 文本（ifmarket 片段）。"""
    url = path if path.startswith("http") else DESKTOP_BASE + path
    headers = {
        "User-Agent": _UA_DESKTOP,
        "Referer": referer or (DESKTOP_BASE + "/"),
    }
    return get_text(url, params=params, headers=headers, timeout=timeout, encoding="gbk")


def desktop_json(
    path: str,
    *,
    params: dict[str, Any] | None = None,
    referer: str | None = None,
    timeout: float = 20.0,
) -> Any:
    """桌面版 JSON（dataapi 接口族）。"""
    url = path if path.startswith("http") else DESKTOP_BASE + path
    headers = {
        "User-Agent": _UA_MOBILE,
        "Referer": referer or (DESKTOP_BASE + "/"),
    }
    return get_json(url, params=params, headers=headers, timeout=timeout)


def strip_tags(text: Any) -> str:
    raw = re.sub(r"<[^>]+>", "", safe_str(text))
    return re.sub(r"\s+", " ", raw).strip()


_MONEY_RE = re.compile(r"^\s*(-?[\d.]+)\s*(亿|万|元)?\s*$")


def parse_yuan(value: Any) -> float | None:
    """``'0.23亿'`` / ``'1262.1万'`` / ``'21.8'`` → 元（float）。"""
    text = safe_str(value).replace(",", "").replace("%", "")
    if not text or text == "-":
        return None
    match = _MONEY_RE.match(text)
    if not match:
        return None
    number = to_float(match.group(1))
    if number is None:
        return None
    unit = match.group(2) or ""
    if unit == "亿":
        return round(number * 1e8, 2)
    if unit == "万":
        return round(number * 1e4, 2)
    return number


def parse_pct(value: Any) -> float | None:
    """``'7.05%'`` / ``'-3.47'`` → 百分数数值（float，不带 %）。"""
    text = safe_str(value).replace("%", "").replace(",", "")
    return to_float(text)


def parse_wan(value: Any) -> float | None:
    """表格里已是「万」为单位的裸数字 → 元。"""
    number = to_float(safe_str(value).replace(",", "").replace("%", ""))
    return round(number * 1e4, 2) if number is not None else None
