"""单股技术面结论总览：一次取数 → 指标结论 → 一句话评估。

支持 ``parts=core|compare|all`` 分批返回：core 跳过指数取数（快），
compare 仅对比类，all 六类全量。

本模块输出结构化结论字段（事件/分位/背离），
不作为画图数据源；单个指标失败以 {"ok": false, "error": ...} 降级，不影响整体。
"""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any, Callable

from core.codes import normalize_code

from company.analysis.line.day_data import fetch_kline_shared as fetch_kline

# 基础 / 趋势 / 动量 / 量能 / 波动 指标纯函数
from company.analysis.line.indicator.normal.average_line.core import compute_ma_alignment
from company.analysis.line.indicator.normal.volume.core import compute_volume
from company.analysis.line.indicator.normal.local_extrema.service import (
    compute_alternating_extrema,
)
from company.analysis.line.indicator.trend.MACD.core import compute_macd
from company.analysis.line.indicator.trend.ADX.core import compute_adx
from company.analysis.line.indicator.trend.SAR.core import compute_sar
from company.analysis.line.indicator.momentum.KDJ.core import compute_kdj
from company.analysis.line.indicator.momentum.RSI.core import compute_rsi
from company.analysis.line.indicator.momentum.CCI.core import compute_cci
from company.analysis.line.indicator.volume.ADL.core import compute_adl
from company.analysis.line.indicator.volume.CMF.core import compute_cmf
from company.analysis.line.indicator.volatility.BOLL.core import compute_boll
from company.analysis.line.indicator.volatility.NATR.core import compute_natr

from company.analysis.line.conclusion import core as c

DEFAULT_WARM_DAYS = 1500
DEFAULT_SPAN_DAYS = 400
MA_PERIODS = (3, 5, 10, 20, 60, 120, 240, 720)
RANK_WINDOWS = (3, 5, 10, 20, 60, 120, 240, 720)
COMPARE_WINDOWS = (3, 5, 10, 20, 60)


def _iso(value: str) -> str:
    digits = "".join(ch for ch in str(value or "") if ch.isdigit())
    if len(digits) < 8:
        raise ValueError(f"日期须为 YYYYMMDD 或 YYYY-MM-DD，收到 {value!r}")
    return f"{digits[:4]}-{digits[4:6]}-{digits[6:8]}"


def _bar_date(bar: dict[str, Any]) -> str:
    return str(bar.get("time") or bar.get("date") or "")[:10]


def _resolve_range(beg: str, end: str) -> tuple[str, str]:
    end_iso = _iso(end) if end else datetime.now().strftime("%Y-%m-%d")
    beg_iso = (
        _iso(beg)
        if beg
        else (datetime.strptime(end_iso, "%Y-%m-%d") - timedelta(days=DEFAULT_SPAN_DAYS)).strftime("%Y-%m-%d")
    )
    if beg_iso > end_iso:
        raise ValueError(f"起始日不能晚于结束日: {beg_iso} > {end_iso}")
    return beg_iso, end_iso


def _fetch_hist(code: str, beg_iso: str, end_iso: str, adjust: str, warm_days: int) -> dict[str, Any]:
    pad = (datetime.strptime(beg_iso, "%Y-%m-%d") - timedelta(days=int(warm_days))).strftime("%Y%m%d")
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


def _fetch_index_hist(index: str, beg_iso: str, end_iso: str) -> dict[str, Any]:
    """取指数日线（不复权），多源自动回退；失败时返回空 items 由上层降级。

    与前端指数图一致走 ``fetch_index_day``（同花顺 → 磁盘缓存 → 腾讯 → 东财），
    避免只打东财 push2 时 RemoteDisconnected 导致「指数有数据却提示不可用」。
    """
    try:
        from company.analysis.line.indicator.compare.series import fetch_index_day

        pack = fetch_index_day(
            index,
            beg=beg_iso.replace("-", ""),
            end=end_iso.replace("-", ""),
        )
    except Exception:  # noqa: BLE001
        return {"code": index, "name": "", "source": "", "items": []}
    items = sorted(pack.get("items") or [], key=_bar_date)
    return {
        "code": str(pack.get("code") or index),
        "name": str(pack.get("name") or ""),
        "source": str(pack.get("source") or ""),
        "items": items,
    }


def _fetch_free_float(code: str) -> float | None:
    """自由流通股（股）；供成交量占比使用，取不到返回 None。"""
    try:
        from company.analysis.line.indicator.normal.volume.service import (
            _fetch_free_float_shares,
        )

        return _fetch_free_float_shares(code)
    except Exception:  # noqa: BLE001
        return None


