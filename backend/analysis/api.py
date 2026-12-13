"""形态筛选 HTTP 路由。"""

from __future__ import annotations

from fastapi import APIRouter, Query

from analysis.macd.config import (
    ALLOWED_ADJUSTS as MACD_ALLOWED_ADJUSTS,
    ALLOWED_BANDS as MACD_ALLOWED_BANDS,
    ALLOWED_CROSS_TYPES as MACD_ALLOWED_CROSS_TYPES,
    ALLOWED_FACTORS as MACD_ALLOWED_FACTORS,
    ALLOWED_INDEXES as MACD_ALLOWED_INDEXES,
    DEFAULT_ADJUST as MACD_ADJUST,
    DEFAULT_BAND as MACD_BAND,
    DEFAULT_CROSS_TYPE as MACD_CROSS_TYPE,
    DEFAULT_FACTOR as MACD_FACTOR,
    DEFAULT_FAST as MACD_FAST,
    DEFAULT_INDEX as MACD_INDEX,
    DEFAULT_LOOKBACK_DAYS as MACD_LOOKBACK_DAYS,
    DEFAULT_NEAR_RATIO as MACD_NEAR_RATIO,
    DEFAULT_SIGNAL as MACD_SIGNAL,
    DEFAULT_SLOW as MACD_SLOW,
    DEFAULT_W_DIV as MACD_W_DIV,
    DEFAULT_W_PRIOR as MACD_W_PRIOR,
    DEFAULT_WORKERS as MACD_WORKERS,
    MAX_RANGE_DAYS as MACD_MAX_RANGE_DAYS,
    MAX_WORKERS as MACD_MAX_WORKERS,
    MIN_WORKERS as MACD_MIN_WORKERS,
)
from analysis.macd.range_service import range_service as macd_range_service
from analysis.macd.service import service as macd_service
from analysis.ratio.config import (
    ALLOWED_ADJUSTS as RATIO_ALLOWED_ADJUSTS,
    DEFAULT_ADJUST as RATIO_ADJUST,
    DEFAULT_WINDOW as RATIO_WINDOW,
    DEFAULT_WORKERS as RATIO_WORKERS,
    DEFAULT_Z_THRESHOLD as RATIO_Z_THRESHOLD,
    MAX_RANGE_DAYS as RATIO_MAX_RANGE_DAYS,
    MAX_WORKERS as RATIO_MAX_WORKERS,
    MIN_WORKERS as RATIO_MIN_WORKERS,
)
from analysis.ratio.service import service as ratio_service
from analysis.lowest.config import (
    ALLOWED_ADJUSTS as LOWEST_ALLOWED_ADJUSTS,
    ALLOWED_SIDES as LOWEST_ALLOWED_SIDES,
    DEFAULT_ADJUST as LOWEST_ADJUST,
    DEFAULT_GATE_SERIES as LOWEST_GATE_SERIES,
    DEFAULT_LAYERS as LOWEST_LAYERS,
    DEFAULT_LOOKBACK_BARS as LOWEST_LOOKBACK_BARS,
    DEFAULT_MIN_PRIOR_SESSIONS as LOWEST_MIN_PRIOR_SESSIONS,
    DEFAULT_SERIES as LOWEST_SERIES,
    DEFAULT_SIDE as LOWEST_SIDE,
    DEFAULT_SMOOTH as LOWEST_SMOOTH,
    DEFAULT_THRESHOLD as LOWEST_THRESHOLD,
    DEFAULT_USE_GATE as LOWEST_USE_GATE,
    DEFAULT_WORKERS as LOWEST_WORKERS,
    MAX_PRIOR_SESSIONS as LOWEST_MAX_PRIOR_SESSIONS,
    MAX_RANGE_DAYS as LOWEST_MAX_RANGE_DAYS,
    MAX_THRESHOLD as LOWEST_MAX_THRESHOLD,
    MAX_WORKERS as LOWEST_MAX_WORKERS,
    MIN_PRIOR_SESSIONS as LOWEST_MIN_PRIOR_SESSIONS_BOUND,
    MIN_THRESHOLD as LOWEST_MIN_THRESHOLD,
    MIN_WORKERS as LOWEST_MIN_WORKERS,
)
from analysis.lowest.service import service as lowest_service
from analysis.rotation.config import DEFAULT_LOOKBACK_DAYS as ROTATION_LOOKBACK_DAYS
from analysis.rotation.config import MAX_LOOKBACK_DAYS, MIN_LOOKBACK_DAYS
from analysis.rotation.service import service as rotation_service
from analysis.adx.config import (
    ALLOWED_ADJUSTS as ADX_ALLOWED_ADJUSTS,
    ALLOWED_BANDS as ADX_ALLOWED_BANDS,
    ALLOWED_FACTORS as ADX_ALLOWED_FACTORS,
    ALLOWED_INDEXES as ADX_ALLOWED_INDEXES,
    ALLOWED_SIGNAL_TYPES as ADX_ALLOWED_SIGNAL_TYPES,
    DEFAULT_ADJUST as ADX_ADJUST,
    DEFAULT_ADX_THRESHOLD as ADX_THRESHOLD,
    DEFAULT_BAND as ADX_BAND,
    DEFAULT_FACTOR as ADX_FACTOR,
    DEFAULT_INDEX as ADX_INDEX,
    DEFAULT_LOOKBACK_DAYS as ADX_LOOKBACK_DAYS,
    DEFAULT_NEAR_RATIO as ADX_NEAR_RATIO,
    DEFAULT_PERIOD as ADX_PERIOD,
    DEFAULT_REQUIRE_CONFIRM as ADX_REQUIRE_CONFIRM,
    DEFAULT_SIGNAL_TYPE as ADX_SIGNAL_TYPE,
    DEFAULT_W_DIV as ADX_W_DIV,
    DEFAULT_W_PRIOR as ADX_W_PRIOR,
    DEFAULT_WORKERS as ADX_WORKERS,
    MAX_RANGE_DAYS as ADX_MAX_RANGE_DAYS,
    MAX_WORKERS as ADX_MAX_WORKERS,
    MIN_WORKERS as ADX_MIN_WORKERS,
)
from analysis.adx.range_service import range_service as adx_range_service
from analysis.adx.service import service as adx_service
from analysis.average_line.config import (
    ALLOWED_ADJUSTS as MA_ALLOWED_ADJUSTS,
    ALLOWED_BANDS as MA_ALLOWED_BANDS,
    ALLOWED_FACTORS as MA_ALLOWED_FACTORS,
    ALLOWED_INDEXES as MA_ALLOWED_INDEXES,
    ALLOWED_SIGNAL_TYPES as MA_ALLOWED_SIGNAL_TYPES,
    ALLOWED_SLOPE_PERIODS as MA_ALLOWED_SLOPE_PERIODS,
    DEFAULT_ACCEL_EPS as MA_ACCEL_EPS,
    DEFAULT_ADJUST as MA_ADJUST,
    DEFAULT_BAND as MA_BAND,
    DEFAULT_FACTOR as MA_FACTOR,
    DEFAULT_INDEX as MA_INDEX,
    DEFAULT_LOOKBACK_DAYS as MA_LOOKBACK_DAYS,
    DEFAULT_NEAR_RATIO as MA_NEAR_RATIO,
    DEFAULT_REQUIRE_ACCEL_RISING as MA_REQUIRE_ACCEL_RISING,
    DEFAULT_SIGNAL_TYPE as MA_SIGNAL_TYPE,
    DEFAULT_SLOPE_PERIOD as MA_SLOPE_PERIOD,
    DEFAULT_W_DIV as MA_W_DIV,
    DEFAULT_W_PRIOR as MA_W_PRIOR,
    DEFAULT_WORKERS as MA_WORKERS,
    MAX_RANGE_DAYS as MA_MAX_RANGE_DAYS,
    MAX_WORKERS as MA_MAX_WORKERS,
    MIN_WORKERS as MA_MIN_WORKERS,
)
from analysis.average_line.range_service import range_service as ma_range_service
from analysis.average_line.service import service as ma_service
from analysis.sar.config import (
    ALLOWED_ADJUSTS as SAR_ALLOWED_ADJUSTS,
    ALLOWED_BANDS as SAR_ALLOWED_BANDS,
    ALLOWED_FACTORS as SAR_ALLOWED_FACTORS,
    ALLOWED_INDEXES as SAR_ALLOWED_INDEXES,
    ALLOWED_SIGNAL_TYPES as SAR_ALLOWED_SIGNAL_TYPES,
    DEFAULT_ACCELERATION as SAR_ACCELERATION,
    DEFAULT_ADJUST as SAR_ADJUST,
    DEFAULT_BAND as SAR_BAND,
    DEFAULT_FACTOR as SAR_FACTOR,
    DEFAULT_INDEX as SAR_INDEX,
    DEFAULT_LOOKBACK_DAYS as SAR_LOOKBACK_DAYS,
    DEFAULT_MAXIMUM as SAR_MAXIMUM,
    DEFAULT_NEAR_RATIO as SAR_NEAR_RATIO,
    DEFAULT_SIGNAL_TYPE as SAR_SIGNAL_TYPE,
    DEFAULT_W_DIV as SAR_W_DIV,
    DEFAULT_W_PRIOR as SAR_W_PRIOR,
    DEFAULT_WORKERS as SAR_WORKERS,
    MAX_RANGE_DAYS as SAR_MAX_RANGE_DAYS,
    MAX_WORKERS as SAR_MAX_WORKERS,
    MIN_WORKERS as SAR_MIN_WORKERS,
)
from analysis.sar.range_service import range_service as sar_range_service
from analysis.sar.service import service as sar_service
from analysis.speculation.service import (
    DEFAULT_SPEC_DAYS,
    MAX_SPEC_DAYS,
    service as speculation_service,
)
from company.analysis.line.evaluate.service import MAX_LOOKBACK_DAYS as EVALUATE_MAX_LOOKBACK
from company.analysis.line.indicator.volatility.undulate.service import _iso
from core.api import err, ok

