"""技术面结论纯函数：结构化字段 + 一句话信号。

设计原则：

- 最近一次事件 + 持续天数，而非当前状态单点判断
- 自身历史分位，而非 RSI>70 / NATR>3 这类静态阈值
- 窗口级背离检测，而非最近 2 根 vs 3 根的点对点比较

所有函数均为纯函数，输入指标 compute_* 的结果 dict，输出结论 dict。
"""

from __future__ import annotations

from typing import Any, Callable, Sequence

DIGITS = 4

# --------------------------- 通用工具 ---------------------------


def _num(value: Any) -> float | None:
    if value is None or value == "":
        return None
    try:
        n = float(value)
    except (TypeError, ValueError):
        return None
    return n if n == n else None


def _r(value: float | None, digits: int = DIGITS) -> float | None:
    return None if value is None else round(value, digits)


def _rows(result: dict[str, Any] | None) -> list[dict[str, Any]]:
    if not isinstance(result, dict):
        return []
    return [r for r in (result.get("items") or []) if isinstance(r, dict) and r.get("date")]


def _series(result: dict[str, Any] | None, key: str) -> list[float | None]:
    return [_num(r.get(key)) for r in _rows(result)]


def _dates(result: dict[str, Any] | None) -> list[str]:
    return [str(r.get("date"))[:10] for r in _rows(result)]


def scan_threshold_events(
    items: Sequence[dict[str, Any]],
    key: str,
    threshold: float | Callable[[dict[str, Any]], float | None],
    above_label: str,
    below_label: str,
) -> dict[str, Any] | None:
    """扫描 ``key`` 最近一次穿越 ``threshold`` 的事件。

    ``threshold`` 可为常数，也可为按行计算的函数（如 BOLL 中轨、ADL 均线）。
    返回 ``{"signal": ..., "date": ..., "days": ...}``；无穿越时以首个
    有效状态为起点计持续天数。``days`` 为含事件日的交易日数。
    """
    valid: list[tuple[str, str]] = []
    for row in items:
        if not isinstance(row, dict):
            continue
        date = str(row.get("date") or "")[:10]
        value = _num(row.get(key))
        if not date or value is None:
            continue
        line = threshold(row) if callable(threshold) else threshold
        line_v = _num(line)
        if line_v is None:
            continue
        valid.append((date, "above" if value > line_v else "below"))
    if not valid:
        return None

    change_at: int | None = None
    for i in range(len(valid) - 1, 0, -1):
        if valid[i - 1][1] != valid[i][1]:
            change_at = i
            break
    start = change_at if change_at is not None else 0
    state = valid[start][1]
    return {
        "signal": above_label if state == "above" else below_label,
        "date": valid[start][0],
        "days": len(valid) - start,
    }


def percentile_of(
    series: Sequence[float | None],
    value: float | None,
    window: int,
) -> float | None:
    """当前值在近 ``window`` 日自身序列中的分位（0~1，1=最高）。"""
    v = _num(value)
    if v is None:
        return None
    vals = [float(x) for x in list(series)[-window:] if _num(x) is not None]
    if not vals:
        return None
    le = sum(1 for x in vals if x <= v)
    return round(le / len(vals), DIGITS)


def slope_of(series: Sequence[float | None], window: int) -> dict[str, Any]:
    """近 ``window`` 日最小二乘斜率；输出归一化方向与数值。"""
    vals = [float(x) for x in list(series)[-window:] if _num(x) is not None]
    if len(vals) < 2:
        return {"direction": "数据不足", "slope": None}
    n = len(vals)
    mx = (n - 1) / 2.0
    my = sum(vals) / n
    den = sum((i - mx) ** 2 for i in range(n))
    if den <= 0:
        return {"direction": "走平", "slope": 0.0}
    slope = sum((i - mx) * (v - my) for i, v in enumerate(vals)) / den
    norm = slope / abs(my) if my else slope
    direction = "上行" if norm > 0.005 else "下行" if norm < -0.005 else "走平"
    return {"direction": direction, "slope": _r(slope, 6)}


