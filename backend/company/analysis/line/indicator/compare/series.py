"""日线序列拉取与四项涨跌幅计算。

- 个股：``company.line.fetcher.fetch_kline``（前复权日线）
- 指数：``exponent.fetch_kline``，**优先同花顺**，失败再磁盘缓存 / 腾讯 / 东财
"""

from __future__ import annotations

import copy
import json
import logging
import threading
import time
from concurrent.futures import Future
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

from company.analysis.line.indicator.compare.codes import FACTORS

logger = logging.getLogger(__name__)

_FETCH_RETRIES = 4

# 与 probe / 既有缓存约定一致：``cache/analysis/index_day/{secid}_day.json``
_INDEX_DAY_CACHE = (
    Path(__file__).resolve().parents[4] / "cache" / "analysis" / "index_day"
)

# 进程内短缓存 + 同 key 合流：对比/波动/左栏指数常并发打同一段
_MEM_LOCK = threading.Lock()
_MEM_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}
_MEM_INFLIGHT: dict[str, Future] = {}
_MEM_TTL_COMPLETE = 90.0
_MEM_TTL_PARTIAL = 12.0

_TX_SYMBOL: dict[str, str] = {
    "000001": "sh000001",
    "399001": "sz399001",
    "000300": "sh000300",
    "000905": "sh000905",
    "000852": "sh000852",
}


def _norm_date(value: str) -> str:
    return str(value or "")[:10].replace("/", "-")


def _ymd(value: str) -> str:
    text = (value or "").replace("-", "").replace("/", "").strip()
    if not text:
        return ""
    if len(text) == 8 and text.isdigit():
        return text
    raise ValueError(f"日期须为 YYYYMMDD 或 YYYY-MM-DD，收到 {value!r}")


def _iso(value: str) -> str:
    ymd = _ymd(value)
    return f"{ymd[:4]}-{ymd[4:6]}-{ymd[6:8]}"


def _pad_beg(beg: str, *, days: int = 90) -> str:
    """向前多取若干自然日，确保有前收可算涨跌幅。"""
    ymd = _ymd(beg)
    dt = datetime.strptime(ymd, "%Y%m%d") - timedelta(days=days)
    return dt.strftime("%Y%m%d")


def _today_ymd() -> str:
    return datetime.now().strftime("%Y%m%d")


def _retry(loader, *, label: str, retries: int = _FETCH_RETRIES) -> dict[str, Any]:
    last: Exception | None = None
    for attempt in range(max(1, retries)):
        try:
            pack = loader()
            if pack.get("items"):
                return pack
            last = ValueError("空 K 线")
        except ValueError:
            raise
        except RuntimeError as exc:
            # 同花顺未登录：立即失败，交给下游回退，不要空等重试
            if "THS_NEED_QRCODE" in str(exc):
                raise
            last = exc
            time.sleep(1.2 + attempt * 1.5)
        except Exception as exc:  # noqa: BLE001
            last = exc
            time.sleep(1.2 + attempt * 1.5)
    raise ValueError(f"行情接口暂时抖动({label})，请稍后重试: {last}")


def _try_index_source(
    *,
    display: str,
    pad: str,
    end_s: str,
    source: str,
    retries: int = _FETCH_RETRIES,
) -> dict[str, Any] | None:
    """尝试某一指数源；失败返回 None（登录缺失等立即放弃该源）。"""
    from exponent import fetch_kline

    try:
        pack = _retry(
            lambda: fetch_kline(
                display,
                source=source,
                period="day",
                beg=pad,
                end=end_s,
                limit=10000,
            ),
            label=f"index:{source}:{display}",
            retries=retries,
        )
        return {
            "code": str(pack.get("code") or display),
            "name": str(pack.get("name") or ""),
            "source": str(pack.get("source") or source),
            "items": list(pack.get("items") or []),
        }
    except RuntimeError as exc:
        logger.info("index source %s skip %s: %s", source, display, exc)
        return None
    except ValueError as exc:
        logger.info("index source %s failed %s: %s", source, display, exc)
        return None