router = APIRouter()


@router.get("/api/screen/speculation")
def get_speculation_screen(
    days: int = Query(
        DEFAULT_SPEC_DAYS,
        description=f"最近几个交易日，默认 {DEFAULT_SPEC_DAYS}，最大 {MAX_SPEC_DAYS}",
    ),
    refresh: str = Query("0", description="1=强制重拉涨跌停池"),
):
    """涨跌停按申万一/二/三级聚合：炒作（涨停侧）/ 退潮（跌停侧）+ 强势连板。"""
    try:
        data = speculation_service.recent(days=days, force=refresh == "1")
        return ok(data)
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/api/screen/speculation/day")
def get_speculation_day(
    date: str = Query(..., description="交易日 YYYYMMDD 或 YYYY-MM-DD"),
    refresh: str = Query("0", description="1=强制重拉涨跌停池"),
):
    """单日涨跌停行业炒作 / 退潮。"""
    try:
        data = speculation_service.day(date, force=refresh == "1")
        return ok(data)
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/api/screen/rotation")
def get_rotation_screen(
    days: int = Query(
        ROTATION_LOOKBACK_DAYS,
        description="回看窗口（交易日，20=近一个月 / 60=近三个月 / 120=近半年 / 245=一年 / 490=两年）",
    ),
    refresh: str = Query("0", description="1=强制重算"),
):
    """申万三级：按日上榜，分为首次/上涨；待涨按距上次上榜最久排序。"""
    if days < MIN_LOOKBACK_DAYS or days > MAX_LOOKBACK_DAYS:
        return err(f"days 须在 {MIN_LOOKBACK_DAYS}–{MAX_LOOKBACK_DAYS} 之间", 400)
    try:
        payload = rotation_service.run_or_poll(days=days, top=0, force=refresh == "1")
        return ok(payload)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/api/screen/macd")
def get_macd_screen(
    band: float = Query(MACD_BAND, description="波动带（小数，0.09=±9%）"),
    index: str = Query(MACD_INDEX, description="对比指数公开码"),
    factor: str = Query(MACD_FACTOR, description="波动口径：open/high/low/close/all"),
    lookback: int = Query(MACD_LOOKBACK_DAYS, description="回溯自然日"),
    end: str = Query("", description="截止交易日 YYYY-MM-DD；空=最新交易日"),
    adjust: str = Query(MACD_ADJUST, description="复权方式：qfq / hfq / none"),
    near_ratio: float = Query(
        MACD_NEAR_RATIO,
        description="相对缺口阈值；与速度外推任一命中即可",
    ),
    fast: int = Query(MACD_FAST, ge=1, le=200, description="MACD 快线"),
    slow: int = Query(MACD_SLOW, ge=2, le=200, description="MACD 慢线"),
    signal: int = Query(MACD_SIGNAL, ge=1, le=200, description="DEA 信号线"),
    w_prior: float = Query(MACD_W_PRIOR, description="前低分权重"),
    w_div: float = Query(MACD_W_DIV, description="股指反向日占比分权重"),
    cross_type: str = Query(
        MACD_CROSS_TYPE,
        description="信号类别：all=全部 / under=水下类 / over=水上类",
    ),
    refresh: str = Query("0", description="1=强制重算"),
    workers: int = Query(
        MACD_WORKERS,
        ge=MACD_MIN_WORKERS,
        le=MACD_MAX_WORKERS,
        description="并发线程数",
    ),
):
    """MACD 水下/水上金叉或即将金叉 + 最大稳定区间综合分。排除创业板、科创板、ST、退市。"""
    band_abs = abs(float(band))
    if band_abs not in MACD_ALLOWED_BANDS:
        return err(f"band 须为 {MACD_ALLOWED_BANDS} 之一", 400)
    factor_key = str(factor or "").strip().lower()
    if factor_key not in MACD_ALLOWED_FACTORS:
        return err(f"factor 须为 {MACD_ALLOWED_FACTORS} 之一", 400)
    index_code = str(index or "").strip() or MACD_INDEX
    if index_code not in MACD_ALLOWED_INDEXES:
        return err(f"index 须为 {MACD_ALLOWED_INDEXES} 之一", 400)
    adjust_key = str(adjust or "").strip().lower() or MACD_ADJUST
    if adjust_key not in MACD_ALLOWED_ADJUSTS:
        return err(f"adjust 须为 {MACD_ALLOWED_ADJUSTS} 之一", 400)
    end_key = str(end or "").strip()
    if end_key:
        try:
            end_key = _iso(end_key)
        except ValueError as exc:
            return err(f"end 格式错误：{exc}", 400)
    if lookback < 60 or lookback > EVALUATE_MAX_LOOKBACK:
        return err(f"lookback 须在 60–{EVALUATE_MAX_LOOKBACK} 之间", 400)
    if fast >= slow:
        return err("fast 须小于 slow", 400)
    if near_ratio <= 0 or near_ratio > 1:
        return err("near_ratio 须在 (0, 1] 之间", 400)
    if w_prior < 0 or w_div < 0 or (w_prior + w_div) <= 0:
        return err("w_prior / w_div 须非负且之和 > 0", 400)
    cross_type_key = str(cross_type or "").strip().lower()
    if cross_type_key not in MACD_ALLOWED_CROSS_TYPES:
        return err(f"cross_type 须为 {MACD_ALLOWED_CROSS_TYPES} 之一", 400)

    try:
        payload = macd_service.run_or_poll(
            band=band_abs,
            index=index_code,
            factor=factor_key,
            lookback=lookback,
            end=end_key,
            adjust=adjust_key,
            near_ratio=float(near_ratio),
            fast=fast,
            slow=slow,
            signal=signal,
            w_prior=float(w_prior),
            w_div=float(w_div),
            cross_type=cross_type_key,
            force=refresh == "1",
            workers=workers,
        )
        return ok(payload)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/api/screen/macd/range")
