"""单股技术面总览：日线数据 → 五类指标 → 画图 series → 简要评估。

五类指标全部直接调用 ``company.analysis.line.indicator`` 下的 ``compute_*``
纯函数（一次取数、共享同一份日线），不重复拉网：

- 基础类：均线  average_line.compute_ma_alignment / 局部极值 local_extrema.compute_alternating_extrema
- 趋势类：MACD / ADX / SAR
- 动量类：RSI / KDJ / CCI
- 量能类：ADL / CMF
- 波动类：BOLL / NATR

报告顺序：``daily`` → ``series``（画图精简序列）→ ``categories`` → ``evaluation``。
"""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any, Callable

from core.codes import normalize_code

from company.line.fetcher import fetch_kline

# —— 基础类 normal ——
from company.analysis.line.indicator.normal.average_line.core import compute_ma_alignment
from company.analysis.line.indicator.normal.local_extrema.service import (
    compute_alternating_extrema,
)
# —— 趋势类 trend ——
from company.analysis.line.indicator.trend.MACD.core import compute_macd
from company.analysis.line.indicator.trend.ADX.core import compute_adx
from company.analysis.line.indicator.trend.SAR.core import compute_sar
# —— 动量类 momentum ——
from company.analysis.line.indicator.momentum.RSI.core import compute_rsi
from company.analysis.line.indicator.momentum.KDJ.core import compute_kdj
from company.analysis.line.indicator.momentum.CCI.core import compute_cci
# —— 量能类 volume ——
from company.analysis.line.indicator.volume.ADL.core import compute_adl
from company.analysis.line.indicator.volume.CMF.core import compute_cmf
# —— 波动类 volatility ——
from company.analysis.line.indicator.volatility.BOLL.core import compute_boll
from company.analysis.line.indicator.volatility.NATR.core import compute_natr

# 暖机自然日：覆盖均线 60+2、Wilder/MACD 收敛，以及局部极值 ~600 交易日。
DEFAULT_WARM_DAYS = 950
# 默认展示区间（自然日，约 120 交易日），仅在不传 beg 时使用。
DEFAULT_SPAN_DAYS = 180
# 日线数据默认最多展示多少根（0 = 区间全量，供走势图画布）。
DEFAULT_DAILY_LIMIT = 0
# 前端默认可见窗口提示根数。
DEFAULT_VIEW_SIZE_HINT = 90


def _iso(value: str) -> str:
    digits = "".join(ch for ch in str(value or "") if ch.isdigit())
    if len(digits) < 8:
        raise ValueError(f"日期须为 YYYYMMDD 或 YYYY-MM-DD，收到 {value!r}")
    return f"{digits[:4]}-{digits[4:6]}-{digits[6:8]}"


def _bar_date(bar: dict[str, Any]) -> str:
    return str(bar.get("time") or bar.get("date") or "")[:10]


def _resolve_range(beg: str, end: str) -> tuple[str, str]:
    end_iso = _iso(end) if end else datetime.now().strftime("%Y-%m-%d")
    if beg:
        beg_iso = _iso(beg)
    else:
        beg_iso = (
            datetime.strptime(end_iso, "%Y-%m-%d") - timedelta(days=DEFAULT_SPAN_DAYS)
        ).strftime("%Y-%m-%d")
    if beg_iso > end_iso:
        raise ValueError(f"起始日不能晚于结束日: {beg_iso} > {end_iso}")
    return beg_iso, end_iso


def _fetch_hist(
    code: str, beg_iso: str, end_iso: str, adjust: str, warm_days: int
) -> dict[str, Any]:
    pad = (
        datetime.strptime(beg_iso, "%Y-%m-%d") - timedelta(days=int(warm_days))
    ).strftime("%Y%m%d")
    pack = fetch_kline(
        code,
        period="day",
        adjust=adjust,
        beg=pad,
        end=end_iso.replace("-", ""),
        limit=10000,
    )
    items = sorted(pack.get("items") or [], key=_bar_date)
    return {
        "code": str(pack.get("code") or code),
        "name": str(pack.get("name") or ""),
        "source": str(pack.get("source") or ""),
        "items": items,
    }