def detect_divergence(
    price_series: Sequence[float | None],
    indicator_series: Sequence[float | None],
    window: int,
) -> dict[str, Any]:
    """窗口级价格/指标背离检测。

    把窗口分前后两半比较：后半段价格创出更高高点、但指标未同步创出
    更高高点 → 顶背离；后半段价格创出更低低点、但指标未同步走低
    → 底背离。指标走平或反向均视为"未确认"，避免恒定序列被误判。
    """
    prices = [float(x) for x in list(price_series)[-window:] if _num(x) is not None]
    inds = [float(x) for x in list(indicator_series)[-window:] if _num(x) is not None]
    n = min(len(prices), len(inds))
    if n < 5:
        return {"type": "none", "window": n}
    prices, inds = prices[-n:], inds[-n:]
    mid = n // 2
    eps = 1e-9
    price_new_high = max(prices[mid:]) > max(prices[:mid]) + eps
    price_new_low = min(prices[mid:]) < min(prices[:mid]) - eps
    ind_confirm_high = max(inds[mid:]) > max(inds[:mid]) + eps
    ind_confirm_low = min(inds[mid:]) < min(inds[:mid]) - eps
    if price_new_high and not ind_confirm_high:
        return {"type": "顶背离", "window": n, "price_high": True, "indicator_high": False}
    if price_new_low and not ind_confirm_low:
        return {"type": "底背离", "window": n, "price_low": True, "indicator_low": False}
    return {"type": "none", "window": n}


def _latest(result: dict[str, Any] | None) -> dict[str, Any]:
    if not isinstance(result, dict):
        return {}
    latest = result.get("latest")
    return dict(latest) if isinstance(latest, dict) else {}


def _consecutive_days(values: Sequence[bool]) -> int:
    """末尾连续为 True 的元素个数。"""
    n = 0
    for v in reversed(list(values)):
        if not v:
            break
        n += 1
    return n


# --------------------------- 基础类 ---------------------------


# 均线斜率方向判定阈值（隔日斜率 = (MA_t − MA_{t−1}) / close）
_SLOPE_EPS = 0.0005


def _slope_state(value: float | None) -> str | None:
    if value is None:
        return None
    if value > _SLOPE_EPS:
        return "向上"
    if value < -_SLOPE_EPS:
        return "向下"
    return "走平"


def _slope_direction_days(rows: Sequence[dict[str, Any]], period: int) -> int:
    """末尾连续保持同一斜率方向（向上/向下/走平）的交易日数。"""
    state: str | None = None
    count = 0
    for row in reversed(list(rows)):
        cur = _slope_state(_num(row.get(f"slope_{period}")))
        if cur is None:
            break
        if state is None:
            state = cur
            count = 1
        elif cur == state:
            count += 1
        else:
            break
    return count


def _cum_diff(rows: Sequence[dict[str, Any]], period: int) -> float | None:
    """最近 ``period`` 个交易日（收盘 − 均线）的累计价差。

    ``3 日`` 就是累计最近 3 天的差值，``5 日`` 就是最近 5 天……
    若该窗口内任一日的价差不可用，返回 None。
    """
    total = 0.0
    cnt = 0
    for row in reversed(list(rows)):
        v = _num(row.get(f"diff_{period}"))
        if v is None:
            break
        total += v
        cnt += 1
        if cnt >= period:
            break
    if cnt < period:
        return None
    return total


def _mean_accel(rows: Sequence[dict[str, Any]], period: int) -> float | None:
    """最近 ``period`` 个交易日加速度（``accel_{period}``）的算术平均。

    单日加速度（隔日斜率差）噪声较大，取该周期近 ``period`` 日均值更稳定；
    窗口沿用周期自身天数，与「站稳」行（最近 p 日累计）保持一致。
    窗口内任一日的加速度不可用则返回 None。
    """
    vals: list[float] = []
    for row in reversed(list(rows)):
        v = _num(row.get(f"accel_{period}"))
        if v is None:
            break
        vals.append(v)
        if len(vals) >= period:
            break
    if len(vals) < period:
        return None
    return sum(vals) / len(vals)


