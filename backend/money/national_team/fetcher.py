"""国家队监控：ETF 份额快照采集。

从东财 push2 取单只场内 ETF 的**总份额、总市值、成交额**。ETF 没有直接
的"今日净申赎"接口，因此靠"每日收盘后快照差分"估算：

    某日净申购估算 ≈ (今日总份额 − 昨日总份额) × 单位净值（≈ 总市值 / 总份额）

份额正增长才是真金白银进场，成交额只是二级市场换手（不计入净申购）。
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from core.http import get_json

API = "https://push2.eastmoney.com/api/qt/stock/get"
_FIELDS = "f43,f47,f48,f57,f58,f59,f60,f84,f85,f116"


@dataclass
class EtfSnapshot:
    code: str
    secid: str
    name: str
    price: float | None          # 最新价（元）
    prev_price: float | None     # 昨收（元）
    shares: float | None         # 总份额（份）
    circ_shares: float | None    # 流通份额（份）
    market_value: float | None   # 总市值（元）
    amount: float | None         # 当日成交额（元）
    volume: float | None         # 当日成交量（手）
    nav_unit: float | None       # 每份净值估算（总市值 / 总份额）
    fetched_at: str


def _as_float(value: Any) -> float | None:
    try:
        return None if value is None or value == "" else float(value)
    except (TypeError, ValueError):
        return None


def _price(value: Any, decimals: Any) -> float | None:
    n = _as_float(value)
    d = _as_float(decimals) or 3  # 基金默认 3 位小数；缺失按 3 位保守兜底
    if n is None:
        return None
    return n / (10 ** d)


def fetch_one(code: str, secid: str) -> EtfSnapshot | None:
    """抓取单只 ETF 的当前快照。失败返回 None（不抛异常，避免单只掉线拖垮全批）。"""
    try:
        payload = get_json(
            API,
            params={"secid": secid, "fields": _FIELDS},
            timeout=15,
            retries=1,
        )
    except Exception:  # noqa: BLE001
        return None
    data = (payload or {}).get("data")
    if not isinstance(data, dict):
        return None

    shares = _as_float(data.get("f84"))
    market_value = _as_float(data.get("f116"))
    price = _price(data.get("f43"), data.get("f59"))
    prev_price = _price(data.get("f60"), data.get("f59"))

    # 总市值 / 总份额 ≈ 每份净值，比单独 f43 更稳（不受小数位缩放影响）
    nav_unit: float | None = None
    if shares and market_value and shares > 0:
        nav_unit = market_value / shares
    elif price is not None:
        nav_unit = price

    return EtfSnapshot(
        code=code,
        secid=secid,
        name=str(data.get("f58") or ""),
        price=price,
        prev_price=prev_price,
        shares=shares,
        circ_shares=_as_float(data.get("f85")),
        market_value=market_value,
        amount=_as_float(data.get("f48")),
        volume=_as_float(data.get("f47")),
        nav_unit=nav_unit,
        fetched_at="",  # 被调用方统一补
    )


def fetch_all(metas: list[dict[str, str]]) -> list[EtfSnapshot]:
    """按序抓取全部 ETF，串行（避免短时间并发被东财拦截）。"""
    from time import strftime

    now = strftime("%Y-%m-%d %H:%M:%S")
    out: list[EtfSnapshot] = []
    for meta in metas:
        snap = fetch_one(meta["code"], meta["secid"])
        if snap is not None:
            snap.fetched_at = now
            out.append(snap)
    return out