def _daily_view(
    items: list[dict[str, Any]], beg_iso: str, end_iso: str, limit: int
) -> list[dict[str, Any]]:
    rows = [
        {
            "date": _bar_date(b),
            # 与前端 drawKlineChart 对齐：time 与 date 同值
            "time": _bar_date(b),
            "open": b.get("open"),
            "high": b.get("high"),
            "low": b.get("low"),
            "close": b.get("close"),
            "volume": b.get("volume"),
        }
        for b in items
        if beg_iso <= _bar_date(b) <= end_iso
    ]
    if limit and len(rows) > limit:
        return rows[-limit:]
    return rows


def _series_rows(
    wrapped: dict[str, Any], keys: tuple[str, ...]
) -> list[dict[str, Any]]:
    """从指标 result.items 投影画图用精简序列。"""
    if not wrapped.get("ok"):
        return []
    result = wrapped.get("result") or {}
    items = result.get("items") or []
    out: list[dict[str, Any]] = []
    for row in items:
        d = str(row.get("date") or "")[:10]
        if not d:
            continue
        point: dict[str, Any] = {"date": d, "time": d}
        for key in keys:
            if key in ("date", "time"):
                continue
            if key in row:
                point[key] = row.get(key)
        out.append(point)
    return out


def _project_series(categories: dict[str, dict[str, Any]]) -> dict[str, list]:
    """五类指标 → 前端画图 series（字段精简、按日对齐）。"""
    basic = categories.get("基础类") or {}
    trend = categories.get("趋势类") or {}
    momentum = categories.get("动量类") or {}
    volume = categories.get("量能类") or {}
    volatility = categories.get("波动类") or {}

    extrema_wrapped = basic.get("局部极值") or {}
    extrema_list: list[dict[str, Any]] = []
    if extrema_wrapped.get("ok"):
        for e in (extrema_wrapped.get("result") or {}).get("extrema") or []:
            d = str(e.get("date") or "")[:10]
            if not d:
                continue
            extrema_list.append(
                {
                    "date": d,
                    "type": e.get("type"),
                    "price": e.get("price"),
                    "layer": e.get("layer"),
                }
            )

    return {
        "ma": _series_rows(
            basic.get("均线") or {},
            (
                "date", "close",
                "ma3", "ma5", "ma10", "ma20", "ma60",
                "slope_3", "slope_5", "slope_10", "slope_20", "slope_60",
                "accel_3", "accel_5", "accel_10", "accel_20", "accel_60",
                "diff_3", "diff_5", "diff_10", "diff_20", "diff_60",
                "dir", "spread",
            ),
        ),
        "extrema": extrema_list,
        "macd": _series_rows(trend.get("MACD") or {}, ("date", "dif", "dea", "macd")),
        "adx": _series_rows(
            trend.get("ADX") or {}, ("date", "adx", "plus_di", "minus_di")
        ),
        "sar": _series_rows(
            trend.get("SAR") or {}, ("date", "sar", "trend", "reversal")
        ),
        "rsi": _series_rows(momentum.get("RSI") or {}, ("date", "rsi")),
        "kdj": _series_rows(momentum.get("KDJ") or {}, ("date", "k", "d", "j")),
        "cci": _series_rows(momentum.get("CCI") or {}, ("date", "cci")),
        "adl": _series_rows(volume.get("ADL") or {}, ("date", "adl")),
        "cmf": _series_rows(volume.get("CMF") or {}, ("date", "cmf")),
        "boll": _series_rows(
            volatility.get("BOLL") or {},
            ("date", "upper", "mid", "lower", "pb", "bandwidth"),
        ),
        "natr": _series_rows(volatility.get("NATR") or {}, ("date", "atr", "natr")),
    }