def ma_conclusion(result: dict[str, Any] | None, periods: Sequence[int] = (3, 5, 10, 20, 60)) -> dict[str, Any]:
    latest = _latest(result)
    rows = _rows(result)
    slope: dict[str, float | None] = {}
    diff: dict[str, float | None] = {}
    diff_cum: dict[str, float | None] = {}
    direction: dict[str, str] = {}
    slope_days: dict[str, int] = {}
    hold: dict[str, str] = {}
    accel: dict[str, float | None] = {}
    accel_mean: dict[str, float | None] = {}
    for p in periods:
        s = _num(latest.get(f"slope_{p}"))
        dv = _num(latest.get(f"diff_{p}"))
        slope[str(p)] = _r(s, 8)
        diff[str(p)] = _r(dv)
        # 价差 = 最近 p 个交易日（收盘 − 均线）的累计
        diff_cum[str(p)] = _r(_cum_diff(rows, p))
        direction[str(p)] = _slope_state(s) or "数据不足"
        # 斜率同向持续天数
        slope_days[str(p)] = _slope_direction_days(rows, p)
        # 价差站稳 / 跌破（收盘 ≥ 均线即站稳）
        if dv is None:
            hold[str(p)] = "数据不足"
        else:
            hold[str(p)] = "站稳" if dv >= 0 else "跌破"
        # 加速度 = 隔日斜率差（accel_t = slope_t − slope_{t−1}），取最新一根
        accel[str(p)] = _r(_num(latest.get(f"accel_{p}")), 8)
        # 加速度均值：各周期分别取自身近 p 日加速度的平均
        accel_mean[str(p)] = _r(_mean_accel(rows, p), 8)
    up = [str(p) for p in periods if direction.get(str(p)) == "向上"]
    down = [str(p) for p in periods if direction.get(str(p)) == "向下"]
    flat = [str(p) for p in periods if direction.get(str(p)) == "走平"]
    parts = []
    if up:
        parts.append(f"{'/'.join(up)} 日线向上")
    if down:
        parts.append(f"{'/'.join(down)} 日线向下")
    if flat:
        parts.append(f"{'/'.join(flat)} 日线走平")
    return {
        "slope": slope,
        "diff": diff,
        "diff_cum": diff_cum,
        "direction": direction,
        "slope_days": slope_days,
        "hold": hold,
        "accel": accel,
        "accel_mean": accel_mean,
        "signal": "，".join(parts) if parts else "数据不足",
    }


def price_position_conclusion(
    extrema_result: dict[str, Any] | None,
    close: float | None,
    date: str,
    bars: Sequence[dict[str, Any]],
    rank_windows: Sequence[int] = (3, 5, 10, 20, 60, 120, 240, 720),
    layers: int = 3,
) -> dict[str, Any]:
    """近峰/近谷 + N 日价格排名。近峰谷直接复用 nearest_prior_extrema 语义。"""
    from company.analysis.line.backtesting.MACD.core import nearest_prior_extrema

    extrema = []
    if isinstance(extrema_result, dict) and extrema_result.get("ok"):
        extrema = ((extrema_result.get("result") or {}).get("extrema")) or []
    near = nearest_prior_extrema(close, date, extrema)
    closes = [_num(b.get("close")) for b in bars if _num(b.get("close")) is not None]
    rank: dict[str, int | None] = {}
    percentile: dict[str, float | None] = {}
    for n in rank_windows:
        window = closes[-n:]
        if len(window) < n or _num(close) is None:
            rank[str(n)] = None
            percentile[str(n)] = None
            continue
        c = float(close)
        greater = sum(1 for x in window if x > c)
        equal = sum(1 for x in window if x == c)
        avg_rank = greater + (equal + 1) / 2.0
        rank[str(n)] = round(avg_rank, 1)
        percentile[str(n)] = round((n - avg_rank) / (n - 1), DIGITS) if n > 1 else None

    closer = near.get("closer_label") or "无参考峰谷"
    parts = [f"现价更接近 {closer}"]
    if near.get("closer_date"):
        parts.append(f"{near['closer_date']} @{near.get('closer_price')}")
    r60 = rank.get("60")
    if r60 is not None:
        parts.append(f"近 60 日排第 {r60}/60")

    # 最近若干个峰/谷点（按日期倒序），供前端列表展示
    recent: list[dict[str, Any]] = []
    base = _num(close)
    day = str(date or "")[:10]
    if base is not None and day:
        # 收集全部峰谷点（按 index 升序），便于配对左右相邻（相反类型）峰谷
        valid: list[dict[str, Any]] = []
        for pt in extrema:
            d = str(pt.get("date") or "")[:10]
            typ = str(pt.get("type") or "")
            price = _num(pt.get("price"))
            idx = pt.get("index")
            if not d or price is None or typ not in ("peak", "trough") or idx is None:
                continue
            valid.append(
                {"date": d, "type": typ, "price": float(price), "index": int(idx)}
            )
        valid.sort(key=lambda x: x["index"])
        picked: list[dict[str, Any]] = []
        for k, v in enumerate(valid):
            if v["date"] >= day:
                continue
            left = valid[k - 1] if k - 1 >= 0 else None
            right = valid[k + 1] if k + 1 < len(valid) else None
            left_chg = (
                (v["price"] - left["price"]) / left["price"]
                if left and left["price"]
                else None
            )
            right_chg = (
                (right["price"] - v["price"]) / v["price"]
                if right and v["price"]
                else None
            )
            left_span = v["index"] - left["index"] if left else None
            right_span = right["index"] - v["index"] if right else None
            # 距离现价，以峰/谷价为基础：(收盘 − 峰谷价) / 峰谷价
            dist = (base - v["price"]) / v["price"] if v["price"] else None
            picked.append(
                {
                    "date": v["date"],
                    "type": "峰" if v["type"] == "peak" else "谷",
                    "price": round(v["price"], 4),
                    "left_span": left_span,
                    "left_chg": round(left_chg, 6) if left_chg is not None else None,
                    "right_span": right_span,
                    "right_chg": round(right_chg, 6) if right_chg is not None else None,
                    "dist": round(dist, 6) if dist is not None else None,
                }
            )
        recent = picked[-6:][::-1]

    return {
        "near": near,
        "rank": rank,
        "percentile": percentile,
        "recent": recent,
        "signal": "，".join(parts),
    }