def get_macd_range_screen(
    start: str = Query(
        ...,
        description=f"区间起始交易日 YYYY-MM-DD（最多 {MACD_MAX_RANGE_DAYS} 个交易日）",
    ),
    end: str = Query("", description="区间结束交易日；空=最新交易日"),
    band: float = Query(MACD_BAND, description="波动带（小数，0.09=±9%）"),
    index: str = Query(MACD_INDEX, description="对比指数公开码"),
    factor: str = Query(MACD_FACTOR, description="波动口径：open/high/low/close/all"),
    lookback: int = Query(MACD_LOOKBACK_DAYS, description="回溯自然日"),
    adjust: str = Query(MACD_ADJUST, description="复权方式：qfq / hfq / none"),
    near_ratio: float = Query(
        MACD_NEAR_RATIO,
        description="相对缺口阈值；与速度外推任一命中即可",
    ),
    fast: int = Query(MACD_FAST, ge=1, le=200, description="MACD 快线"),
    slow: int = Query(MACD_SLOW, ge=2, le=200, description="MACD 慢线"),
    signal: int = Query(MACD_SIGNAL, ge=1, le=200, description="DEA 信号线"),
    w_prior: float = Query(MACD_W_PRIOR, description="前低分权重"),
    w_div: float = Query(MACD_W_DIV, description="股指反向日占比分权重"),
    cross_type: str = Query(
        MACD_CROSS_TYPE,
        description="信号类别：all=全部 / under=水下类 / over=水上类",
    ),
    refresh: str = Query(
        "0",
        description="0=开始分析（参数未变且有新鲜缓存则直接返回）；1=重新分析（清缓存强制重跑）",
    ),
    workers: int = Query(
        MACD_WORKERS,
        ge=MACD_MIN_WORKERS,
        le=MACD_MAX_WORKERS,
        description="并发线程数",
    ),
):
    """区间内逐日 MACD 金叉筛选。

    命中后对前序窗[DIF<DEA 核段前一日, 信号日]做 prior_below 腿涨跌幅
    与加速度；上涨腿另算相对指数 up_edge=Σdif、up_mean_abs_dif=
    mean(|dif|)。各金叉日取往前 240 交易日算三级交替峰谷，再取
    date<信号日 的最近峰与 date<峰日 的最近谷（extrema_closer / gap / span）。
    峰谷齐备后，在 [谷日, 峰日] 用前复权日线统计涨停/炸板次数；
    并给出金叉日收盘在截至当日最近 480 个交易日收盘中从高到低的名次。
    排序分 rank_score=旧 prior 两因子 30% + 结构四因子 70%
    （峰谷距紧凑 / 少炒作 / 收盘偏后 / 近谷优先；近峰需紧凑且少炒作）。
    并统计 DIF≥DEA 段事后最大收盘涨/跌幅。涨跌基准为信号日收盘；截止日
    为金叉后首次 DIF<DEA（无则最新日）。即将金叉若后续未真正金叉则标无效。
    ``refresh=0`` 复用同参数新鲜结果；``refresh=1`` 清缓存重跑。
    """
    band_abs = abs(float(band))
    if band_abs not in MACD_ALLOWED_BANDS:
        return err(f"band 须为 {MACD_ALLOWED_BANDS} 之一", 400)
    factor_key = str(factor or "").strip().lower()
    if factor_key not in MACD_ALLOWED_FACTORS:
        return err(f"factor 须为 {MACD_ALLOWED_FACTORS} 之一", 400)
    index_code = str(index or "").strip() or MACD_INDEX
    if index_code not in MACD_ALLOWED_INDEXES:
        return err(f"index 须为 {MACD_ALLOWED_INDEXES} 之一", 400)
    adjust_key = str(adjust or "").strip().lower() or MACD_ADJUST
    if adjust_key not in MACD_ALLOWED_ADJUSTS:
        return err(f"adjust 须为 {MACD_ALLOWED_ADJUSTS} 之一", 400)
    try:
        start_key = _iso(str(start or "").strip())
    except ValueError as exc:
        return err(f"start 格式错误：{exc}", 400)
    end_key = str(end or "").strip()
    if end_key:
        try:
            end_key = _iso(end_key)
        except ValueError as exc:
            return err(f"end 格式错误：{exc}", 400)
    if end_key and start_key > end_key:
        return err("start 不能晚于 end", 400)
    if lookback < 60 or lookback > EVALUATE_MAX_LOOKBACK:
        return err(f"lookback 须在 60–{EVALUATE_MAX_LOOKBACK} 之间", 400)
    if fast >= slow:
        return err("fast 须小于 slow", 400)
    if near_ratio <= 0 or near_ratio > 1:
        return err("near_ratio 须在 (0, 1] 之间", 400)
    if w_prior < 0 or w_div < 0 or (w_prior + w_div) <= 0:
        return err("w_prior / w_div 须非负且之和 > 0", 400)
    cross_type_key = str(cross_type or "").strip().lower()
    if cross_type_key not in MACD_ALLOWED_CROSS_TYPES:
        return err(f"cross_type 须为 {MACD_ALLOWED_CROSS_TYPES} 之一", 400)

    try:
        payload = macd_range_service.run_or_poll(
            start=start_key,
            end=end_key,
            band=band_abs,
            index=index_code,
            factor=factor_key,
            lookback=lookback,
            adjust=adjust_key,
            near_ratio=float(near_ratio),
            fast=fast,
            slow=slow,
            signal=signal,
            w_prior=float(w_prior),
            w_div=float(w_div),
            cross_type=cross_type_key,
            force=refresh == "1",
            workers=workers,
        )
        return ok(payload)
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/api/screen/ratio")
def get_ratio_screen(
    beg: str = Query(
        ...,
        description=f"区间起始日 YYYY-MM-DD（跨度约不超过 {RATIO_MAX_RANGE_DAYS} 个交易日）",
    ),
    end: str = Query("", description="区间结束日；空=最新交易日"),
    window: int = Query(RATIO_WINDOW, description="回看交易日（不含当日），默认 60"),
    threshold: float = Query(RATIO_Z_THRESHOLD, description="|z| 阈值，默认 3"),
    adjust: str = Query(RATIO_ADJUST, description="复权方式：qfq / hfq / none"),
    refresh: str = Query("0", description="1=强制重算"),
    workers: int = Query(
        RATIO_WORKERS,
        ge=RATIO_MIN_WORKERS,
        le=RATIO_MAX_WORKERS,
        description="并发线程数",
    ),
):
    """主板等（排除创业板/科创板/ST/退市）区间内逐日成交量 z。

    对每只股票每个交易日用近 ``window`` 日成交量均值、标准差算 z；
    按日分开列出 z>阈值 与 z<-阈值 的股票。命中日附带当日涨跌幅、
    往前峰谷贴近度、收盘价格排名、后期涨跌（默认到最新交易日）。
    ``refresh=0`` 复用新鲜缓存。
    """
    try:
        beg_key = _iso(str(beg or "").strip())
    except ValueError as exc:
        return err(f"beg 格式错误：{exc}", 400)
    end_key = str(end or "").strip()
    if end_key:
        try:
            end_key = _iso(end_key)
        except ValueError as exc:
            return err(f"end 格式错误：{exc}", 400)
    if end_key and beg_key > end_key:
        return err("beg 不能晚于 end", 400)
    if window < 2:
        return err("window 须 ≥ 2", 400)
    adjust_key = str(adjust or "").strip().lower() or RATIO_ADJUST
    if adjust_key not in RATIO_ALLOWED_ADJUSTS:
        return err(f"adjust 须为 {RATIO_ALLOWED_ADJUSTS} 之一", 400)
    thr = abs(float(threshold))
    if thr <= 0:
        return err("threshold 须 > 0", 400)

    try:
        payload = ratio_service.run_or_poll(
            beg=beg_key,
            end=end_key,
            window=int(window),
            z_threshold=thr,
            adjust=adjust_key,
            force=refresh == "1",
            workers=workers,
        )
        return ok(payload)
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/api/screen/lowest")
def get_lowest_screen(
    start: str = Query(
        ...,
        description=f"区间起始日 YYYY-MM-DD（跨度约不超过 {LOWEST_MAX_RANGE_DAYS} 个交易日）",
    ),
    end: str = Query("", description="区间结束日；空=最新交易日"),
    threshold: float = Query(
        LOWEST_THRESHOLD,
        description=f"相对价距阈值（默认 {LOWEST_THRESHOLD}，建议 3%）",
    ),
    layers: int = Query(LOWEST_LAYERS, ge=1, le=20, description="local_extrema 层级数"),
    smooth: int = Query(LOWEST_SMOOTH, ge=1, le=15, description="平滑窗口"),
    lookback: int = Query(
        LOWEST_LOOKBACK_BARS,
        ge=60,
        le=2000,
        description=f"回看交易日（默认 {LOWEST_LOOKBACK_BARS} ≈ 三年）",
    ),
    side: str = Query(
        LOWEST_SIDE,
        description="all=贴谷或贴峰 / trough=仅贴谷 / peak=仅贴峰",
    ),
    series: str = Query(LOWEST_SERIES, description="峰谷检测序列，默认 close"),
    adjust: str = Query(LOWEST_ADJUST, description="复权方式：qfq / hfq / none"),
    gate: str = Query(
        "1" if LOWEST_USE_GATE else "0",
        description="1=启用门控（前低/前高真实间隔）后才算三级峰谷",
    ),
    min_prior_sessions: int = Query(
        LOWEST_MIN_PRIOR_SESSIONS,
        ge=LOWEST_MIN_PRIOR_SESSIONS_BOUND,
        le=LOWEST_MAX_PRIOR_SESSIONS,
        description=f"门控：真实前低/前高 sessions ≥ 该值（默认 {LOWEST_MIN_PRIOR_SESSIONS}）",
    ),
    gate_series: str = Query(
        LOWEST_GATE_SERIES,
        description="门控用价格序列，默认 close",
    ),
    refresh: str = Query("0", description="1=强制重算"),
    workers: int = Query(
        LOWEST_WORKERS,
        ge=LOWEST_MIN_WORKERS,
        le=LOWEST_MAX_WORKERS,
        description="并发线程数",
    ),
):
    """主板等：区间内逐日门控 → 三年窗三级峰谷 → 相对价距硬阈值贴近入选。

    门控（默认开）：贴谷须前低真实间隔 ≥ min_prior_sessions；贴峰对称（前高间隔）。
    过门后才算峰谷。贴谷参照 close/low，贴峰参照 close/high。极值日可等于判定日。
    按日聚合 ``days[]``。``refresh=0`` 复用新鲜缓存。
    """
    try:
        start_key = _iso(str(start or "").strip())
    except ValueError as exc:
        return err(f"start 格式错误：{exc}", 400)
    end_key = str(end or "").strip()
    if end_key:
        try:
            end_key = _iso(end_key)
        except ValueError as exc:
            return err(f"end 格式错误：{exc}", 400)
    if end_key and start_key > end_key:
        return err("start 不能晚于 end", 400)

    thr = abs(float(threshold))
    if thr < LOWEST_MIN_THRESHOLD or thr > LOWEST_MAX_THRESHOLD:
        return err(
            f"threshold 须在 [{LOWEST_MIN_THRESHOLD}, {LOWEST_MAX_THRESHOLD}]",
            400,
        )
    side_key = str(side or "").strip().lower() or LOWEST_SIDE
    if side_key not in LOWEST_ALLOWED_SIDES:
        return err(f"side 须为 {LOWEST_ALLOWED_SIDES} 之一", 400)
    adjust_key = str(adjust or "").strip().lower() or LOWEST_ADJUST
    if adjust_key not in LOWEST_ALLOWED_ADJUSTS:
        return err(f"adjust 须为 {LOWEST_ALLOWED_ADJUSTS} 之一", 400)
    series_key = str(series or "").strip().lower() or LOWEST_SERIES
    gate_ser = str(gate_series or "").strip().lower() or LOWEST_GATE_SERIES
    use_gate = str(gate or "").strip() != "0"

    try:
        payload = lowest_service.run_or_poll(
            start=start_key,
            end=end_key,
            threshold=thr,
            layers=int(layers),
            smooth=int(smooth),
            series=series_key,
            lookback_bars=int(lookback),
            side=side_key,
            adjust=adjust_key,
            force=refresh == "1",
            workers=workers,
            use_gate=use_gate,
            min_prior_sessions=int(min_prior_sessions),
            gate_series=gate_ser,
        )
        return ok(payload)
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/api/screen/sar")
def get_sar_screen(
    band: float = Query(SAR_BAND, description="波动带（小数，0.09=±9%）"),
    index: str = Query(SAR_INDEX, description="对比指数公开码"),
    factor: str = Query(SAR_FACTOR, description="波动口径：open/high/low/close/all"),
    lookback: int = Query(SAR_LOOKBACK_DAYS, description="回溯自然日"),
    end: str = Query("", description="截止交易日 YYYY-MM-DD；空=最新交易日"),
    adjust: str = Query(SAR_ADJUST, description="复权方式：qfq / hfq / none"),
    near_ratio: float = Query(
        SAR_NEAR_RATIO,
        description="相对缺口阈值；与速度外推任一命中即可",
    ),
    acceleration: float = Query(
        SAR_ACCELERATION,
        gt=0,
        description="SAR 加速因子",
    ),
    maximum: float = Query(
        SAR_MAXIMUM,
        gt=0,
        description="SAR 加速因子上限",
    ),
    w_prior: float = Query(SAR_W_PRIOR, description="前低分权重"),
    w_div: float = Query(SAR_W_DIV, description="股指反向日占比分权重"),
    signal_type: str = Query(
        SAR_SIGNAL_TYPE,
        description="信号类别：all=全部 / long=多头类 / short=空头类",
    ),
    refresh: str = Query("0", description="1=强制重算"),
    workers: int = Query(
        SAR_WORKERS,
        ge=SAR_MIN_WORKERS,
        le=SAR_MAX_WORKERS,
        description="并发线程数",
    ),
):
    """SAR 翻多/即将翻多或翻空/即将翻空 + 最大稳定区间综合分。排除创业板、科创板、ST、退市。"""
    band_abs = abs(float(band))
    if band_abs not in SAR_ALLOWED_BANDS:
        return err(f"band 须为 {SAR_ALLOWED_BANDS} 之一", 400)
    factor_key = str(factor or "").strip().lower()
    if factor_key not in SAR_ALLOWED_FACTORS:
        return err(f"factor 须为 {SAR_ALLOWED_FACTORS} 之一", 400)
    index_code = str(index or "").strip() or SAR_INDEX
    if index_code not in SAR_ALLOWED_INDEXES:
        return err(f"index 须为 {SAR_ALLOWED_INDEXES} 之一", 400)
    adjust_key = str(adjust or "").strip().lower() or SAR_ADJUST
    if adjust_key not in SAR_ALLOWED_ADJUSTS:
        return err(f"adjust 须为 {SAR_ALLOWED_ADJUSTS} 之一", 400)
    end_key = str(end or "").strip()
    if end_key:
        try:
            end_key = _iso(end_key)
        except ValueError as exc:
            return err(f"end 格式错误：{exc}", 400)
    if lookback < 60 or lookback > EVALUATE_MAX_LOOKBACK:
        return err(f"lookback 须在 60–{EVALUATE_MAX_LOOKBACK} 之间", 400)
    if near_ratio <= 0 or near_ratio > 1:
        return err("near_ratio 须在 (0, 1] 之间", 400)
    if float(acceleration) <= 0 or float(maximum) <= 0:
        return err("acceleration / maximum 须为正数", 400)
    if w_prior < 0 or w_div < 0 or (w_prior + w_div) <= 0:
        return err("w_prior / w_div 须非负且之和 > 0", 400)
    signal_type_key = str(signal_type or "").strip().lower()
    if signal_type_key not in SAR_ALLOWED_SIGNAL_TYPES:
        return err(f"signal_type 须为 {SAR_ALLOWED_SIGNAL_TYPES} 之一", 400)

    try:
        payload = sar_service.run_or_poll(
            band=band_abs,
            index=index_code,
            factor=factor_key,
            lookback=lookback,
            end=end_key,
            adjust=adjust_key,
            near_ratio=float(near_ratio),
            acceleration=float(acceleration),
            maximum=float(maximum),
            w_prior=float(w_prior),
            w_div=float(w_div),
            signal_type=signal_type_key,
            force=refresh == "1",
            workers=workers,
        )
        return ok(payload)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/api/screen/sar/range")