def _filter_range(
    items: list[dict[str, Any]],
    *,
    lo: str,
    hi: str,
    keep_before: int = 1,
) -> list[dict[str, Any]]:
    """保留 [lo, hi]；并多留 lo 之前若干根（前收 / 波动窗）。"""
    if not items:
        return []
    sorted_items = sorted(items, key=lambda b: _norm_date(str(b.get("time") or "")))
    in_range = [
        b
        for b in sorted_items
        if lo <= _norm_date(str(b.get("time") or "")) <= hi
    ]
    if not in_range:
        return []
    first_in = _norm_date(str(in_range[0].get("time") or ""))
    prev = [b for b in sorted_items if _norm_date(str(b.get("time") or "")) < first_in]
    n = max(0, int(keep_before))
    head = prev[-n:] if n and prev else []
    return head + in_range


def _index_meta(code: str) -> dict[str, Any]:
    from exponent.eastmoney.codes import resolve

    return resolve(code)


def _cache_path(secid: str) -> Path:
    return _INDEX_DAY_CACHE / f"{secid}_day.json"


def _load_index_disk(secid: str) -> dict[str, Any] | None:
    path = _cache_path(secid)
    if not path.is_file():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    if not isinstance(data, dict) or not data.get("items"):
        return None
    return data


def _save_index_disk(secid: str, pack: dict[str, Any]) -> None:
    """写入磁盘缓存；与旧缓存按日合并，避免短窗口结果把长历史截断。"""
    path = _cache_path(secid)
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        new_items = list(pack.get("items") or [])
        if not new_items:
            return
        old = _load_index_disk(secid)
        if old and old.get("items"):
            new_items = _merge_bars_by_date(list(old["items"]), new_items)
        body = {
            "version": 1,
            "name": pack.get("name") or (old or {}).get("name") or "",
            "source": pack.get("source") or "",
            "fetched_at": datetime.now().isoformat(timespec="seconds"),
            "count": len(new_items),
            "items": new_items,
        }
        path.write_text(json.dumps(body, ensure_ascii=False), encoding="utf-8")
    except OSError as exc:
        logger.info("index day cache write failed %s: %s", secid, exc)

def _fetch_index_tencent(code: str, *, pad: str, end_s: str) -> dict[str, Any]:
    """同花顺/东财都不可用时，用系统腾讯 K 线拉宽基指数。

    腾讯单页约 640 根；长区间按 end 往前翻页，避免指数图只盖住近两年。
    """
    from company.line.tencent.kline import fetch_line

    sym = _TX_SYMBOL.get(code) or f"sh{code}"
    lo = _iso(pad)

    def _page(*, beg_arg: str = "", end_arg: str = "", limit: int = 2000) -> dict[str, Any]:
        return fetch_line(
            sym,
            period="day",
            adjust="none",
            beg=beg_arg,
            end=end_arg,
            limit=limit,
        )

    pack = _page(beg_arg=pad, end_arg=end_s, limit=2000)
    items = list(pack.get("items") or [])
    name = str(pack.get("name") or "")

    for _ in range(40):
        if not items:
            break
        first = _norm_date(str(items[0].get("time") or ""))
        if not first or first <= lo:
            break
        if pack.get("full_history"):
            break
        try:
            end_page = (
                datetime.strptime(first, "%Y-%m-%d") - timedelta(days=1)
            ).strftime("%Y%m%d")
        except ValueError:
            break
        try:
            older_pack = _page(end_arg=end_page, limit=2000)
        except Exception:  # noqa: BLE001
            break
        older_items = [
            b
            for b in (older_pack.get("items") or [])
            if _norm_date(str(b.get("time") or "")) < first
        ]
        if not older_items:
            break
        items = _merge_bars_by_date(older_items, items)
        if older_pack.get("name") and not name:
            name = str(older_pack.get("name") or "")
        pack = older_pack
        if older_pack.get("full_history"):
            break

    return {
        "code": code,
        "name": name or str(pack.get("name") or ""),
        "source": "tencent",
        "items": items,
    }


