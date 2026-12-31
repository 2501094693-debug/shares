"""指标日线共享取数：一次 fetch_kline 供多个指标接口复用。

仅接管「日线 + 带 beg + 大 limit」的指标区间查询；分钟线、force、只看最近的
行情查询以及只传 end 的翻页查询仍直接走 ``company.line.fetcher.fetch_kline``。

快照按 ``(code, adjust)`` 缓存，TTL 内所有指标按需切片复用；并发请求同一 key
时只有第一个真正取数（single-flight），后到的等待后直接读快照。
"""

from __future__ import annotations

import re
import threading
import time
from datetime import datetime, timedelta
from typing import Any

from core.codes import normalize_code

# 与前端盘中 K 线刷新间隔（30s）保持同量级，同时足够覆盖同一次页面加载的并发指标请求。
_SNAPSHOT_TTL_SEC = 15.0
# 首次取数多向前取一段，覆盖 MACD/KDJ/SAR/结论等不同暖机长度，避免每个指标各自向前补数。
_SHARED_PREFETCH_DAYS = 2000
_MAX_SNAPSHOTS = 128
_PRUNE_AGE_SEC = 600.0

_snapshot_guard = threading.Lock()
_snapshots: dict[tuple[str, str], dict[str, Any]] = {}
_key_locks: dict[tuple[str, str], threading.Lock] = {}


def _norm_ymd(value: str) -> str:
    digits = re.sub(r"\D", "", str(value or ""))[:8]
    if len(digits) < 8:
        return ""
    try:
        return datetime.strptime(digits[:8], "%Y%m%d").strftime("%Y-%m-%d")
    except ValueError:
        return ""


def _compact(iso: str) -> str:
    return iso.replace("-", "")


def _bar_date(bar: dict[str, Any]) -> str:
    return str(bar.get("time") or bar.get("date") or "")[:10]


def _key_lock(key: tuple[str, str]) -> threading.Lock:
    with _snapshot_guard:
        lock = _key_locks.get(key)
        if lock is None:
            lock = threading.Lock()
            _key_locks[key] = lock
        return lock


def _snapshot_covers(snap: dict[str, Any], beg_iso: str, end_iso: str) -> bool:
    cover_start = str(snap.get("cover_start") or "")
    cover_end = str(snap.get("cover_end") or "")
    return bool(cover_start) and cover_start <= beg_iso and cover_end >= end_iso and cover_start <= end_iso


def _fresh_snapshot(key: tuple[str, str], now: float) -> dict[str, Any] | None:
    with _snapshot_guard:
        snap = _snapshots.get(key)
        if snap is None:
            return None
        if now - float(snap.get("updated_at") or 0.0) >= _SNAPSHOT_TTL_SEC:
            return None
        return snap


def _prune_locked(now: float) -> None:
    stale = [
        key
        for key, snap in _snapshots.items()
        if now - float(snap.get("updated_at") or 0.0) > _PRUNE_AGE_SEC
    ]
    for key in stale:
        _snapshots.pop(key, None)
    if len(_snapshots) <= _MAX_SNAPSHOTS:
        return
    overflow = len(_snapshots) - _MAX_SNAPSHOTS
    oldest = sorted(
        _snapshots.items(),
        key=lambda item: float((item[1] or {}).get("updated_at") or 0.0),
    )[:overflow]
    for key, _ in oldest:
        _snapshots.pop(key, None)


def _load_snapshot(
    norm: str,
    key: tuple[str, str],
    *,
    beg_iso: str,
    end_iso: str,
    adjust: Any,
) -> dict[str, Any]:
    from company.line.fetcher import fetch_kline

    now = time.time()
    snap = _fresh_snapshot(key, now)
    if snap is not None and _snapshot_covers(snap, beg_iso, end_iso):
        return snap

    with _key_lock(key):
        snap = _fresh_snapshot(key, time.time())
        if snap is not None and _snapshot_covers(snap, beg_iso, end_iso):
            return snap

        try:
            end_dt = datetime.strptime(end_iso, "%Y-%m-%d")
        except ValueError:
            end_dt = datetime.now()
        prefetch_floor = (end_dt - timedelta(days=_SHARED_PREFETCH_DAYS)).strftime("%Y-%m-%d")
        fetch_start = min(beg_iso, prefetch_floor)
        pack = fetch_kline(
            norm,
            period="day",
            adjust=adjust,
            beg=_compact(fetch_start),
            end=_compact(end_iso),
            limit=10000,
        )
        items = sorted(list(pack.get("items") or []), key=_bar_date)
        snap = {
            "items": items,
            "cover_start": fetch_start,
            "cover_end": end_iso,
            "name": str(pack.get("name") or ""),
            "source": str(pack.get("source") or ""),
            "full_history": bool(pack.get("full_history")),
            "updated_at": time.time(),
        }
        with _snapshot_guard:
            _snapshots[key] = snap
            _prune_locked(snap["updated_at"])
        return snap


def fetch_kline_shared(
    code: str,
    *,
    period: str = "day",
    adjust: str | int = "qfq",
    limit: int = 320,
    beg: str = "",
    end: str = "",
    force: bool = False,
) -> dict[str, Any]:
    """与 ``fetch_kline`` 同签名；指标日线区间查询走共享快照。"""
    from company.line.fetcher import fetch_kline

    period_key = str(period or "day").strip().lower()
    try:
        cap = int(limit or 0)
    except (TypeError, ValueError):
        cap = 0
    beg_iso = _norm_ymd(beg)
    end_iso = _norm_ymd(end) or datetime.now().strftime("%Y-%m-%d")

    def _direct() -> dict[str, Any]:
        return fetch_kline(
            code,
            period=period,
            adjust=adjust,
            limit=limit,
            beg=beg,
            end=end,
            force=force,
        )

    if force or period_key != "day" or not beg_iso or cap < 1000 or beg_iso > end_iso:
        return _direct()

    norm = normalize_code(code)
    if not norm:
        return _direct()

    adjust_key = str(adjust if adjust is not None else "qfq").strip().lower()
    key = (norm, adjust_key)
    snap = _load_snapshot(norm, key, beg_iso=beg_iso, end_iso=end_iso, adjust=adjust)

    items = [
        bar
        for bar in (snap.get("items") or [])
        if (date := _bar_date(bar)) and date <= end_iso
    ]
    if cap > 0 and len(items) > cap:
        items = items[-cap:]
    return {
        "code": norm,
        "name": str(snap.get("name") or ""),
        "period": "day",
        "adjust": adjust_key,
        "pre_price": None,
        "source": str(snap.get("source") or ""),
        "count": len(items),
        "items": items,
        "full_history": bool(snap.get("full_history")),
    }
