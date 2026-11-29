"""投机盘口：区间内涨停次数与炸板次数。

日线口径（不复权价）::

    涨停价 = round_half_up(昨收 × (1 + 涨停幅度), 2)
    涨停：最高价触及涨停价，且收盘价封住涨停价
    炸板：最高价触及涨停价，但收盘价未封住

同一交易日二者互斥。盘中开板后又回封的，日线只能记为涨停，看不到炸板。
无涨跌幅限制的交易日（如新股前几日）最高价会明显越过理论涨停价，跳过不计。
"""

from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal
from typing import Any

from core.codes import normalize_code
from core.fmt import to_float

# 创业板注册制涨跌幅 20% 起始日
GEM_20_SINCE = "2020-08-24"
# 价格比较：1 分钱容差
_TICK = 0.01
KIND_LIMIT_UP = "limit_up"
KIND_BROKEN = "broken"


def _iso(value: str) -> str:
    digits = "".join(ch for ch in str(value or "") if ch.isdigit())
    if len(digits) < 8:
        raise ValueError(f"日期须为 YYYYMMDD 或 YYYY-MM-DD，收到 {value!r}")
    return f"{digits[:4]}-{digits[4:6]}-{digits[6:8]}"


def _bar_date(bar: dict[str, Any]) -> str:
    return str(bar.get("time") or bar.get("date") or "")[:10]


def _round2(value: float) -> float:
    return float(
        Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    )


def _is_st(name: str) -> bool:
    return "ST" in str(name or "").upper()


def limit_up_rate(code: str, name: str = "", date: str = "") -> float:
    """该标的当日涨停幅度（小数）。ST 5%；688 / 注册制创业板 20%；北交所 30%；其余 10%。"""
    if _is_st(name):
        return 0.05
    bare = normalize_code(code)
    if not bare:
        return 0.10
    if bare.startswith("688"):
        return 0.20
    if bare.startswith(("300", "301")):
        day = ""
        if date:
            try:
                day = _iso(date)
            except ValueError:
                day = ""
        if not day or day >= GEM_20_SINCE:
            return 0.20
        return 0.10
    if bare.startswith(("8", "4")):
        return 0.30
    return 0.10


def limit_up_price(prev_close: float, rate: float) -> float:
    """理论涨停价（A 股四舍五入到分）。"""
    if prev_close <= 0 or rate <= 0:
        raise ValueError("昨收与涨停幅度须为正")
    factor = Decimal("1") + Decimal(str(rate))
    return float(
        (Decimal(str(prev_close)) * factor).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
    )


def _slice_with_prev(
    bars: list[dict[str, Any]],
    beg: str,
    end: str = "",
) -> tuple[list[dict[str, Any]], dict[str, Any] | None]:
    """截取 [beg, end]，并尽量带回区间前一根作为昨收。"""
    beg_iso = _iso(beg)
    end_iso = _iso(end) if end else "9999-12-31"
    if beg_iso > end_iso:
        raise ValueError(f"起始日不能晚于结束日: {beg_iso} > {end_iso}")
    ordered = sorted(bars, key=_bar_date)
    prev: dict[str, Any] | None = None
    out: list[dict[str, Any]] = []
    for bar in ordered:
        d = _bar_date(bar)
        if not d:
            continue
        if d < beg_iso:
            prev = bar
            continue
        if d > end_iso:
            break
        out.append(bar)
    if not out:
        raise ValueError(f"区间 [{beg_iso}, {end_iso if end else '最新'}] 无交易日")
    return out, prev


def _no_limit_session(high: float, limit_px: float) -> bool:
    """最高价明显高于理论涨停价 → 当日很可能无涨跌幅限制。"""
    return high > limit_px + max(0.03, limit_px * 0.003)


def _touched(price: float, limit_px: float) -> bool:
    return price + 1e-9 >= limit_px - 1e-9 or abs(price - limit_px) < _TICK / 2


def compute_boards(
    bars: list[dict[str, Any]],
    beg: str,
    end: str = "",
    *,
    code: str = "",
    name: str = "",
    return_history: bool = False,
) -> dict[str, Any]:
    """在已排序日线上统计涨停 / 炸板（纯函数）。

    - ``beg`` / ``end``：``YYYY-MM-DD`` 或 ``YYYYMMDD``；``end`` 空则用序列最后一根
    - 区间第一根需要前一日收盘；若序列里没有，该日无法判定则跳过
    """
    ordered, prev_bar = _slice_with_prev(bars, beg, end)
    beg_iso = _iso(beg)
    prev_close = to_float((prev_bar or {}).get("close")) if prev_bar else None

    limit_up: list[dict[str, Any]] = []
    broken: list[dict[str, Any]] = []
    history: list[dict[str, Any]] = []
    skipped = 0

    for bar in ordered:
        d = _bar_date(bar)
        open_px = to_float(bar.get("open"))
        high = to_float(bar.get("high"))
        low = to_float(bar.get("low"))
        close = to_float(bar.get("close"))
        if high is None or close is None or high <= 0 or close <= 0:
            skipped += 1
            prev_close = close if close is not None and close > 0 else prev_close
            continue
        if prev_close is None or prev_close <= 0:
            skipped += 1
            prev_close = float(close)
            continue

        rate = limit_up_rate(code, name, d)
        limit_px = limit_up_price(float(prev_close), rate)
        pct = (float(close) / float(prev_close) - 1.0) * 100.0
        no_cap = _no_limit_session(float(high), limit_px)
        hit = (not no_cap) and _touched(float(high), limit_px)
        sealed = hit and _touched(float(close), limit_px)
        kind = KIND_LIMIT_UP if sealed else (KIND_BROKEN if hit else None)
        one_word = False
        if sealed and open_px is not None and low is not None:
            one_word = (
                _touched(float(open_px), limit_px)
                and _touched(float(low), limit_px)
                and _touched(float(high), limit_px)
            )
        row = {
            "date": d,
            "prev_close": _round2(float(prev_close)),
            "limit_price": limit_px,
            "rate": rate,
            "open": None if open_px is None else float(open_px),
            "high": float(high),
            "low": None if low is None else float(low),
            "close": float(close),
            "pct": round(pct, 4),
            "kind": kind,
            "one_word": one_word,
        }
        if kind == KIND_LIMIT_UP:
            limit_up.append(row)
        elif kind == KIND_BROKEN:
            broken.append(row)
        if return_history:
            history.append(row)
        prev_close = float(close)

    used_end = _bar_date(ordered[-1])
    out: dict[str, Any] = {
        "beg": _bar_date(ordered[0]),
        "end": used_end,
        "input_beg": beg_iso,
        "input_end": _iso(end) if end else None,
        "count": len(ordered),
        "skipped": skipped,
        "limit_up_count": len(limit_up),
        "broken_count": len(broken),
        "touch_count": len(limit_up) + len(broken),
        "one_word_count": sum(1 for row in limit_up if row.get("one_word")),
        "limit_up": limit_up,
        "broken": broken,
    }
    if return_history:
        out["history"] = history
    return out