def _merge_bars_by_date(
    older: list[dict[str, Any]], newer: list[dict[str, Any]]
) -> list[dict[str, Any]]:
    have = {_norm_date(str(b.get("time") or "")) for b in newer}
    head = [
        b
        for b in older
        if (d := _norm_date(str(b.get("time") or ""))) and d not in have
    ]
    return sorted(head + list(newer), key=lambda b: _norm_date(str(b.get("time") or "")))

def fetch_stock_day(code: str, *, beg: str, end: str = "") -> dict[str, Any]:
    """个股日线（系统统一入口，带缓存）。

    腾讯等源单页约 640 根；长区间按 end 往前翻页，直到覆盖 beg（与行情日 K
    loadOlder 同策略），避免股指对比只算出近两年。
    """
    from company.analysis.line.day_data import fetch_kline_shared as fetch_kline

    beg_s = _ymd(beg)
    end_s = _ymd(end) or _today_ymd()
    if beg_s > end_s:
        raise ValueError(f"起始日不能晚于结束日: {beg_s} > {end_s}")
    pad = _pad_beg(beg_s)
    lo, hi = _iso(beg_s), _iso(end_s)

    def _page(*, beg_arg: str = "", end_arg: str = "", limit: int = 2000) -> dict[str, Any]:
        return fetch_kline(
            code,
            period="day",
            adjust="qfq",
            beg=beg_arg,
            end=end_arg,
            limit=limit,
        )

    pack = _retry(
        lambda: _page(beg_arg=pad, end_arg=end_s, limit=10000),
        label=f"stock:{code}",
    )
    items = list(pack.get("items") or [])
    source = str(pack.get("source") or "")
    name = str(pack.get("name") or "")

    # 单页未盖住起始日时继续往前翻（最多约 40 页，足够覆盖 A 股上市以来日线）
    for _ in range(40):
        if not items:
            break
        first = _norm_date(str(items[0].get("time") or ""))
        if not first or first <= lo:
            break
        if pack.get("full_history"):
            break
        try:
            end_page = (
                datetime.strptime(first, "%Y-%m-%d") - timedelta(days=1)
            ).strftime("%Y%m%d")
        except ValueError:
            break
        try:
            older_pack = _retry(
                lambda ep=end_page: _page(end_arg=ep, limit=2000),
                label=f"stock-older:{code}:{end_page}",
            )
        except ValueError:
            break
        older_items = [
            b
            for b in (older_pack.get("items") or [])
            if _norm_date(str(b.get("time") or "")) < first
        ]
        if not older_items:
            break
        items = _merge_bars_by_date(older_items, items)
        if older_pack.get("source"):
            source = str(older_pack.get("source") or source)
        if older_pack.get("name") and not name:
            name = str(older_pack.get("name") or "")
        pack = older_pack
        if older_pack.get("full_history"):
            break

    # 保留请求区间前约 40 根，供前收与波动 σ（20 日窗）
    items = _filter_range(items, lo=lo, hi=hi, keep_before=40)
    return {
        "code": str(pack.get("code") or code),
        "name": name or str(pack.get("name") or ""),
        "source": source or str(pack.get("source") or ""),
        "adjust": "qfq",
        "beg": lo,
        "end": hi,
        "items": items,
    }


def _pack_in_range(
    pack: dict[str, Any] | None,
    *,
    lo: str,
    hi: str,
    keep_before: int = 40,
) -> list[dict[str, Any]]:
    """过滤到请求区间；区间内无 bar 则返回空（视为该源未覆盖）。"""
    if not pack:
        return []
    return _filter_range(
        list(pack.get("items") or []), lo=lo, hi=hi, keep_before=keep_before
    )


def _range_fresh_enough(
    items: list[dict[str, Any]],
    *,
    hi: str,
    max_lag_days: int = 10,
) -> bool:
    """末根是否够新；过期磁盘缓存不能挡住腾讯等更新源。"""
    if not items:
        return False
    last = _norm_date(str(items[-1].get("time") or ""))
    if not last or not hi:
        return False
    try:
        lag = (datetime.strptime(hi[:10], "%Y-%m-%d") - datetime.strptime(last[:10], "%Y-%m-%d")).days
    except ValueError:
        return False
    return lag <= max(0, int(max_lag_days))


