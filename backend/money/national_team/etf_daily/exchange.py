"""沪深交易所 ETF 每日总份额（权威日频历史）。

交易所官网每日披露上市 ETF 的总份额，可按交易日回溯多年：

- 上交所：``query.sse.com.cn/commonQuery.do``，``sqlId=COMMON_SSE_ZQPZ_ETFZL_XXPL_ETFGM_SEARCH_L``，
  按 ``STAT_DATE`` 单日查询，一次返回全市场（``TOT_VOL``，单位万份）。
- 深交所：``www.szse.cn/api/report/ShowReport/data``，``CATALOGID=fund_jjgm``，
  按 ``txtDm`` 单只代码 + ``txtStart/txtEnd`` 日期区间查询（``current_size``，单位万份）；
  区间上限约半年、每页 20 条需翻页，这里按 90 天分段。

落盘（JSON）：

- ``backend/cache/national_team/exchange/sse/YYYY-MM-DD.json``
  ``{"date": "...", "fetched_at": "...", "shares": {"510300": 64286587700.0, ...}}``
  只保存 :mod:`universe` 里的沪市 ETF（单位：份）。
- ``backend/cache/national_team/exchange/szse/{code}.json``
  ``{"code": "...", "updated_at": "...", "days": {"YYYY-MM-DD": shares}, "ranges": [["start", "end"], ...]}``
  已同步区间记在 ``ranges`` 里，常规同步跳过已覆盖区间（``force=True`` 时强制重取）。
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import date as _date, timedelta
import json
from pathlib import Path
import threading
import time
from typing import Any

from core.http import get_json
from core.paths import CACHE_DIR

from money.national_team.etf_daily import universe

EX_DIR = CACHE_DIR / "national_team" / "exchange"
_SSE_DIR = EX_DIR / "sse"
_SZSE_DIR = EX_DIR / "szse"

_SSE_URL = "https://query.sse.com.cn/commonQuery.do"
_SSE_SQL = "COMMON_SSE_ZQPZ_ETFZL_XXPL_ETFGM_SEARCH_L"
_SSE_HEADERS = {"Referer": "https://www.sse.com.cn/market/funddata/volumn/etfvolumn/"}
_SZSE_URL = "https://www.szse.cn/api/report/ShowReport/data"

_TENCENT_KLINE = "https://web.ifzq.gtimg.cn/appstock/app/kline/kline"
_CALENDAR_PROXY = "sh510300"

_WAN = 10_000.0  # 万份 → 份
_SSE_WORKERS = 8
_SZSE_CHUNK_DAYS = 90
_DEFAULT_BUDGET = 90  # 单次按需补抓的最大交易日数，避免首次打开页面等待过久

_recent_cache: tuple[float, list[str], dict[str, dict[str, float]]] | None = None
_recent_lock = threading.Lock()
_RECENT_TTL = 60.0


def _now() -> str:
    return time.strftime("%Y-%m-%d %H:%M:%S")


def _to_float(value: Any) -> float | None:
    if value is None:
        return None
    text = str(value).replace(",", "").strip()
    if not text or text in ("-", "--"):
        return None
    try:
        return float(text)
    except ValueError:
        return None


def _to_date(text: str) -> _date:
    return _date.fromisoformat(str(text)[:10])


def market_of(code: str) -> str | None:
    """按代码前缀判断上市地：5/6 → 沪市，1 → 深市。"""
    c = (code or "").strip()
    if not c:
        return None
    if c[0] in ("5", "6"):
        return "sh"
    if c[0] == "1":
        return "sz"
    return None


def universe_codes(market: str | None = None) -> list[str]:
    """监控清单内 ETF 代码；``market`` 传 ``sh`` / ``sz`` 时只取该市场。"""
    out = []
    for meta in universe.all_metas():
        code = meta["code"]
        if market is None or market_of(code) == market:
            out.append(code)
    return out


def _sse_codes() -> set[str]:
    return set(universe_codes("sh"))


# ---------------------------------------------------------------------------
# 上交所：单日全市场
# ---------------------------------------------------------------------------


def fetch_sse_day(stat_date: str = "") -> tuple[str, dict[str, float]] | None:
    """抓上交所某日全市场 ETF 总份额；返回 ``(实际日期, {代码: 份额(份)})``。"""
    params = {
        "isPagination": "true",
        "pageHelp.pageSize": 1000,
        "pageHelp.pageNo": 1,
        "pageHelp.beginPage": 1,
        "pageHelp.cacheSize": 1,
        "pageHelp.endPage": 1,
        "sqlId": _SSE_SQL,
        "STAT_DATE": (stat_date or "").strip(),
    }
    payload = get_json(_SSE_URL, params=params, headers=_SSE_HEADERS, timeout=20, retries=2)
    rows = ((payload or {}).get("pageHelp") or {}).get("data") or []
    if not rows:
        return None

    wanted = _sse_codes()
    actual = ""
    shares: dict[str, float] = {}
    for row in rows:
        if not isinstance(row, dict):
            continue
        day = str(row.get("STAT_DATE") or "").strip()[:10]
        if day and not actual:
            actual = day
        code = str(row.get("SEC_CODE") or "").strip()
        if code not in wanted:
            continue
        vol = _to_float(row.get("TOT_VOL"))
        if vol is not None and vol > 0:
            shares[code] = vol * _WAN
    if not shares:
        return None
    return actual or (stat_date or "").strip(), shares


def _sse_path(day: str) -> Path:
    return _SSE_DIR / f"{day}.json"


def _load_sse_day(day: str) -> dict[str, float]:
    path = _sse_path(day)
    if not path.exists():
        return {}
    try:
        obj = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}
    raw = obj.get("shares") if isinstance(obj, dict) else None
    if not isinstance(raw, dict):
        return {}
    out: dict[str, float] = {}
    for key, value in raw.items():
        num = _to_float(value)
        if num is not None:
            out[str(key)] = num
    return out


def _save_sse_day(day: str, shares: dict[str, float]) -> None:
    _SSE_DIR.mkdir(parents=True, exist_ok=True)
    payload = {"date": day, "fetched_at": _now(), "shares": shares}
    _sse_path(day).write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")


def sync_sse(dates: list[str], workers: int = _SSE_WORKERS) -> dict[str, int]:
    """补齐上交所若干交易日（本地没有的才抓）；一次请求拿全市场，多线程加速。"""
    days = sorted({str(d).strip()[:10] for d in dates if str(d or "").strip()})
    todo = [d for d in days if not _sse_path(d).exists()]
    stats = {
        "requested": len(days),
        "fetched": 0,
        "failed": 0,
        "cached": len(days) - len(todo),
    }
    if not todo:
        return stats

    def _one(day: str) -> bool:
        try:
            res = fetch_sse_day(day)
        except Exception:  # noqa: BLE001
            return False
        if not res:
            return False
        actual, shares = res
        _save_sse_day(actual or day, shares)
        return True

    with ThreadPoolExecutor(max_workers=max(1, min(workers, len(todo)))) as pool:
        for ok_flag in pool.map(_one, todo):
            stats["fetched" if ok_flag else "failed"] += 1
    return stats


def sync_sse_latest() -> str | None:
    """抓上交所最新一日（STAT_DATE 留空 = 最新）。"""
    try:
        res = fetch_sse_day("")
    except Exception:  # noqa: BLE001
        return None
    if not res:
        return None
    actual, shares = res
    if not actual:
        return None
    if not _sse_path(actual).exists():
        _save_sse_day(actual, shares)
    return actual


# ---------------------------------------------------------------------------
# 深交所：按代码 + 日期区间
# ---------------------------------------------------------------------------


def _szse_path(code: str) -> Path:
    return _SZSE_DIR / f"{code.strip()}.json"


def _load_szse(code: str) -> dict[str, Any]:
    empty: dict[str, Any] = {"code": code, "days": {}, "ranges": []}
    path = _szse_path(code)
    if not path.exists():
        return empty
    try:
        obj = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return empty
    if not isinstance(obj, dict):
        return empty

    days_raw = obj.get("days") if isinstance(obj.get("days"), dict) else {}
    days: dict[str, float] = {}
    for key, value in days_raw.items():
        num = _to_float(value)
        if num is not None:
            days[str(key)[:10]] = num

    ranges: list[list[str]] = []
    for item in obj.get("ranges") or []:
        if isinstance(item, (list, tuple)) and len(item) == 2:
            ranges.append([str(item[0])[:10], str(item[1])[:10]])
    return {"code": code, "days": days, "ranges": ranges}


def _save_szse(code: str, data: dict[str, Any]) -> None:
    _SZSE_DIR.mkdir(parents=True, exist_ok=True)
    payload = {
        "code": code,
        "updated_at": _now(),
        "days": data.get("days") or {},
        "ranges": data.get("ranges") or [],
    }
    _szse_path(code).write_text(
        json.dumps(payload, ensure_ascii=False, sort_keys=True),
        encoding="utf-8",
    )


def _covered(lo: str, hi: str, ranges: list[list[str]]) -> bool:
    return any(r[0] <= lo and hi <= r[1] for r in ranges)


def _merge_ranges(ranges: list[list[str]], new_range: list[str]) -> list[list[str]]:
    items = sorted([*ranges, new_range], key=lambda r: r[0])
    merged: list[list[str]] = []
    for lo, hi in items:
        if merged and _to_date(lo) <= _to_date(merged[-1][1]) + timedelta(days=1):
            if hi > merged[-1][1]:
                merged[-1][1] = hi
        else:
            merged.append([lo, hi])
    return merged


def _chunks(start: str, end: str, span_days: int = _SZSE_CHUNK_DAYS) -> list[tuple[str, str]]:
    s, e = _to_date(start), _to_date(end)
    out: list[tuple[str, str]] = []
    cur = s
    while cur <= e:
        nxt = min(e, cur + timedelta(days=span_days))
        out.append((cur.isoformat(), nxt.isoformat()))
        cur = nxt + timedelta(days=1)
    return out


def fetch_szse_chunk(code: str, start: str, end: str) -> dict[str, float]:
    """抓深交所某只基金 [start, end] 区间的每日总份额（份）；内部自动翻页。"""
    out: dict[str, float] = {}
    page = 1
    page_count = 1
    while page <= page_count and page <= 200:
        payload = get_json(
            _SZSE_URL,
            params={
                "SHOWTYPE": "JSON",
                "CATALOGID": "fund_jjgm",
                "TABKEY": "tab1",
                "txtDm": code,
                "txtStart": start,
                "txtEnd": end,
                "PAGENO": page,
            },
            timeout=20,
            retries=2,
        )
        block = payload[0] if isinstance(payload, list) and payload else None
        if not isinstance(block, dict):
            break
        meta = block.get("metadata") or {}
        try:
            page_count = max(1, int(meta.get("pagecount") or 1))
        except (TypeError, ValueError):
            page_count = 1
        rows = block.get("data") or []
        if not rows:
            break
        for row in rows:
            if not isinstance(row, dict):
                continue
            day = str(row.get("size_date") or "").strip()[:10]
            if not day:
                continue
            size = _to_float(row.get("current_size"))
            if size is not None and size > 0:
                out[day] = size * _WAN
        page += 1
    return out


def sync_szse(code: str, start: str, end: str, force: bool = False) -> dict[str, int]:
    """补齐全指定代码 [start, end] 区间（90 天分段；已覆盖区间默认跳过）。"""
    code = (code or "").strip()
    start, end = str(start or "")[:10], str(end or "")[:10]
    stats = {"fetched": 0, "added": 0, "failed": 0}
    if not code or not start or not end or start > end:
        return stats

    data = _load_szse(code)
    for lo, hi in _chunks(start, end):
        if not force and _covered(lo, hi, data["ranges"]):
            continue
        try:
            days = fetch_szse_chunk(code, lo, hi)
        except Exception:  # noqa: BLE001
            stats["failed"] += 1
            continue
        stats["fetched"] += 1
        before = len(data["days"])
        for day, value in days.items():
            data["days"][day] = value
        stats["added"] += len(data["days"]) - before
        if days:
            # 只登记到实际有数据的最新日，尾部（如当天尚未披露）留待下次补
            data["ranges"] = _merge_ranges(data["ranges"], [lo, max(days)])
            _save_szse(code, data)
    return stats


# ---------------------------------------------------------------------------
# 读取与按需补抓
# ---------------------------------------------------------------------------


def load_series(code: str, dates: list[str] | None = None) -> dict[str, float]:
    """读本地已缓存的每日份额（份）；给出 ``dates`` 时只查这些日期。"""
    code = (code or "").strip()
    market = market_of(code)
    if market == "sh":
        if dates is None:
            days = sorted(p.stem for p in _SSE_DIR.glob("*.json")) if _SSE_DIR.exists() else []
        else:
            days = sorted({str(d)[:10] for d in dates if str(d or "").strip()})
        out: dict[str, float] = {}
        for day in days:
            value = _load_sse_day(day).get(code)
            if value is not None:
                out[day] = value
        return out
    if market == "sz":
        cached = _load_szse(code)["days"]
        if dates is None:
            return dict(cached)
        return {d: cached[d] for d in {str(x)[:10] for x in dates if str(x or "").strip()} if d in cached}
    return {}


def ensure_series(code: str, dates: list[str], budget: int = _DEFAULT_BUDGET) -> dict[str, float]:
    """读取指定交易日的每日份额；缺失日期按预算即时补抓（优先最近的日期）。"""
    code = (code or "").strip()
    want = sorted({str(d)[:10] for d in dates if str(d or "").strip()})
    if not want:
        return {}
    cached = load_series(code, want)
    missing = [d for d in want if d not in cached]
    if not missing:
        return cached

    todo = missing[-max(1, int(budget)):]
    market = market_of(code)
    if market == "sh":
        sync_sse(todo)
    elif market == "sz":
        sync_szse(code, todo[0], todo[-1], force=True)
    fresh = load_series(code, want)
    return fresh or cached


def trading_days(limit: int = 800) -> list[str]:
    """最近 N 个交易日（借腾讯日K 的 510300 日历），升序。"""
    payload = get_json(
        _TENCENT_KLINE,
        params={"param": f"{_CALENDAR_PROXY},day,,,{int(max(20, min(limit, 1000)))}"},
        timeout=15,
        retries=2,
    )
    node = ((payload or {}).get("data") or {}).get(_CALENDAR_PROXY) or {}
    rows = node.get("qfqday") or node.get("day") or []
    out: list[str] = []
    for row in rows:
        if isinstance(row, (list, tuple)) and row:
            out.append(str(row[0])[:10])
    return out


def load_many(codes: list[str], dates: list[str] | None = None) -> dict[str, dict[str, float]]:
    """批量读取多只 ETF 的每日份额（份）；沪市按日文件一次扫描复用。"""
    clean = [str(c).strip() for c in codes if str(c or "").strip()]
    out: dict[str, dict[str, float]] = {c: {} for c in clean}
    if not clean:
        return out
    want_days = (
        sorted({str(d)[:10] for d in dates if str(d or "").strip()})
        if dates is not None
        else None
    )

    sh_codes = [c for c in clean if market_of(c) == "sh"]
    if sh_codes:
        if want_days is None:
            days = sorted(p.stem for p in _SSE_DIR.glob("*.json")) if _SSE_DIR.exists() else []
        else:
            days = want_days
        wanted = set(sh_codes)
        for day in days:
            day_map = _load_sse_day(day)
            if not day_map:
                continue
            for code in wanted:
                value = day_map.get(code)
                if value is not None:
                    out[code][day] = value

    for code in clean:
        if market_of(code) != "sz":
            continue
        cached = _load_szse(code)["days"]
        if want_days is None:
            out[code] = dict(cached)
        else:
            for day in want_days:
                if day in cached:
                    out[code][day] = cached[day]
    return out


def ensure_many(
    codes: list[str],
    dates: list[str],
    budget: int = _DEFAULT_BUDGET,
) -> dict[str, dict[str, float]]:
    """批量读取并补抓多只 ETF 的每日份额；缺失日期优先补最近的部分。"""
    want = sorted({str(d)[:10] for d in dates if str(d or "").strip()})
    if not want:
        return {}
    clean = [str(c).strip() for c in codes if str(c or "").strip()]
    if not clean:
        return {}

    cached = load_many(clean, want)
    take = max(1, int(budget))

    sh_codes = [c for c in clean if market_of(c) == "sh"]
    if sh_codes:
        missing = [d for d in want if any(d not in cached.get(c, {}) for c in sh_codes)]
        if missing:
            sync_sse(missing[-take:])

    for code in clean:
        if market_of(code) != "sz":
            continue
        have = cached.get(code, {})
        missing = [d for d in want if d not in have]
        if missing:
            todo = missing[-take:]
            sync_szse(code, todo[0], todo[-1], force=True)

    return load_many(clean, want)


def clear_recent_cache() -> None:
    """清空最近交易日份额的进程内缓存，供强制刷新使用。"""
    global _recent_cache
    with _recent_lock:
        _recent_cache = None


def ensure_recent(n: int = 2) -> tuple[list[str], dict[str, dict[str, float]]]:
    """确保清单内全部 ETF 最近 ``n`` 个已披露交易日的份额。

    返回 ``(交易日列表, {代码: {日期: 份额(份)}})``；两交易所均不可用时日期列表为空。
    结果在内存中缓存 60 秒，避免同一轮刷新里反复请求交易所/交易日历。
    """
    global _recent_cache
    now = time.time()
    with _recent_lock:
        cached_recent = _recent_cache
    if cached_recent and now - cached_recent[0] < _RECENT_TTL:
        days_cached, map_cached = cached_recent[1], cached_recent[2]
        days_slice = days_cached[-max(1, n):]
        return list(days_slice), {
            code: {d: values[d] for d in days_slice if d in values}
            for code, values in map_cached.items()
        }

    cal = trading_days(max(20, n + 20))
    if not cal:
        return [], {}

    latest = sync_sse_latest()
    cached_days = sorted(p.stem for p in _SSE_DIR.glob("*.json")) if _SSE_DIR.exists() else []
    cal_set = set(cal)
    known = [d for d in cached_days if d in cal_set]
    if latest:
        known.append(latest)
    if not known:
        return [], {}
    latest_day = max(known)

    days = [d for d in cal if d <= latest_day][-max(1, n):]
    if not days:
        return [], {}

    codes = universe_codes()
    series = ensure_many(codes, days, budget=max(len(days), 10))
    out = {code: values for code, values in series.items() if values}
    with _recent_lock:
        _recent_cache = (now, list(days), out)
    return list(days), out


def sync_all(days: int = 800) -> dict[str, Any]:
    """回填监控清单内全部 ETF 的交易所每日份额（默认最近 800 个交易日）。"""
    days = max(20, min(int(days), 1000))
    dates = trading_days(days)
    if not dates:
        raise RuntimeError("无法获取交易日历（腾讯日K 510300）")

    sh_codes = universe_codes("sh")
    sz_codes = universe_codes("sz")

    sh_stats = sync_sse(dates) if sh_codes else {"requested": 0, "fetched": 0, "failed": 0, "cached": 0}

    sz_stats: dict[str, dict[str, int]] = {}

    def _one_sz(code: str) -> tuple[str, dict[str, int]]:
        try:
            return code, sync_szse(code, dates[0], dates[-1])
        except Exception:  # noqa: BLE001
            return code, {"fetched": 0, "added": 0, "failed": 1}

    with ThreadPoolExecutor(max_workers=max(1, min(4, len(sz_codes) or 1))) as pool:
        for code, st in pool.map(_one_sz, sz_codes):
            sz_stats[code] = st

    latest = sync_sse_latest()
    return {
        "days": len(dates),
        "start": dates[0],
        "end": dates[-1],
        "sse": sh_stats,
        "szse": sz_stats,
        "sse_latest": latest,
    }