def _call(fn: Callable[..., dict], *args: Any, **kwargs: Any) -> dict[str, Any]:
    try:
        return {"ok": True, "result": fn(*args, **kwargs)}
    except Exception as exc:  # noqa: BLE001
        return {"ok": False, "error": str(exc)}


# ------------------------- 简要评估（每指标一句） -------------------------
def _latest(wrapped: dict[str, Any]) -> dict[str, Any] | None:
    if not wrapped.get("ok"):
        return None
    return (wrapped.get("result") or {}).get("latest")


def _failed(wrapped: dict[str, Any]) -> str | None:
    if wrapped.get("ok"):
        return None
    return f"计算失败：{wrapped.get('error')}"


def _eval_ma(wrapped: dict[str, Any]) -> str:
    if (msg := _failed(wrapped)) is not None:
        return msg
    d = _latest(wrapped) or {}
    dirn = d.get("dir")
    spread = d.get("spread")
    close = d.get("close")
    ma5, ma10, ma20 = d.get("ma5"), d.get("ma10"), d.get("ma20")
    if dirn is None:
        return "均线尚未收敛，数据不足"
    if (
        dirn > 0.6
        and close is not None
        and None not in (ma5, ma10, ma20)
        and close > ma5 > ma10 > ma20  # type: ignore[operator]
    ):
        tag = "多头排列，股价站上短中期均线"
    elif dirn < -0.6 and close is not None and ma20 is not None and close < ma20:
        tag = "空头排列，股价受制于均线"
    else:
        tag = "均线缠绕，方向不明"
    return f"{tag}（dir={dirn}, 开口={spread}）"


def _eval_extrema(wrapped: dict[str, Any], close: float | None) -> str:
    if (msg := _failed(wrapped)) is not None:
        return msg
    result = wrapped.get("result") or {}
    extrema = result.get("extrema") or []
    if not extrema:
        return "区间内无明显峰谷"
    peaks = [e for e in extrema if e.get("type") == "peak"]
    troughs = [e for e in extrema if e.get("type") == "trough"]
    last_peak = peaks[-1] if peaks else None
    last_trough = troughs[-1] if troughs else None
    parts: list[str] = []
    if last_trough:
        parts.append(f"最近波谷 {last_trough.get('date')}@{last_trough.get('price')}")
    if last_peak:
        parts.append(f"最近波峰 {last_peak.get('date')}@{last_peak.get('price')}")
    pos = ""
    if close is not None and last_peak and last_trough:
        lo, hi = last_trough.get("price"), last_peak.get("price")
        if lo is not None and hi is not None and hi > lo:
            pos = f"；现价处峰谷之间 {round((close - lo) / (hi - lo) * 100, 1)}%"
    return ("；".join(parts) if parts else f"共 {result.get('extrema_count', 0)} 个峰谷") + pos


def _eval_macd(wrapped: dict[str, Any]) -> str:
    if (msg := _failed(wrapped)) is not None:
        return msg
    d = _latest(wrapped) or {}
    dif, dea, hist = d.get("dif"), d.get("dea"), d.get("macd")
    if dif is None or dea is None:
        return "数据不足"
    cross = "金叉" if dif > dea else "死叉"
    zone = "零轴上" if dif > 0 else "零轴下"
    box = "红柱" if (hist or 0) > 0 else "绿柱"
    return f"DIF={dif}, DEA={dea}, {zone}{cross}/{box}"


def _eval_adx(wrapped: dict[str, Any]) -> str:
    if (msg := _failed(wrapped)) is not None:
        return msg
    d = _latest(wrapped) or {}
    adx, pdi, mdi = d.get("adx"), d.get("plus_di"), d.get("minus_di")
    if adx is None:
        return "数据不足"
    trend = "趋势强" if adx >= 25 else "震荡"
    side = "+DI>-DI(偏多)" if (pdi or 0) > (mdi or 0) else "-DI>+DI(偏空)"
    return f"ADX={adx}（{trend}），{side}"