def _range_coverage_ok(
    items: list[dict[str, Any]],
    *,
    lo: str,
    hi: str,
    max_end_lag_days: int = 10,
    max_start_lag_days: int = 15,
) -> bool:
    """请求区间首尾是否都盖住（允许节假日空窗）。残缺缓存不得当作成功。"""
    if not _range_fresh_enough(items, hi=hi, max_lag_days=max_end_lag_days):
        return False
    in_range = [
        b
        for b in items
        if lo <= _norm_date(str(b.get("time") or "")) <= hi
    ]
    if not in_range:
        return False
    first = _norm_date(str(in_range[0].get("time") or ""))
    if not first or not lo:
        return False
    try:
        gap = (
            datetime.strptime(first[:10], "%Y-%m-%d")
            - datetime.strptime(lo[:10], "%Y-%m-%d")
        ).days
    except ValueError:
        return False
    return gap <= max(0, int(max_start_lag_days))


def _partial_better(
    cand: list[dict[str, Any]],
    best: list[dict[str, Any]],
) -> bool:
    """残缺结果里优先末根更新、其次根数更多。"""
    if not best:
        return bool(cand)
    if not cand:
        return False
    c_last = _norm_date(str(cand[-1].get("time") or ""))
    b_last = _norm_date(str(best[-1].get("time") or ""))
    if c_last != b_last:
        return c_last > b_last
    return len(cand) > len(best)


def _index_coverage(
    items: list[dict[str, Any]], *, lo: str, hi: str
) -> dict[str, Any]:
    """请求区间覆盖摘要，供前端提示残缺/源。"""
    in_range = [
        b
        for b in items
        if lo <= _norm_date(str(b.get("time") or "")) <= hi
    ]
    first = _norm_date(str(in_range[0].get("time") or "")) if in_range else ""
    last = _norm_date(str(in_range[-1].get("time") or "")) if in_range else ""
    return {
        "beg": lo,
        "end": hi,
        "first": first,
        "last": last,
        "bars": len(in_range),
    }


def _missing_weekday_dates(
    items: list[dict[str, Any]], *, lo: str, hi: str
) -> list[str]:
    """请求区间内缺少的工作日日期（节假日会被备用源自然忽略）。"""
    have = {
        _norm_date(str(b.get("time") or ""))
        for b in items
        if lo <= _norm_date(str(b.get("time") or "")) <= hi
    }
    try:
        cur = datetime.strptime(lo[:10], "%Y-%m-%d").date()
        last = datetime.strptime(hi[:10], "%Y-%m-%d").date()
    except ValueError:
        return []
    missing: list[str] = []
    while cur <= last:
        if cur.weekday() < 5:
            iso = cur.isoformat()
            if iso not in have:
                missing.append(iso)
        cur += timedelta(days=1)
    return missing