def volume_conclusion(
    result: dict[str, Any] | None,
    *,
    period: int = 20,
) -> dict[str, Any]:
    """成交量结论：当日量能位置（相对均量标准差）+ 累计量占比 + 超限天数。"""
    latest = _latest(result)
    source = result if isinstance(result, dict) else {}
    volume = _num(latest.get("volume"))
    cum_periods = [int(p) for p in (source.get("cum_periods") or [])]
    stat_periods = [int(p) for p in (source.get("stat_periods") or [])]

    cum_vol = {str(p): _num(latest.get(f"cum_vol_{p}")) for p in cum_periods}
    cum_ratio = {str(p): _num(latest.get(f"cum_vol_ratio_{p}")) for p in cum_periods}
    stats: dict[str, dict[str, Any]] = {}
    for p in stat_periods:
        stats[str(p)] = {
            "mean": _num(latest.get(f"mean_{p}")),
            "std": _num(latest.get(f"std_{p}")),
            "gt1": _num(latest.get(f"gt1_{p}")),
            "gt2": _num(latest.get(f"gt2_{p}")),
            "gt3": _num(latest.get(f"gt3_{p}")),
        }

    mean = _num(latest.get(f"mean_{period}"))
    std = _num(latest.get(f"std_{period}"))
    state = "数据不足"
    z: float | None = None
    if volume is not None and mean is not None and std is not None:
        if std > 0:
            z = (volume - mean) / std
            if z > 3:
                state = "异常放量"
            elif z > 2:
                state = "显著放量"
            elif z > 1:
                state = "放量"
            elif z < -1:
                state = "缩量"
            else:
                state = "正常"
        else:
            state = "正常"

    parts: list[str] = []
    if state != "数据不足":
        if z is not None:
            parts.append(f"当日{state}（{z:+.2f}σ vs {period}日均量）")
        else:
            parts.append(f"当日{state}")
    for p in [period, *cum_periods]:
        ratio = cum_ratio.get(str(p))
        if ratio is not None:
            parts.append(f"{p}日累计量占自由流通股 {ratio * 100:.2f}%")
            break
    gt2 = stats.get(str(period), {}).get("gt2")
    if gt2 is not None and gt2 > 0:
        parts.append(f"近{period}日 >2σ {int(gt2)} 日")

    return {
        "state": state,
        "z_score": _r(z),
        "period": int(period),
        "cum_vol": cum_vol,
        "cum_ratio": cum_ratio,
        "stats": stats,
        "signal": "，".join(parts) if parts else "数据不足",
    }