def get_sar_range_screen(
    start: str = Query(
        ...,
        description=f"区间起始交易日 YYYY-MM-DD（最多 {SAR_MAX_RANGE_DAYS} 个交易日）",
    ),
    end: str = Query("", description="区间结束交易日；空=最新交易日"),
    band: float = Query(SAR_BAND, description="波动带（小数，0.09=±9%）"),
    index: str = Query(SAR_INDEX, description="对比指数公开码"),
    factor: str = Query(SAR_FACTOR, description="波动口径：open/high/low/close/all"),
    lookback: int = Query(SAR_LOOKBACK_DAYS, description="回溯自然日"),
    adjust: str = Query(SAR_ADJUST, description="复权方式：qfq / hfq / none"),
    near_ratio: float = Query(
        SAR_NEAR_RATIO,
        description="相对缺口阈值；与速度外推任一命中即可",
    ),
    acceleration: float = Query(
        SAR_ACCELERATION,
        gt=0,
        description="SAR 加速因子",
    ),
    maximum: float = Query(
        SAR_MAXIMUM,
        gt=0,
        description="SAR 加速因子上限",
    ),
    w_prior: float = Query(SAR_W_PRIOR, description="前低分权重"),
    w_div: float = Query(SAR_W_DIV, description="股指反向日占比分权重"),
    signal_type: str = Query(
        SAR_SIGNAL_TYPE,
        description="信号类别：all=全部 / long=多头类 / short=空头类",
    ),
    refresh: str = Query(
        "0",
        description="0=开始分析（参数未变且有新鲜缓存则直接返回）；1=重新分析（清缓存强制重跑）",
    ),
    workers: int = Query(
        SAR_WORKERS,
        ge=SAR_MIN_WORKERS,
        le=SAR_MAX_WORKERS,
        description="并发线程数",
    ),
):
    """区间内逐日 SAR 翻多/翻空筛选。

    命中后对翻多前空头段（或翻空前多头段）做 prior 腿涨跌；各信号日取往前
    240 交易日算三级交替峰谷，再取 date<信号日 的最近峰与 date<峰日 的最近谷。
    峰谷齐备后，在 [谷日, 峰日] 用前复权日线统计涨停/炸板；并给出信号日收盘
    在截至当日最近 480 个交易日收盘中从高到低的名次。
    事后涨跌基准为信号日收盘；多头截止于翻多后首个翻空（无则最新日），空头对称。
    即将翻转若后续未真正翻转则标无效。
    ``refresh=0`` 复用同参数新鲜结果；``refresh=1`` 清缓存重跑。
    """
    band_abs = abs(float(band))
    if band_abs not in SAR_ALLOWED_BANDS:
        return err(f"band 须为 {SAR_ALLOWED_BANDS} 之一", 400)
    factor_key = str(factor or "").strip().lower()
    if factor_key not in SAR_ALLOWED_FACTORS:
        return err(f"factor 须为 {SAR_ALLOWED_FACTORS} 之一", 400)
    index_code = str(index or "").strip() or SAR_INDEX
    if index_code not in SAR_ALLOWED_INDEXES:
        return err(f"index 须为 {SAR_ALLOWED_INDEXES} 之一", 400)
    adjust_key = str(adjust or "").strip().lower() or SAR_ADJUST
    if adjust_key not in SAR_ALLOWED_ADJUSTS:
        return err(f"adjust 须为 {SAR_ALLOWED_ADJUSTS} 之一", 400)
    try:
        start_key = _iso(str(start or "").strip())
    except ValueError as exc:
        return err(f"start 格式错误：{exc}", 400)
    end_key = str(end or "").strip()
    if end_key:
        try:
            end_key = _iso(end_key)
        except ValueError as exc:
            return err(f"end 格式错误：{exc}", 400)
    if end_key and start_key > end_key:
        return err("start 不能晚于 end", 400)
    if lookback < 60 or lookback > EVALUATE_MAX_LOOKBACK:
        return err(f"lookback 须在 60–{EVALUATE_MAX_LOOKBACK} 之间", 400)
    if near_ratio <= 0 or near_ratio > 1:
        return err("near_ratio 须在 (0, 1] 之间", 400)
    if float(acceleration) <= 0 or float(maximum) <= 0:
        return err("acceleration / maximum 须为正数", 400)
    if w_prior < 0 or w_div < 0 or (w_prior + w_div) <= 0:
        return err("w_prior / w_div 须非负且之和 > 0", 400)
    signal_type_key = str(signal_type or "").strip().lower()
    if signal_type_key not in SAR_ALLOWED_SIGNAL_TYPES:
        return err(f"signal_type 须为 {SAR_ALLOWED_SIGNAL_TYPES} 之一", 400)

    try:
        payload = sar_range_service.run_or_poll(
            start=start_key,
            end=end_key,
            band=band_abs,
            index=index_code,
            factor=factor_key,
            lookback=lookback,
            adjust=adjust_key,
            near_ratio=float(near_ratio),
            acceleration=float(acceleration),
            maximum=float(maximum),
            w_prior=float(w_prior),
            w_div=float(w_div),
            signal_type=signal_type_key,
            force=refresh == "1",
            workers=workers,
        )
        return ok(payload)
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/api/screen/adx")
def get_adx_screen(
    band: float = Query(ADX_BAND, description="波动带（小数，0.09=±9%）"),
    index: str = Query(ADX_INDEX, description="对比指数公开码"),
    factor: str = Query(ADX_FACTOR, description="波动口径：open/high/low/close/all"),
    lookback: int = Query(ADX_LOOKBACK_DAYS, description="回溯自然日"),
    end: str = Query("", description="截止交易日 YYYY-MM-DD；空=最新交易日"),
    adjust: str = Query(ADX_ADJUST, description="复权方式：qfq / hfq / none"),
    near_ratio: float = Query(
        ADX_NEAR_RATIO,
        description="相对缺口阈值；与速度外推任一命中即可",
    ),
    period: int = Query(ADX_PERIOD, ge=1, le=400, description="ADX / DMI 周期"),
    adx_threshold: float = Query(
        ADX_THRESHOLD,
        gt=0,
        description="ADX 强弱分界（已交叉确认用）",
    ),
    require_confirm: str = Query(
        "1" if ADX_REQUIRE_CONFIRM else "0",
        description="1=已交叉要求 ADX 上行或达阈值；0=关闭",
    ),
    w_prior: float = Query(ADX_W_PRIOR, description="前低分权重"),
    w_div: float = Query(ADX_W_DIV, description="股指反向日占比分权重"),
    signal_type: str = Query(
        ADX_SIGNAL_TYPE,
        description="信号类别：all=全部 / long=多头类 / short=空头类",
    ),
    refresh: str = Query("0", description="1=强制重算"),
    workers: int = Query(
        ADX_WORKERS,
        ge=ADX_MIN_WORKERS,
        le=ADX_MAX_WORKERS,
        description="并发线程数",
    ),
):
    """ADX +DI/−DI 多头/空头交叉或即将交叉 + 最大稳定区间综合分。排除创业板、科创板、ST、退市。"""
    band_abs = abs(float(band))
    if band_abs not in ADX_ALLOWED_BANDS:
        return err(f"band 须为 {ADX_ALLOWED_BANDS} 之一", 400)
    factor_key = str(factor or "").strip().lower()
    if factor_key not in ADX_ALLOWED_FACTORS:
        return err(f"factor 须为 {ADX_ALLOWED_FACTORS} 之一", 400)
    index_code = str(index or "").strip() or ADX_INDEX
    if index_code not in ADX_ALLOWED_INDEXES:
        return err(f"index 须为 {ADX_ALLOWED_INDEXES} 之一", 400)
    adjust_key = str(adjust or "").strip().lower() or ADX_ADJUST
    if adjust_key not in ADX_ALLOWED_ADJUSTS:
        return err(f"adjust 须为 {ADX_ALLOWED_ADJUSTS} 之一", 400)
    end_key = str(end or "").strip()
    if end_key:
        try:
            end_key = _iso(end_key)
        except ValueError as exc:
            return err(f"end 格式错误：{exc}", 400)
    if lookback < 60 or lookback > EVALUATE_MAX_LOOKBACK:
        return err(f"lookback 须在 60–{EVALUATE_MAX_LOOKBACK} 之间", 400)
    if near_ratio <= 0 or near_ratio > 1:
        return err("near_ratio 须在 (0, 1] 之间", 400)
    if float(adx_threshold) <= 0:
        return err("adx_threshold 须为正数", 400)
    if w_prior < 0 or w_div < 0 or (w_prior + w_div) <= 0:
        return err("w_prior / w_div 须非负且之和 > 0", 400)
    signal_type_key = str(signal_type or "").strip().lower()
    if signal_type_key not in ADX_ALLOWED_SIGNAL_TYPES:
        return err(f"signal_type 须为 {ADX_ALLOWED_SIGNAL_TYPES} 之一", 400)
    require_confirm_flag = str(require_confirm or "").strip() not in ("0", "false", "False")

    try:
        payload = adx_service.run_or_poll(
            band=band_abs,
            index=index_code,
            factor=factor_key,
            lookback=lookback,
            end=end_key,
            adjust=adjust_key,
            near_ratio=float(near_ratio),
            period=int(period),
            adx_threshold=float(adx_threshold),
            require_confirm=require_confirm_flag,
            w_prior=float(w_prior),
            w_div=float(w_div),
            signal_type=signal_type_key,
            force=refresh == "1",
            workers=workers,
        )
        return ok(payload)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/api/screen/adx/range")