def _fetch_index_day_uncached(code: str, *, beg: str, end: str = "") -> dict[str, Any]:
    """指数日线：同花顺 → 磁盘缓存 → 腾讯 → 东财。

    东财 push2 外网常 RemoteDisconnected / 多 host 空转数十秒，故排在本地缓存
    与腾讯之后，仅作最后补洞。源必须覆盖请求区间首尾才算成功；仅有残缺
    命中会继续下一源。全部不完整时不再静默当成功：标记 ``complete=false``，
    且不写磁盘，避免残缺回填污染缓存。
    """
    beg_s = _ymd(beg)
    end_s = _ymd(end) or _today_ymd()
    if beg_s > end_s:
        raise ValueError(f"起始日不能晚于结束日: {beg_s} > {end_s}")
    pad = _pad_beg(beg_s)
    lo, hi = _iso(beg_s), _iso(end_s)

    meta = _index_meta(code)
    secid = str(meta.get("secid") or "")
    display = str(meta.get("code") or code)
    name = str(meta.get("name") or "")

    chosen: dict[str, Any] | None = None
    items: list[dict[str, Any]] = []
    partial: tuple[dict[str, Any], list[dict[str, Any]]] | None = None
    em_tried = False

    def _take(pack: dict[str, Any] | None, filtered: list[dict[str, Any]]) -> bool:
        """覆盖完整则选用并返回 True；否则记为残缺候选。"""
        nonlocal chosen, items, partial
        if not pack or not filtered:
            return False
        if _range_coverage_ok(filtered, lo=lo, hi=hi):
            chosen, items = pack, filtered
            return True
        if partial is None or _partial_better(filtered, partial[1]):
            partial = (pack, filtered)
        return False

    # 1) 同花顺：快失败（未登录 / query_failed 立刻放弃）
    pack = _try_index_source(
        display=display, pad=pad, end_s=end_s, source="tonghuashun", retries=1
    )
    ths_ok = _take(pack, _pack_in_range(pack, lo=lo, hi=hi))

    # 2) 磁盘缓存：历史底仓可用，但末根新鲜度要严（≤2 自然日）。
    # 旧逻辑用 10 日容差会把「停在数日前的缓存」当成完整，挡住腾讯补尾，
    # 前端按个股日期对齐后就出现最近几根空壳（残缺）。
    if not ths_ok and chosen is None:
        disk = _load_index_disk(secid) if secid else None
        if disk and disk.get("items"):
            pack = {
                "code": display,
                "name": str(disk.get("name") or name),
                "source": f"cache:{disk.get('source') or 'disk'}",
                "items": list(disk["items"]),
            }
            filtered = _pack_in_range(pack, lo=lo, hi=hi)
            if _range_coverage_ok(
                filtered, lo=lo, hi=hi, max_end_lag_days=2, max_start_lag_days=15
            ):
                chosen, items = pack, filtered
            elif filtered:
                if partial is None or _partial_better(filtered, partial[1]):
                    partial = (pack, filtered)

    # 3) 腾讯宽基：通常 <1s；磁盘末根过期时必走这里补尾
    if not ths_ok and chosen is None:
        try:
            tx = _retry(
                lambda: _fetch_index_tencent(display, pad=pad, end_s=end_s),
                label=f"index-tx:{display}",
                retries=2,
            )
            pack = {
                "code": display,
                "name": str(tx.get("name") or name),
                "source": "tencent",
                "items": list(tx.get("items") or []),
            }
            # 有磁盘底仓时合并，避免腾讯短窗把长历史截断
            if partial and str((partial[0] or {}).get("source") or "").startswith(
                "cache:"
            ):
                merged_items = _merge_bars_by_date(
                    list((partial[0] or {}).get("items") or []),
                    list(pack.get("items") or []),
                )
                pack = {
                    **pack,
                    "items": merged_items,
                    "source": "tencent+cache",
                }
            _take(pack, _pack_in_range(pack, lo=lo, hi=hi))
        except ValueError:
            pass

    # 4) 东财：仅 1 次尝试，失败即放弃（勿拖垮前端）
    if not ths_ok and chosen is None:
        em_tried = True
        pack = _try_index_source(
            display=display, pad=pad, end_s=end_s, source="eastmoney", retries=1
        )
        if pack and partial and str((partial[0] or {}).get("source") or "").startswith(
            "cache:"
        ):
            pack = {
                **pack,
                "items": _merge_bars_by_date(
                    list((partial[0] or {}).get("items") or []),
                    list(pack.get("items") or []),
                ),
                "source": f"{pack.get('source') or 'eastmoney'}+cache",
            }
        _take(pack, _pack_in_range(pack, lo=lo, hi=hi))

    # 5) 首尾覆盖通过但中间缺工作日时，再用东财补洞；
    #    节假日在备用源同样取不到，不会伪造数据。
    if chosen is not None and items and not em_tried:
        missing = _missing_weekday_dates(items, lo=lo, hi=hi)
        if missing:
            em_tried = True
            extra = _try_index_source(
                display=display, pad=pad, end_s=end_s, source="eastmoney", retries=1
            )
            if extra and extra.get("items"):
                extra_items = _pack_in_range(extra, lo=lo, hi=hi)
                merged = _merge_bars_by_date(extra_items, items)
                if len(merged) > len(items):
                    items = merged
                    chosen = {
                        **chosen,
                        "items": merged,
                        "source": f"{chosen.get('source') or 'auto'}+eastmoney",
                    }

    complete = chosen is not None and _range_coverage_ok(items, lo=lo, hi=hi)
    if chosen is None and partial is not None:
        # 禁止把残缺当成功写盘；仍短暂返回给前端并标明 complete=false
        chosen, items = partial
        complete = False

    if not items or chosen is None:
        raise ValueError(
            f"指数日线获取失败({display})：同花顺/缓存/腾讯/东财均未覆盖 {lo}~{hi}"
        )

    if not chosen.get("name"):
        chosen["name"] = name
    # 仅完整覆盖才回写，避免残缺东财结果把缓存截成几十根
    if (
        complete
        and chosen.get("items")
        and not str(chosen.get("source") or "").startswith("cache:")
    ):
        _save_index_disk(secid or display, chosen)

    coverage = _index_coverage(items, lo=lo, hi=hi)
    return {
        "code": str(chosen.get("code") or display),
        "name": str(chosen.get("name") or name),
        "source": str(chosen.get("source") or "tonghuashun"),
        "adjust": "none",
        "beg": lo,
        "end": hi,
        "complete": bool(complete),
        "coverage": coverage,
        "items": items,
    }