def _call(fn: Callable[..., Any], *args: Any, **kwargs: Any) -> dict[str, Any]:
    try:
        return {"ok": True, "result": fn(*args, **kwargs)}
    except Exception as exc:  # noqa: BLE001
        return {"ok": False, "error": str(exc)}


def _conclude(
    wrapped: dict[str, Any],
    fn: Callable[[dict[str, Any]], dict[str, Any]],
) -> dict[str, Any]:
    """指标结果 → 结论；指标失败时保留 ok=false。"""
    if not wrapped.get("ok"):
        return {"ok": False, "error": wrapped.get("error", "计算失败")}
    try:
        return {"ok": True, "result": fn(wrapped.get("result") or {})}
    except Exception as exc:  # noqa: BLE001
        return {"ok": False, "error": str(exc)}


def _signal(conclusion: dict[str, Any]) -> str:
    if not conclusion.get("ok"):
        return f"计算失败: {conclusion.get('error')}"
    return str((conclusion.get("result") or {}).get("signal") or "")


def _normalize_parts(parts: str) -> str:
    key = str(parts or "all").strip().lower()
    if key in ("", "all", "*"):
        return "all"
    if key in ("core", "base", "main"):
        return "core"
    if key in ("compare", "index", "相对", "对比"):
        return "compare"
    raise ValueError("parts 须为 all|core|compare")


def _build_compare_category(
    *,
    norm: str,
    index: str,
    beg_iso: str,
    end_iso: str,
    bars: list[dict[str, Any]],
    compare_windows: tuple[int, ...],
) -> tuple[dict[str, Any], dict[str, Any]]:
    """股指对比类；返回 ``(category_dict, idx_hist)``。指数失败时降级。"""
    idx_hist = _fetch_index_hist(index, beg_iso, end_iso)
    idx_bars = idx_hist["items"]
    if idx_bars:
        from company.analysis.line.indicator.compare.service import compare_from_bars

        compare = _call(
            compare_from_bars,
            norm,
            index,
            beg=beg_iso,
            end=end_iso,
            stock_bars=bars,
            index_bars=idx_bars,
        )
        idx_conclusion = _conclude(
            compare,
            lambda r: c.index_compare_conclusion(
                r, windows=compare_windows, index=index, index_name=idx_hist["name"],
            ),
        )
    else:
        idx_conclusion = {
            "ok": False,
            "error": "指数数据不可用",
            "result": c.index_compare_conclusion(
                {}, windows=compare_windows, index=index, index_name="",
            ),
        }
    return {"股指对比": idx_conclusion}, idx_hist