# --------------------------- 趋势类 ---------------------------
def macd_conclusion(result: dict[str, Any] | None) -> dict[str, Any]:
    rows = _rows(result)
    if not rows:
        return {"signal": "数据不足"}

    def cross_state(row: dict[str, Any]) -> str | None:
        dif, dea = _num(row.get("dif")), _num(row.get("dea"))
        if dif is None or dea is None:
            return None
        return "金叉" if dif > dea else "死叉"

    crosses: list[tuple[str, str, float | None]] = []
    for row in rows:
        s = cross_state(row)
        if s:
            crosses.append((str(row["date"])[:10], s, _num(row.get("dea"))))
    if not crosses:
        return {"signal": "数据不足"}
    change_at = 0
    for i in range(len(crosses) - 1, 0, -1):
        if crosses[i - 1][1] != crosses[i][1]:
            change_at = i
            break
    cross = crosses[change_at][1]
    # 水上/水下按交叉发生当日 DEA 所在的一侧判定：金叉时 DEA 仍在 0 轴下方的属于水下金叉，
    # 之后 DEA 升破 0 轴并不构成新的交叉，不能改称水上金叉。
    cross_dea = crosses[change_at][2]
    underwater = cross_dea is None or cross_dea <= 0
    zone = "水下" if underwater else "水上"
    latest = _latest(result)
    dea = _num(latest.get("dea"))
    return {
        "signal": zone + cross,
        "date": crosses[change_at][0],
        "days": len(crosses) - change_at,
        "dif": _r(_num(latest.get("dif"))),
        "dea": _r(dea),
        "underwater": underwater,
        "zone_now": "水上" if dea is not None and dea > 0 else "水下",
    }


def adx_conclusion(result: dict[str, Any] | None, threshold: float = 25.0) -> dict[str, Any]:
    rows = _rows(result)
    if not rows:
        return {"signal": "数据不足"}
    di_event = scan_threshold_events(
        rows,
        "plus_di",
        lambda r: _num(r.get("minus_di")),
        "+DI上穿-DI(转多)",
        "-DI上穿+DI(转空)",
    )
    adx_event = scan_threshold_events(
        rows,
        "adx",
        threshold,
        "ADX上穿阈值(趋势转强)",
        "ADX下穿阈值(转震荡)",
    )
    latest = _latest(result)
    adx = _num(latest.get("adx"))
    main = di_event or adx_event
    parts: list[str] = []
    if main:
        parts.append(f"{main['signal']}，已持续 {main['days']} 个交易日")
    if adx is not None:
        parts.append(f"ADX={_r(adx)}（{'趋势强' if adx >= threshold else '震荡'}）")
    return {
        "signal": "，".join(parts) if parts else "数据不足",
        "di_cross": di_event,
        "adx_cross": adx_event,
        "adx": _r(adx),
        "trend_strong": adx is not None and adx >= threshold,
        "threshold": threshold,
    }


def sar_conclusion(result: dict[str, Any] | None) -> dict[str, Any]:
    rows = _rows(result)
    if not rows:
        return {"signal": "数据不足"}
    states: list[tuple[str, int]] = []
    for r in rows:
        t = _num(r.get("trend"))
        if t is not None:
            states.append((str(r["date"])[:10], 1 if t > 0 else -1))
    if not states:
        return {"signal": "数据不足"}
    change_at = 0
    for i in range(len(states) - 1, 0, -1):
        if states[i - 1][1] != states[i][1]:
            change_at = i
            break
    trend = states[change_at][1]
    latest = _latest(result)
    parts = ["多头趋势（SAR 在下方）" if trend > 0 else "空头趋势（SAR 在上方）",
             f"已持续 {len(states) - change_at} 个交易日"]
    if latest.get("reversal"):
        parts.append("当日翻转")
    return {
        "signal": "，".join(parts),
        "trend": trend,
        "date": states[change_at][0],
        "days": len(states) - change_at,
        "sar": _r(_num(latest.get("sar"))),
        "reversal": bool(latest.get("reversal")),
    }


# --------------------------- 动量类 ---------------------------