def get_adx_range_screen(
    start: str = Query(
        ...,
        description=f"区间起始交易日 YYYY-MM-DD（最多 {ADX_MAX_RANGE_DAYS} 个交易日）",
    ),
    end: str = Query("", description="区间结束交易日；空=最新交易日"),
    band: float = Query(ADX_BAND, description="波动带（小数，0.09=±9%）"),
    index: str = Query(ADX_INDEX, description="对比指数公开码"),
    factor: str = Query(ADX_FACTOR, description="波动口径：open/high/low/close/all"),
    lookback: int = Query(ADX_LOOKBACK_DAYS, description="回溯自然日"),
    adjust: str = Query(ADX_ADJUST, description="复权方式：qfq / hfq / none"),
    near_ratio: float = Query(
        ADX_NEAR_RATIO,
        description="相对缺口阈值；与速度外推任一命中即可",
    ),
    period: int = Query(ADX_PERIOD, ge=1, le=400, description="ADX / DMI 周期"),
    adx_threshold: float = Query(
        ADX_THRESHOLD,
        gt=0,
        description="ADX 强弱分界（已交叉确认用）",
    ),
    require_confirm: str = Query(
        "1" if ADX_REQUIRE_CONFIRM else "0",
        description="1=已交叉要求 ADX 上行或达阈值；0=关闭",
    ),
    w_prior: float = Query(ADX_W_PRIOR, description="前低分权重"),
    w_div: float = Query(ADX_W_DIV, description="股指反向日占比分权重"),
    signal_type: str = Query(
        ADX_SIGNAL_TYPE,
        description="信号类别：all=全部 / long=多头类 / short=空头类",
    ),
    refresh: str = Query(
        "0",
        description="0=开始分析（参数未变且有新鲜缓存则直接返回）；1=重新分析（清缓存强制重跑）",
    ),
    workers: int = Query(
        ADX_WORKERS,
        ge=ADX_MIN_WORKERS,
        le=ADX_MAX_WORKERS,
        description="并发线程数",
    ),
):
    """区间内逐日 ADX +DI/−DI 交叉筛选。

    命中后对前序 DI 占优段做 prior 腿涨跌；各信号日取往前 240 交易日算三级交替峰谷。
    事后涨跌基准为信号日收盘；多头截止于 +DI 占优后首个 −DI 占优（无则最新日），空头对称。
    即将交叉若后续未真正交叉则标无效。
    ``refresh=0`` 复用同参数新鲜结果；``refresh=1`` 清缓存重跑。
    """
    band_abs = abs(float(band))
    if band_abs not in ADX_ALLOWED_BANDS:
        return err(f"band 须为 {ADX_ALLOWED_BANDS} 之一", 400)
    factor_key = str(factor or "").strip().lower()
    if factor_key not in ADX_ALLOWED_FACTORS:
        return err(f"factor 须为 {ADX_ALLOWED_FACTORS} 之一", 400)
    index_code = str(index or "").strip() or ADX_INDEX
    if index_code not in ADX_ALLOWED_INDEXES:
        return err(f"index 须为 {ADX_ALLOWED_INDEXES} 之一", 400)
    adjust_key = str(adjust or "").strip().lower() or ADX_ADJUST
    if adjust_key not in ADX_ALLOWED_ADJUSTS:
        return err(f"adjust 须为 {ADX_ALLOWED_ADJUSTS} 之一", 400)
    try:
        start_key = _iso(str(start or "").strip())
    except ValueError as exc:
        return err(f"start 格式错误：{exc}", 400)
    end_key = str(end or "").strip()
    if end_key:
        try:
            end_key = _iso(end_key)
        except ValueError as exc:
            return err(f"end 格式错误：{exc}", 400)
    if end_key and start_key > end_key:
        return err("start 不能晚于 end", 400)
    if lookback < 60 or lookback > EVALUATE_MAX_LOOKBACK:
        return err(f"lookback 须在 60–{EVALUATE_MAX_LOOKBACK} 之间", 400)
    if near_ratio <= 0 or near_ratio > 1:
        return err("near_ratio 须在 (0, 1] 之间", 400)
    if float(adx_threshold) <= 0:
        return err("adx_threshold 须为正数", 400)
    if w_prior < 0 or w_div < 0 or (w_prior + w_div) <= 0:
        return err("w_prior / w_div 须非负且之和 > 0", 400)
    signal_type_key = str(signal_type or "").strip().lower()
    if signal_type_key not in ADX_ALLOWED_SIGNAL_TYPES:
        return err(f"signal_type 须为 {ADX_ALLOWED_SIGNAL_TYPES} 之一", 400)
    require_confirm_flag = str(require_confirm or "").strip() not in ("0", "false", "False")

    try:
        payload = adx_range_service.run_or_poll(
            start=start_key,
            end=end_key,
            band=band_abs,
            index=index_code,
            factor=factor_key,
            lookback=lookback,
            adjust=adjust_key,
            near_ratio=float(near_ratio),
            period=int(period),
            adx_threshold=float(adx_threshold),
            require_confirm=require_confirm_flag,
            w_prior=float(w_prior),
            w_div=float(w_div),
            signal_type=signal_type_key,
            force=refresh == "1",
            workers=workers,
        )
        return ok(payload)
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/api/screen/average-line")
def get_average_line_screen(
    band: float = Query(MA_BAND, description="波动带（小数，0.09=±9%）"),
    index: str = Query(MA_INDEX, description="对比指数公开码"),
    factor: str = Query(MA_FACTOR, description="波动口径：open/high/low/close/all"),
    lookback: int = Query(MA_LOOKBACK_DAYS, description="回溯自然日"),
    end: str = Query("", description="截止交易日 YYYY-MM-DD；空=最新交易日"),
    adjust: str = Query(MA_ADJUST, description="复权方式：qfq / hfq / none"),
    near_ratio: float = Query(
        MA_NEAR_RATIO,
        description="贴线到位阈值：|diff_p|/close ≤ near_ratio",
    ),
    slope_period: int = Query(
        MA_SLOPE_PERIOD,
        description="动能/贴线共用周期：5 / 10 / 20",
    ),
    accel_eps: float = Query(
        MA_ACCEL_EPS,
        gt=0,
        description="加速度到位阈值：|accel_p| ≤ accel_eps",
    ),
    require_accel_rising: str = Query(
        "1" if MA_REQUIRE_ACCEL_RISING else "0",
        description="1=要求加速度抬升（跌速不再恶化）；0=关闭",
    ),
    w_prior: float = Query(MA_W_PRIOR, description="前低分权重"),
    w_div: float = Query(MA_W_DIV, description="股指反向日占比分权重"),
    signal_type: str = Query(
        MA_SIGNAL_TYPE,
        description="信号类别：all=全部 / touch=减速贴线 / near=即将减速贴线",
    ),
    refresh: str = Query("0", description="1=强制重算"),
    workers: int = Query(
        MA_WORKERS,
        ge=MA_MIN_WORKERS,
        le=MA_MAX_WORKERS,
        description="并发线程数",
    ),
):
    """均线减速贴线 / 即将减速贴线 + 最大稳定区间综合分。排除创业板、科创板、ST、退市。"""
    band_abs = abs(float(band))
    if band_abs not in MA_ALLOWED_BANDS:
        return err(f"band 须为 {MA_ALLOWED_BANDS} 之一", 400)
    factor_key = str(factor or "").strip().lower()
    if factor_key not in MA_ALLOWED_FACTORS:
        return err(f"factor 须为 {MA_ALLOWED_FACTORS} 之一", 400)
    index_code = str(index or "").strip() or MA_INDEX
    if index_code not in MA_ALLOWED_INDEXES:
        return err(f"index 须为 {MA_ALLOWED_INDEXES} 之一", 400)
    adjust_key = str(adjust or "").strip().lower() or MA_ADJUST
    if adjust_key not in MA_ALLOWED_ADJUSTS:
        return err(f"adjust 须为 {MA_ALLOWED_ADJUSTS} 之一", 400)
    end_key = str(end or "").strip()
    if end_key:
        try:
            end_key = _iso(end_key)
        except ValueError as exc:
            return err(f"end 格式错误：{exc}", 400)
    if lookback < 60 or lookback > EVALUATE_MAX_LOOKBACK:
        return err(f"lookback 须在 60–{EVALUATE_MAX_LOOKBACK} 之间", 400)
    if near_ratio <= 0 or near_ratio > 1:
        return err("near_ratio 须在 (0, 1] 之间", 400)
    if int(slope_period) not in MA_ALLOWED_SLOPE_PERIODS:
        return err(f"slope_period 须为 {MA_ALLOWED_SLOPE_PERIODS} 之一", 400)
    if float(accel_eps) <= 0:
        return err("accel_eps 须为正数", 400)
    if w_prior < 0 or w_div < 0 or (w_prior + w_div) <= 0:
        return err("w_prior / w_div 须非负且之和 > 0", 400)
    signal_type_key = str(signal_type or "").strip().lower()
    if signal_type_key not in MA_ALLOWED_SIGNAL_TYPES:
        return err(f"signal_type 须为 {MA_ALLOWED_SIGNAL_TYPES} 之一", 400)
    require_rising_flag = str(require_accel_rising or "").strip() not in (
        "0",
        "false",
        "False",
    )

    try:
        payload = ma_service.run_or_poll(
            band=band_abs,
            index=index_code,
            factor=factor_key,
            lookback=lookback,
            end=end_key,
            adjust=adjust_key,
            near_ratio=float(near_ratio),
            slope_period=int(slope_period),
            accel_eps=float(accel_eps),
            require_accel_rising=require_rising_flag,
            w_prior=float(w_prior),
            w_div=float(w_div),
            signal_type=signal_type_key,
            force=refresh == "1",
            workers=workers,
        )
        return ok(payload)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/api/screen/average-line/range")