def _eval_sar(wrapped: dict[str, Any]) -> str:
    if (msg := _failed(wrapped)) is not None:
        return msg
    d = _latest(wrapped) or {}
    if d.get("trend") == 1:
        tag = "多头趋势（SAR 在下方）"
    elif d.get("trend") == -1:
        tag = "空头趋势（SAR 在上方）"
    else:
        tag = "趋势未定"
    if d.get("reversal"):
        tag += "，当日翻转"
    return tag


def _eval_rsi(wrapped: dict[str, Any]) -> str:
    if (msg := _failed(wrapped)) is not None:
        return msg
    d = _latest(wrapped) or {}
    r = d.get("rsi")
    if r is None:
        return "数据不足"
    tag = "超买" if r > 70 else "超卖" if r < 30 else "中性"
    return f"RSI={r}（{tag}）"


def _eval_kdj(wrapped: dict[str, Any]) -> str:
    if (msg := _failed(wrapped)) is not None:
        return msg
    d = _latest(wrapped) or {}
    k, dd, j = d.get("k"), d.get("d"), d.get("j")
    if k is None or dd is None:
        return "数据不足"
    side = "K>D(偏多)" if k > dd else "K<D(偏空)"
    over = "，J>100 超买" if (j or 0) > 100 else "，J<0 超卖" if (j or 0) < 0 else ""
    return f"K={k}, D={dd}, J={j}，{side}{over}"


def _eval_cci(wrapped: dict[str, Any]) -> str:
    if (msg := _failed(wrapped)) is not None:
        return msg
    d = _latest(wrapped) or {}
    c = d.get("cci")
    if c is None:
        return "数据不足"
    tag = "强势区(>100)" if c > 100 else "弱势区(<-100)" if c < -100 else "常态区"
    return f"CCI={c}（{tag}）"


def _eval_adl(wrapped: dict[str, Any]) -> str:
    if (msg := _failed(wrapped)) is not None:
        return msg
    result = wrapped.get("result") or {}
    items = result.get("items") or []
    if len(items) < 3:
        return "数据不足"
    a0, a2 = items[-1].get("adl"), items[-3].get("adl")
    c0, c2 = items[-1].get("close"), items[-3].get("close")
    if None in (a0, a2, c0, c2):
        return "数据不足"
    adl_up = a0 - a2  # type: ignore[operator]
    price_up = c0 - c2  # type: ignore[operator]
    if adl_up > 0 and price_up > 0:
        return f"ADL={a0}，与价同步上行"
    if adl_up < 0 and price_up > 0:
        return f"ADL={a0}，价涨量能背离(顶背离)"
    if adl_up > 0 and price_up < 0:
        return f"ADL={a0}，价跌量能回升(底背离)"
    return f"ADL={a0}，走平/同步下行"


def _eval_cmf(wrapped: dict[str, Any]) -> str:
    if (msg := _failed(wrapped)) is not None:
        return msg
    d = _latest(wrapped) or {}
    c = d.get("cmf")
    if c is None:
        return "数据不足"
    tag = "强流入" if c > 0.1 else "流入" if c > 0 else "流出"
    return f"CMF={c}（{tag}）"


def _eval_boll(wrapped: dict[str, Any]) -> str:
    if (msg := _failed(wrapped)) is not None:
        return msg
    d = _latest(wrapped) or {}
    pb, bw = d.get("pb"), d.get("bandwidth")
    if pb is None:
        return "数据不足"
    pos = (
        "突破上轨"
        if pb > 1
        else "沿上轨"
        if pb > 0.5
        else "沿下轨"
        if pb > 0
        else "跌破下轨"
    )
    return f"pb={pb}（{pos}），带宽={bw}"


def _eval_natr(wrapped: dict[str, Any]) -> str:
    if (msg := _failed(wrapped)) is not None:
        return msg
    d = _latest(wrapped) or {}
    n = d.get("natr")
    if n is None:
        return "数据不足"
    tag = "高波动" if n > 3 else "中波动" if n >= 1 else "低波动"
    return f"NATR={n}（{tag}）"