def kdj_conclusion(
    result: dict[str, Any] | None,
    *,
    div_window: int = 20,
    percentile_window: int = 60,
) -> dict[str, Any]:
    rows = _rows(result)
    latest = _latest(result)
    k, d, j = _num(latest.get("k")), _num(latest.get("d")), _num(latest.get("j"))
    cross = scan_threshold_events(
        rows,
        "k",
        lambda r: _num(r.get("d")),
        "K上穿D(金叉)",
        "K下穿D(死叉)",
    )
    zone = "高位区" if k is not None and k > 80 else "低位区" if k is not None and k < 20 else "中位区"
    j_flags = [(_num(r.get("j")) or 0) > 100 or (_num(r.get("j")) or 0) < 0 for r in rows]
    extreme = _consecutive_days(j_flags)
    j_state = "正常"
    if j is not None and j > 100:
        j_state = "超买(J>100)"
    elif j is not None and j < 0:
        j_state = "超卖(J<0)"
    parts = []
    if cross:
        parts.append(f"{cross['signal']}，已持续 {cross['days']} 个交易日")
    parts.append(zone)
    if j_state != "正常":
        parts.append(f"{j_state}已 {extreme} 日")
    return {
        "k": _r(k), "d": _r(d), "j": _r(j), "zone": zone,
        "cross": cross,
        "j_extreme": {"state": j_state, "days": extreme},
        "j_percentile": percentile_of(_series(result, "j"), j, percentile_window),
        "signal": "，".join(parts) if parts else "数据不足",
    }


def rsi_conclusion(
    result: dict[str, Any] | None,
    *,
    div_window: int = 20,
    percentile_window: int = 60,
    long_percentile_window: int = 120,
) -> dict[str, Any]:
    rows = _rows(result)
    latest = _latest(result)
    rsi = _num(latest.get("rsi"))
    candidates = [
        scan_threshold_events(rows, "rsi", line, label_up, label_down)
        for line, label_up, label_down in (
            (50.0, "上穿50中轴", "下穿50中轴"),
            (70.0, "上穿70超买线", "下穿70超买线"),
            (30.0, "上穿30超卖线", "下穿30超卖线"),
        )
    ]
    events = [e for e in candidates if e]
    event = max(events, key=lambda e: e["date"]) if events else None
    close_series = _series(result, "close")
    rsi_series = _series(result, "rsi")
    div = detect_divergence(close_series, rsi_series, div_window)
    pct60 = percentile_of(rsi_series, rsi, percentile_window)
    pct120 = percentile_of(rsi_series, rsi, long_percentile_window)
    parts = []
    if rsi is not None:
        parts.append(f"RSI={_r(rsi)}")
    if pct60 is not None:
        parts.append(f"处近 {percentile_window} 日 {pct60 * 100:.0f}% 分位")
    if event:
        parts.append(f"{event['date']} {event['signal']}，已持续 {event['days']} 日")
    if div["type"] != "none":
        parts.append(f"近 {div['window']} 日{div['type']}")
    else:
        parts.append("无背离")
    return {
        "rsi": _r(rsi), "event": event,
        "percentile_60": pct60, "percentile_120": pct120,
        "divergence": div,
        "signal": "，".join(parts) if parts else "数据不足",
    }


def cci_conclusion(
    result: dict[str, Any] | None,
    *,
    percentile_window: int = 60,
) -> dict[str, Any]:
    rows = _rows(result)
    latest = _latest(result)
    cci = _num(latest.get("cci"))
    candidates = [
        scan_threshold_events(rows, "cci", 100.0, "进入强势区(上穿100)", "自强势区回落(下穿100)"),
        scan_threshold_events(rows, "cci", -100.0, "自弱势区回升(上穿-100)", "进入弱势区(下穿-100)"),
    ]
    events = [e for e in candidates if e]
    event = max(events, key=lambda e: e["date"]) if events else None
    zone = (
        "强势区" if cci is not None and cci > 100
        else "弱势区" if cci is not None and cci < -100
        else "常态区"
    )
    pct = percentile_of(_series(result, "cci"), cci, percentile_window)
    parts = [f"CCI={_r(cci)}（{zone}）" if cci is not None else "数据不足"]
    if event:
        parts.append(f"{event['date']} {event['signal']}，已持续 {event['days']} 日")
    if pct is not None:
        parts.append(f"近 {percentile_window} 日分位 {pct * 100:.0f}%")
    return {
        "cci": _r(cci), "zone": zone, "event": event,
        "percentile_60": pct,
        "signal": "，".join(parts),
    }