def get_average_line_range_screen(
    start: str = Query(
        ...,
        description=f"区间起始交易日 YYYY-MM-DD（最多 {MA_MAX_RANGE_DAYS} 个交易日）",
    ),
    end: str = Query("", description="区间结束交易日；空=最新交易日"),
    lookback: int = Query(MA_LOOKBACK_DAYS, description="回溯自然日"),
    adjust: str = Query(MA_ADJUST, description="复权方式：qfq / hfq / none"),
    near_ratio: float = Query(
        MA_NEAR_RATIO,
        description="贴线到位阈值：|diff_p|/close ≤ near_ratio",
    ),
    slope_period: int = Query(
        MA_SLOPE_PERIOD,
        description="动能/贴线共用周期：5 / 10 / 20",
    ),
    accel_eps: float = Query(
        MA_ACCEL_EPS,
        gt=0,
        description="加速度到位阈值：|accel_p| ≤ accel_eps",
    ),
    require_accel_rising: str = Query(
        "1" if MA_REQUIRE_ACCEL_RISING else "0",
        description="1=要求加速度抬升（跌速不再恶化）；0=关闭",
    ),
    signal_type: str = Query(
        MA_SIGNAL_TYPE,
        description="信号类别：all=全部 / touch=减速贴线 / near=即将减速贴线",
    ),
    refresh: str = Query(
        "0",
        description="0=开始分析（参数未变且有新鲜缓存则直接返回）；1=重新分析（清缓存强制重跑）",
    ),
    workers: int = Query(
        MA_WORKERS,
        ge=MA_MIN_WORKERS,
        le=MA_MAX_WORKERS,
        description="并发线程数",
    ),
):
    """区间内逐日均线减速贴线 / 即将减速贴线筛选。

    仅在信号新出现或即将→减速贴线升级日入选。
    事后涨跌基准为信号日收盘；持有至首次 slope≥0（无则最新日）。
    即将减速贴线若后续未真正到位则标无效。
    ``refresh=0`` 复用同参数新鲜结果；``refresh=1`` 清缓存重跑。
    """
    adjust_key = str(adjust or "").strip().lower() or MA_ADJUST
    if adjust_key not in MA_ALLOWED_ADJUSTS:
        return err(f"adjust 须为 {MA_ALLOWED_ADJUSTS} 之一", 400)
    try:
        start_key = _iso(str(start or "").strip())
    except ValueError as exc:
        return err(f"start 格式错误：{exc}", 400)
    end_key = str(end or "").strip()
    if end_key:
        try:
            end_key = _iso(end_key)
        except ValueError as exc:
            return err(f"end 格式错误：{exc}", 400)
    if end_key and start_key > end_key:
        return err("start 不能晚于 end", 400)
    if lookback < 60 or lookback > EVALUATE_MAX_LOOKBACK:
        return err(f"lookback 须在 60–{EVALUATE_MAX_LOOKBACK} 之间", 400)
    if near_ratio <= 0 or near_ratio > 1:
        return err("near_ratio 须在 (0, 1] 之间", 400)
    if int(slope_period) not in MA_ALLOWED_SLOPE_PERIODS:
        return err(f"slope_period 须为 {MA_ALLOWED_SLOPE_PERIODS} 之一", 400)
    if float(accel_eps) <= 0:
        return err("accel_eps 须为正数", 400)
    signal_type_key = str(signal_type or "").strip().lower()
    if signal_type_key not in MA_ALLOWED_SIGNAL_TYPES:
        return err(f"signal_type 须为 {MA_ALLOWED_SIGNAL_TYPES} 之一", 400)
    require_rising_flag = str(require_accel_rising or "").strip() not in (
        "0",
        "false",
        "False",
    )

    try:
        payload = ma_range_service.run_or_poll(
            start=start_key,
            end=end_key,
            lookback=lookback,
            adjust=adjust_key,
            near_ratio=float(near_ratio),
            slope_period=int(slope_period),
            accel_eps=float(accel_eps),
            require_accel_rising=require_rising_flag,
            signal_type=signal_type_key,
            force=refresh == "1",
            workers=workers,
        )
        return ok(payload)
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)
