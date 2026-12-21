"""国家队监控：按板块划分的“最可能使用”宽基 ETF 清单。

不再只取每指数头部一只，而是**按板块收录该板块所有规模足以容纳平准资金**的宽基 ETF。
同指数的第二、三梯队（如沪深300的易方达/华夏/嘉实）同样可能被国家队大额申购，漏掉会低估信号。

入选标准（基于 2026-12 实测规模）：
1. 宽基指数板块（沪深300 / 上证50 / 中证500 / 中证1000 / 创业板 / 科创50 / 中证A500）；
2. 规模 ≳ 150 亿——小于此的盘子容不下平准资金，国家队基本不会走；
3. 排除行业 / 风格（红利等）/ 小规模同名 ETF。

结构：

    {
        "板块名": [
            {"code": "...", "secid": "...", "name": "...", "issuer": "...", "priority": 0},
            ...
        ],
        ...
    }

``priority`` 为该板块内部的相对可能性（0=最核心，1=次核心，2=补充）：

- 同一板块内按规模降序排列；
- 每个板块列 1~4 只，取规模最大、流动性最好的那些。

数据随规模变化会缓慢漂移，调整清单只改本文件。
"""

from __future__ import annotations

from typing import TypedDict


class EtfMeta(TypedDict):
    code: str
    secid: str
    name: str
    issuer: str
    priority: int


# 按板块分组；每组内按规模（优先级）降序。
UNIVERSE_BY_SECTOR: dict[str, tuple[EtfMeta, ...]] = {
    "沪深300": (
        {"code": "510300", "secid": "1.510300", "name": "沪深300ETF", "issuer": "华泰柏瑞", "priority": 0},
        {"code": "510310", "secid": "1.510310", "name": "沪深300ETF", "issuer": "易方达", "priority": 0},
        {"code": "510330", "secid": "1.510330", "name": "沪深300ETF", "issuer": "华夏", "priority": 0},
        {"code": "159919", "secid": "0.159919", "name": "沪深300ETF", "issuer": "嘉实", "priority": 0},
    ),
    "上证50": (
        {"code": "510050", "secid": "1.510050", "name": "上证50ETF", "issuer": "华夏", "priority": 0},
    ),
    "中证500": (
        {"code": "510500", "secid": "1.510500", "name": "中证500ETF", "issuer": "南方", "priority": 0},
        {"code": "159922", "secid": "0.159922", "name": "中证500ETF", "issuer": "嘉实", "priority": 1},
    ),
    "中证1000": (
        {"code": "512100", "secid": "1.512100", "name": "中证1000ETF", "issuer": "南方", "priority": 0},
        {"code": "560010", "secid": "1.560010", "name": "中证1000ETF", "issuer": "广发", "priority": 1},
    ),
    "创业板": (
        {"code": "159915", "secid": "0.159915", "name": "创业板ETF", "issuer": "易方达", "priority": 0},
        {"code": "159949", "secid": "0.159949", "name": "创业板50ETF", "issuer": "华安", "priority": 1},
    ),
    "科创50": (
        {"code": "588000", "secid": "1.588000", "name": "科创50ETF", "issuer": "华夏", "priority": 0},
        {"code": "588080", "secid": "1.588080", "name": "科创50ETF", "issuer": "易方达", "priority": 0},
    ),
    "中证A500": (
        {"code": "159338", "secid": "0.159338", "name": "中证A500ETF", "issuer": "国泰", "priority": 0},
        {"code": "512050", "secid": "1.512050", "name": "中证A500ETF", "issuer": "华夏", "priority": 1},
    ),
}

# 沪深300 指数（用于“逆势护盘”判定）
CSI300_INDEX = {"secid": "1.000300", "name": "沪深300"}


def all_metas() -> list[dict]:
    """把分组清单展平为扁平列表（供 fetcher 迭代）。"""
    out: list[dict] = []
    for sector, metas in UNIVERSE_BY_SECTOR.items():
        for m in metas:
            out.append({**m, "sector": sector})
    return out


def by_code(code: str) -> EtfMeta | None:
    code = (code or "").strip()
    for metas in UNIVERSE_BY_SECTOR.values():
        for m in metas:
            if m["code"] == code:
                return m
    return None


def sector_of(code: str) -> str | None:
    code = (code or "").strip()
    for sector, metas in UNIVERSE_BY_SECTOR.items():
        for m in metas:
            if m["code"] == code:
                return sector
    return None


def core_codes() -> list[str]:
    """各板块 priority==0 的核心代码。"""
    out: list[str] = []
    for metas in UNIVERSE_BY_SECTOR.values():
        out.extend(m["code"] for m in metas if m["priority"] == 0)
    return out


def sectors() -> tuple[str, ...]:
    return tuple(UNIVERSE_BY_SECTOR.keys())