def build_conclusion(
    code: str,
    beg: str = "",
    end: str = "",
    *,
    adjust: str = "qfq",
    index: str = "000300",
    extrema_layers: int = 3,
    warm_days: int = DEFAULT_WARM_DAYS,
    div_window: int = 20,
    percentile_window: int = 60,
    long_percentile_window: int = 120,
    bandwidth_window: int = 60,
    adx_threshold: float = 25.0,
    compare_windows: tuple[int, ...] = COMPARE_WINDOWS,
    parts: str = "all",
) -> dict[str, Any]:
    """汇总单股技术面结论。

    ``parts``：
    - ``all``：六类全量（默认，兼容旧调用）
    - ``core``：基础/趋势/动量/量能/波动，跳过指数取数（快）
    - ``compare``：仅对比类（可单独二次请求）
    """
    part = _normalize_parts(parts)
    norm = normalize_code(code)
    if not norm:
        raise ValueError("无效股票代码")
    beg_iso, end_iso = _resolve_range(beg, end)

    hist = _fetch_hist(norm, beg_iso, end_iso, adjust, warm_days)
    bars = hist["items"]
    if not bars:
        raise ValueError("无日线数据")

    in_range = [b for b in bars if beg_iso <= _bar_date(b) <= end_iso]
    if not in_range:
        raise ValueError("区间内无交易日")
    close_now = _num(in_range[-1].get("close"))
    date_now = _bar_date(in_range[-1])

    categories: dict[str, dict[str, Any]] = {}

    if part in ("all", "core"):
        # 一次取数，共享计算
        ma = _call(compute_ma_alignment, bars, beg_iso, end_iso, periods=MA_PERIODS)
        ma_low = _call(
            compute_ma_alignment,
            bars,
            beg_iso,
            end_iso,
            periods=MA_PERIODS,
            price_field="low",
        )
        ma_high = _call(
            compute_ma_alignment,
            bars,
            beg_iso,
            end_iso,
            periods=MA_PERIODS,
            price_field="high",
        )
        volume = _call(
            compute_volume,
            bars,
            beg_iso,
            end_iso,
            free_float_shares=_fetch_free_float(norm),
        )
        extrema = _call(compute_alternating_extrema, bars, layers=extrema_layers)
        macd = _call(compute_macd, bars, beg_iso, end_iso)
        adx = _call(compute_adx, bars, beg_iso, end_iso)
        sar = _call(compute_sar, bars, beg_iso, end_iso)
        kdj = _call(compute_kdj, bars, beg_iso, end_iso)
        rsi = _call(compute_rsi, bars, beg_iso, end_iso)
        cci = _call(compute_cci, bars, beg_iso, end_iso)
        adl = _call(compute_adl, bars, beg_iso, end_iso)
        cmf = _call(compute_cmf, bars, beg_iso, end_iso)
        boll = _call(compute_boll, bars, beg_iso, end_iso)
        natr = _call(compute_natr, bars, beg_iso, end_iso)

        categories.update({
            "基础类": {
                "均线(最高)": _conclude(
                    ma_high,
                    lambda r: c.ma_conclusion(r, periods=MA_PERIODS[:5]),
                ),
                "均线": _conclude(ma, lambda r: c.ma_conclusion(r, periods=MA_PERIODS[:5])),
                "均线(最低)": _conclude(
                    ma_low,
                    lambda r: c.ma_conclusion(r, periods=MA_PERIODS[:5]),
                ),
                "成交量": _conclude(volume, c.volume_conclusion),
                "价格前低": _conclude(
                    extrema,
                    # 排名用全量历史（含暖机）计算，保证 120/240/720 日窗口有足够样本；
                    # close_now / date_now 取分析区间末根，与全量末根一致。
                    lambda r: c.price_position_conclusion(
                        {"ok": True, "result": r}, close_now, date_now, bars,
                        rank_windows=RANK_WINDOWS,
                    ),
                ),
            },
            "趋势类": {
                "MACD": _conclude(macd, c.macd_conclusion),
                "ADX": _conclude(adx, lambda r: c.adx_conclusion(r, threshold=adx_threshold)),
                "SAR": _conclude(sar, c.sar_conclusion),
            },
            "动量类": {
                "KDJ": _conclude(
                    kdj,
                    lambda r: c.kdj_conclusion(
                        r, div_window=div_window, percentile_window=percentile_window,
                    ),
                ),
                "RSI": _conclude(
                    rsi,
                    lambda r: c.rsi_conclusion(
                        r,
                        div_window=div_window,
                        percentile_window=percentile_window,
                        long_percentile_window=long_percentile_window,
                    ),
                ),
                "CCI": _conclude(
                    cci, lambda r: c.cci_conclusion(r, percentile_window=percentile_window)
                ),
            },
            "量能类": {
                "ADL": _conclude(
                    adl,
                    lambda r: c.adl_conclusion(
                        r, div_window=div_window, percentile_window=percentile_window,
                    ),
                ),
                "CMF": _conclude(cmf, lambda r: c.cmf_conclusion(r, window=div_window)),
            },
            "波动类": {
                "BOLL": _conclude(
                    boll,
                    lambda r: c.boll_conclusion(r, bandwidth_window=bandwidth_window),
                ),
                "NATR": _conclude(
                    natr,
                    lambda r: c.natr_conclusion(
                        r,
                        percentile_window=percentile_window,
                        long_percentile_window=long_percentile_window,
                    ),
                ),
            },
        })

    idx_hist: dict[str, Any] = {"code": index, "name": "", "source": "", "items": []}
    if part in ("all", "compare"):
        # 对比类：指数单独取数，失败时降级但不影响其他类别
        compare_cat, idx_hist = _build_compare_category(
            norm=norm,
            index=index,
            beg_iso=beg_iso,
            end_iso=end_iso,
            bars=bars,
            compare_windows=compare_windows,
        )
        categories["对比类"] = compare_cat

    evaluation: dict[str, str] = {}
    for cat in categories.values():
        for name, wrapped in cat.items():
            evaluation[name] = _signal(wrapped)

    return {
        "meta": {
            "code": norm,
            "name": hist["name"],
            "source": hist["source"],
            "beg": beg_iso,
            "end": end_iso,
            "adjust": adjust,
            "trading_days": len(in_range),
            "close": close_now,
            "index": index,
            "index_name": idx_hist.get("name") or "",
            "parts": part,
            "windows": {
                "div": div_window,
                "percentile": percentile_window,
                "long_percentile": long_percentile_window,
                "bandwidth": bandwidth_window,
            },
        },
        "categories": categories,
        "evaluation": evaluation,
    }


def _num(value: Any) -> float | None:
    if value is None or value == "":
        return None
    try:
        n = float(value)
    except (TypeError, ValueError):
        return None
    return n if n == n else None


__all__ = ["build_conclusion"]