# --------------------------- 波动类 ---------------------------


def boll_conclusion(
    result: dict[str, Any] | None,
    *,
    bandwidth_window: int = 60,
    short_window: int = 5,
    long_window: int = 20,
) -> dict[str, Any]:
    rows = _rows(result)
    latest = _latest(result)
    pb = _num(latest.get("pb"))
    bw = _num(latest.get("bandwidth"))
    candidates = [
        scan_threshold_events(rows, "pb", line, label_up, label_down)
        for line, label_up, label_down in (
            (1.0, "突破上轨", "自上轨回落"),
            (0.5, "上穿中轨0.5", "下穿中轨0.5"),
            (0.0, "自下轨回升", "跌破下轨"),
        )
    ]
    events = [e for e in candidates if e]
    event = max(events, key=lambda e: e["date"]) if events else None
    bw_series = [v for v in _series(result, "bandwidth") if v is not None]
    short_avg = sum(bw_series[-short_window:]) / len(bw_series[-short_window:]) if bw_series else None
    long_avg = sum(bw_series[-long_window:]) / len(bw_series[-long_window:]) if bw_series else None
    trend = "数据不足"
    if short_avg is not None and long_avg is not None:
        if long_avg == 0:
            trend = "走平"
        elif short_avg / long_avg > 1.1:
            trend = "扩张"
        elif short_avg / long_avg < 0.9:
            trend = "收窄"
        else:
            trend = "走平"
    pct = percentile_of(bw_series, bw, bandwidth_window)
    parts = []
    if event:
        parts.append(f"{event['signal']}，已 {event['days']} 日")
    parts.append(f"带宽{'收窄' if trend == '收窄' else trend}")
    if pct is not None:
        parts.append(f"处近 {bandwidth_window} 日 {pct * 100:.0f}% 分位")
    if trend == "收窄" and pct is not None and pct < 0.3:
        parts.append("（squeeze 变盘前兆）")
    return {
        "pb": _r(pb), "bandwidth": _r(bw),
        "pb_cross": event,
        "bandwidth_percentile_60": pct,
        "bandwidth_trend": trend,
        "signal": "；".join(parts) if parts else "数据不足",
    }


def natr_conclusion(
    result: dict[str, Any] | None,
    *,
    percentile_window: int = 60,
    long_percentile_window: int = 120,
    short_window: int = 5,
    long_window: int = 20,
) -> dict[str, Any]:
    latest = _latest(result)
    natr = _num(latest.get("natr"))
    series = [v for v in _series(result, "natr") if v is not None]
    pct60 = percentile_of(series, natr, percentile_window)
    pct120 = percentile_of(series, natr, long_percentile_window)
    short_avg = sum(series[-short_window:]) / len(series[-short_window:]) if series else None
    long_avg = sum(series[-long_window:]) / len(series[-long_window:]) if series else None
    ratio = _r(short_avg / long_avg) if short_avg is not None and long_avg and long_avg > 0 else None
    trend = "数据不足"
    if ratio is not None:
        trend = "放大" if ratio > 1.1 else "收敛" if ratio < 0.9 else "平稳"
    parts = [f"NATR={_r(natr)}" if natr is not None else "数据不足"]
    if pct120 is not None:
        parts.append(f"处近 {long_percentile_window} 日 {pct120 * 100:.0f}% 分位")
    parts.append(f"波动{trend}")
    return {
        "natr": _r(natr),
        "percentile_60": pct60,
        "percentile_120": pct120,
        "trend": trend,
        "ratio_5_20": ratio,
        "signal": "，".join(parts),
    }


# --------------------------- 量能类 ---------------------------