# ------------------------------- 主入口 -------------------------------
def build_technical_analysis(
    code: str,
    beg: str = "",
    end: str = "",
    *,
    adjust: str = "qfq",
    daily_limit: int = DEFAULT_DAILY_LIMIT,
    warm_days: int = DEFAULT_WARM_DAYS,
    extrema_layers: int = 3,
) -> dict[str, Any]:
    """汇总单股五类技术指标：日线数据 → 计算结果 → 简要评估。"""
    norm = normalize_code(code)
    if not norm:
        raise ValueError("无效股票代码")
    beg_iso, end_iso = _resolve_range(beg, end)

    hist = _fetch_hist(norm, beg_iso, end_iso, adjust, warm_days)
    bars = hist["items"]
    if not bars:
        raise ValueError("无日线数据")

    # ① 日线数据（区间内，末尾 daily_limit 根）
    daily = _daily_view(bars, beg_iso, end_iso, daily_limit)
    close_now = daily[-1]["close"] if daily else None

    # ② 五类指标计算结果（全部调用 indicator 下纯函数）
    categories: dict[str, dict[str, Any]] = {
        "基础类": {
            "均线": _call(
                compute_ma_alignment,
                bars,
                beg_iso,
                end_iso,
                periods=(3, 5, 10, 20, 60),
            ),
            "局部极值": _call(compute_alternating_extrema, bars, layers=extrema_layers),
        },
        "趋势类": {
            "MACD": _call(compute_macd, bars, beg_iso, end_iso),
            "ADX": _call(compute_adx, bars, beg_iso, end_iso),
            "SAR": _call(compute_sar, bars, beg_iso, end_iso),
        },
        "动量类": {
            "RSI": _call(compute_rsi, bars, beg_iso, end_iso),
            "KDJ": _call(compute_kdj, bars, beg_iso, end_iso),
            "CCI": _call(compute_cci, bars, beg_iso, end_iso),
        },
        "量能类": {
            "ADL": _call(compute_adl, bars, beg_iso, end_iso),
            "CMF": _call(compute_cmf, bars, beg_iso, end_iso),
        },
        "波动类": {
            "BOLL": _call(compute_boll, bars, beg_iso, end_iso),
            "NATR": _call(compute_natr, bars, beg_iso, end_iso),
        },
    }

    # ③ 简要评估（每指标一句）
    evaluation: dict[str, str] = {
        "均线": _eval_ma(categories["基础类"]["均线"]),
        "局部极值": _eval_extrema(categories["基础类"]["局部极值"], close_now),
        "MACD": _eval_macd(categories["趋势类"]["MACD"]),
        "ADX": _eval_adx(categories["趋势类"]["ADX"]),
        "SAR": _eval_sar(categories["趋势类"]["SAR"]),
        "RSI": _eval_rsi(categories["动量类"]["RSI"]),
        "KDJ": _eval_kdj(categories["动量类"]["KDJ"]),
        "CCI": _eval_cci(categories["动量类"]["CCI"]),
        "ADL": _eval_adl(categories["量能类"]["ADL"]),
        "CMF": _eval_cmf(categories["量能类"]["CMF"]),
        "BOLL": _eval_boll(categories["波动类"]["BOLL"]),
        "NATR": _eval_natr(categories["波动类"]["NATR"]),
    }

    return {
        "meta": {
            "code": norm,
            "name": hist["name"],
            "source": hist["source"],
            "beg": beg_iso,
            "end": end_iso,
            "adjust": adjust,
            "trading_days": sum(
                1 for b in bars if beg_iso <= _bar_date(b) <= end_iso
            ),
            "close": close_now,
            "view_size_hint": DEFAULT_VIEW_SIZE_HINT,
        },
        "daily": daily,
        "series": _project_series(categories),
        "categories": categories,
        "evaluation": evaluation,
    }