def fetch_index_day(code: str, *, beg: str, end: str = "") -> dict[str, Any]:
    """指数日线（带进程内短 TTL + 同 key 请求合流）。"""
    beg_s = _ymd(beg)
    end_s = _ymd(end) or _today_ymd()
    if beg_s > end_s:
        raise ValueError(f"起始日不能晚于结束日: {beg_s} > {end_s}")
    try:
        display = str(_index_meta(code).get("code") or code)
    except Exception:  # noqa: BLE001
        display = str(code or "").strip()
    key = f"{display}|{beg_s}|{end_s}"
    now = time.monotonic()

    with _MEM_LOCK:
        hit = _MEM_CACHE.get(key)
        if hit is not None:
            ts, pack = hit
            ttl = (
                _MEM_TTL_COMPLETE
                if pack.get("complete", True)
                else _MEM_TTL_PARTIAL
            )
            if now - ts <= ttl:
                return copy.deepcopy(pack)
            _MEM_CACHE.pop(key, None)
        fut = _MEM_INFLIGHT.get(key)
        owner = False
        if fut is None:
            fut = Future()
            _MEM_INFLIGHT[key] = fut
            owner = True

    if not owner:
        return copy.deepcopy(fut.result(timeout=120))

    try:
        pack = _fetch_index_day_uncached(code, beg=beg_s, end=end_s)
        with _MEM_LOCK:
            _MEM_CACHE[key] = (time.monotonic(), pack)
            fut.set_result(pack)
            _MEM_INFLIGHT.pop(key, None)
        return copy.deepcopy(pack)
    except Exception as exc:  # noqa: BLE001
        with _MEM_LOCK:
            if not fut.done():
                fut.set_exception(exc)
            _MEM_INFLIGHT.pop(key, None)
        raise


def factors_of(bars: list[dict[str, Any]]) -> dict[str, dict[str, float | None]]:
    """每日相对前收的 open/high/low/close 涨跌幅。

    - open → 开盘涨跌幅
    - high → 最大涨幅
    - low  → 最大跌幅
    - close → 收盘涨跌幅
    """
    out: dict[str, dict[str, float | None]] = {}
    for i, bar in enumerate(bars):
        date = _norm_date(str(bar.get("time") or ""))
        if not date:
            continue
        if i == 0:
            continue
        prev = bars[i - 1].get("close")
        if prev is None or float(prev) == 0:
            continue
        prev_f = float(prev)
        row: dict[str, float | None] = {}
        for key in FACTORS:
            val = bar.get(key)
            row[key] = (float(val) / prev_f - 1.0) if val is not None else None
        out[date] = row
    return out


def slice_factors(
    fac: dict[str, dict[str, float | None]],
    *,
    beg: str,
    end: str = "",
) -> dict[str, dict[str, float | None]]:
    lo = _iso(beg)
    hi = _iso(end) if end else "9999-12-31"
    return {d: fac[d] for d in sorted(fac) if lo <= d <= hi}