def adl_conclusion(
    result: dict[str, Any] | None,
    *,
    div_window: int = 20,
    percentile_window: int = 60,
    slope_window: int = 20,
) -> dict[str, Any]:
    rows = _rows(result)
    latest = _latest(result)
    adl = _num(latest.get("adl"))
    adl_series = _series(result, "adl")
    close_series = _series(result, "close")
    trend = slope_of(adl_series, slope_window)
    div = detect_divergence(close_series, adl_series, div_window)
    pct = percentile_of(adl_series, adl, percentile_window)
    parts = [f"ADL={_r(adl)}"] if adl is not None else []
    if trend["direction"] != "数据不足":
        parts.append(f"近 {slope_window} 日{trend['direction']}")
    if div["type"] != "none":
        parts.append(f"近 {div['window']} 日价量{div['type']}")
    if pct is not None:
        parts.append(f"处近 {percentile_window} 日 {pct * 100:.0f}% 分位")
    return {
        "adl": _r(adl),
        "trend": trend,
        "divergence": div,
        "percentile_60": pct,
        "signal": "，".join(parts) if parts else "数据不足",
    }


def cmf_conclusion(
    result: dict[str, Any] | None,
    *,
    window: int = 20,
) -> dict[str, Any]:
    rows = _rows(result)
    latest = _latest(result)
    cmf = _num(latest.get("cmf"))
    zero = scan_threshold_events(rows, "cmf", 0.0, "上穿0轴(资金转流入)", "下穿0轴(资金转流出)")
    series = [v for v in _series(result, "cmf") if v is not None]
    closes = [v for v in _series(result, "close") if v is not None]
    mean_20 = sum(series[-window:]) / len(series[-window:]) if series else None
    price_match = "数据不足"
    if len(closes) >= window + 1 and series:
        price_chg = closes[-1] - closes[-min(len(closes), window + 1)]
        cmf_now = series[-1]
        if price_chg > 0 and cmf_now > 0:
            price_match = "量价配合(价涨资金流入)"
        elif price_chg > 0 and cmf_now < 0:
            price_match = "量价背离(价涨资金流出)"
        elif price_chg < 0 and cmf_now < 0:
            price_match = "量价配合(价跌资金流出)"
        else:
            price_match = "价跌资金流入(底背离倾向)"
    parts = []
    if cmf is not None:
        parts.append(f"CMF={_r(cmf)}")
    if zero:
        parts.append(f"{zero['date']} {zero['signal']}，已 {zero['days']} 日")
    if mean_20 is not None:
        parts.append(f"近 {window} 日均值 {_r(mean_20)}")
    parts.append(price_match)
    return {
        "cmf": _r(cmf),
        "zero_cross": zero,
        "mean_20": _r(mean_20),
        "price_match": price_match,
        "signal": "，".join(parts) if parts else "数据不足",
    }


# --------------------------- 对比类 ---------------------------


def index_compare_conclusion(
    compare_result: dict[str, Any] | None,
    *,
    windows: Sequence[int] = (3, 5, 10, 20, 60),
    index: str = "000300",
    index_name: str = "",
) -> dict[str, Any]:
    """超额收益 = Σ(个股日涨跌幅 − 指数日涨跌幅) × 100（百分点）。"""
    rows = []
    if isinstance(compare_result, dict):
        rows = list((compare_result.get("daily") or {}).get("close") or [])
    edge: dict[str, float | None] = {}
    for n in windows:
        difs = [_num(r.get("dif")) for r in rows[-n:] if _num(r.get("dif")) is not None]
        edge[str(n)] = round(sum(difs) * 100, DIGITS) if difs else None
    valid = [(int(k), v) for k, v in edge.items() if v is not None]
    wins = [f"{k} 日" for k, v in valid if v > 0]
    losses = [f"{k} 日" for k, v in valid if v < 0]
    parts = []
    if wins:
        parts.append(f"近 {'/'.join(wins)}跑赢 {index_name or index}")
    if losses:
        parts.append(f"近 {'/'.join(losses)}跑输 {index_name or index}")
    return {
        "index": index,
        "index_name": index_name,
        "edge": edge,
        "signal": "，".join(parts) if parts else "对比数据不足",
    }


__all__ = [
    "scan_threshold_events", "percentile_of", "slope_of", "detect_divergence",
    "ma_conclusion", "price_position_conclusion", "volume_conclusion",
    "macd_conclusion", "adx_conclusion", "sar_conclusion",
    "kdj_conclusion", "rsi_conclusion", "cci_conclusion",
    "boll_conclusion", "natr_conclusion",
    "adl_conclusion", "cmf_conclusion", "index_compare_conclusion",
]
