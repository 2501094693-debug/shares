"""全市场前低/前高贴近：后台任务 + 按参数落盘。"""

from __future__ import annotations

import threading
import time
from typing import Any

from analysis.lowest.config import (
    CACHE_TAG,
    DEFAULT_ADJUST,
    DEFAULT_GATE_SERIES,
    DEFAULT_LAYERS,
    DEFAULT_LOOKBACK_BARS,
    DEFAULT_MIN_PRIOR_SESSIONS,
    DEFAULT_SERIES,
    DEFAULT_SIDE,
    DEFAULT_SMOOTH,
    DEFAULT_THRESHOLD,
    DEFAULT_USE_GATE,
    DEFAULT_WORKERS,
)
from analysis.lowest.screen import screen_near_extrema
from analysis.persist import KIND_LOWEST, JobSlot, is_fresh, load_disk, save_disk
from company.analysis.line.indicator.volatility.undulate.service import _iso


class LowestScreenService:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._slots: dict[str, JobSlot] = {}

    @staticmethod
    def _make_key(
        *,
        start: str,
        end: str,
        threshold: float,
        layers: int,
        smooth: int,
        series: str,
        lookback_bars: int,
        side: str,
        adjust: str,
        use_gate: bool,
        min_prior_sessions: int,
        gate_series: str,
    ) -> str:
        thr_s = f"{float(threshold):.4g}".replace(".", "p")
        end_s = str(end or "").strip() or "latest"
        gate_s = "g1" if use_gate else "g0"
        return (
            f"b{start}_e{end_s}_t{thr_s}_l{int(layers)}_s{int(smooth)}"
            f"_ser{series}_lb{int(lookback_bars)}_side{side}"
            f"_a{adjust}_{gate_s}_ms{int(min_prior_sessions)}"
            f"_gs{gate_series}_{CACHE_TAG}"
        )

    def _progress(self, raw: dict[str, Any] | None) -> dict[str, int]:
        data = raw or {}
        return {
            "done": int(data.get("analyzed_count") or 0),
            "total": int(data.get("candidate_count") or 0),
        }

    def _snapshot(self, slot: JobSlot) -> dict[str, Any]:
        elapsed = 0.0
        if slot.started_at:
            end = slot.finished_at or time.time()
            elapsed = round(end - slot.started_at, 1)

        payload: dict[str, Any] = {
            "status": slot.status,
            "elapsed_sec": elapsed,
        }
        if slot.status == "error":
            payload["error"] = slot.error or "分析失败"
            return payload

        if slot.result is not None and slot.status in ("running", "done"):
            payload["data"] = slot.result
            payload["progress"] = self._progress(slot.result)

        if slot.status == "running":
            progress = payload.get("progress") or {"done": 0, "total": 0}
            done = progress.get("done") or 0
            total = progress.get("total") or 0
            if total:
                hit_n = int((slot.result or {}).get("hit_count") or 0)
                payload["message"] = f"已分析 {done}/{total}，命中 {hit_n}"
            else:
                payload["message"] = "正在加载股票索引…"
        return payload

    def run_or_poll(
        self,
        *,
        start: str,
        end: str = "",
        threshold: float = DEFAULT_THRESHOLD,
        layers: int = DEFAULT_LAYERS,
        smooth: int = DEFAULT_SMOOTH,
        series: str = DEFAULT_SERIES,
        lookback_bars: int = DEFAULT_LOOKBACK_BARS,
        side: str = DEFAULT_SIDE,
        adjust: str = DEFAULT_ADJUST,
        force: bool = False,
        workers: int = DEFAULT_WORKERS,
        use_gate: bool = DEFAULT_USE_GATE,
        min_prior_sessions: int = DEFAULT_MIN_PRIOR_SESSIONS,
        gate_series: str = DEFAULT_GATE_SERIES,
    ) -> dict[str, Any]:
        start_key = _iso(start)
        end_key = _iso(end) if str(end or "").strip() else ""
        key = self._make_key(
            start=start_key,
            end=end_key,
            threshold=threshold,
            layers=layers,
            smooth=smooth,
            series=series,
            lookback_bars=lookback_bars,
            side=side,
            adjust=adjust,
            use_gate=use_gate,
            min_prior_sessions=min_prior_sessions,
            gate_series=gate_series,
        )

        with self._lock:
            slot = self._slots.get(key)
            if slot and slot.status == "running" and slot.run_id:
                return self._snapshot(slot)
            if (
                not force
                and slot
                and slot.status == "done"
                and slot.result is not None
                and is_fresh(slot.finished_at)
            ):
                return self._snapshot(slot)
            need_disk = slot is None or slot.result is None

        packed = load_disk(KIND_LOWEST, key) if need_disk else None

        with self._lock:
            slot = self._slots.get(key) or JobSlot()
            if slot.status == "running" and slot.run_id:
                return self._snapshot(slot)
            if packed and slot.result is None:
                cached_at, data = packed
                slot.result = data
                slot.finished_at = cached_at
                slot.started_at = cached_at
                slot.status = "done"
            if (
                not force
                and slot.status == "done"
                and slot.result is not None
                and is_fresh(slot.finished_at)
            ):
                self._slots[key] = slot
                return self._snapshot(slot)

            slot.run_id += 1
            run_id = slot.run_id
            slot.status = "running"
            slot.error = None
            slot.started_at = time.time()
            slot.finished_at = 0.0
            self._slots[key] = slot

        thread = threading.Thread(
            target=self._worker,
            args=(
                key,
                start_key,
                end_key,
                threshold,
                layers,
                smooth,
                series,
                lookback_bars,
                side,
                adjust,
                workers,
                use_gate,
                min_prior_sessions,
                gate_series,
                run_id,
            ),
            daemon=True,
            name="lowest-near-extrema-screen",
        )
        thread.start()
        with self._lock:
            return self._snapshot(self._slots[key])

    def _worker(
        self,
        key: str,
        start: str,
        end: str,
        threshold: float,
        layers: int,
        smooth: int,
        series: str,
        lookback_bars: int,
        side: str,
        adjust: str,
        workers: int,
        use_gate: bool,
        min_prior_sessions: int,
        gate_series: str,
        run_id: int,
    ) -> None:
        def on_update(payload: dict[str, Any]) -> None:
            with self._lock:
                slot = self._slots.get(key)
                if not slot or slot.run_id != run_id:
                    return
                slot.result = payload

        try:
            result = screen_near_extrema(
                start=start,
                end=end,
                threshold=threshold,
                layers=layers,
                smooth=smooth,
                series=series,
                lookback_bars=lookback_bars,
                side=side,
                adjust=adjust,
                workers=workers,
                use_gate=use_gate,
                min_prior_sessions=min_prior_sessions,
                gate_series=gate_series,
                on_update=on_update,
            )
            with self._lock:
                slot = self._slots.get(key)
                if not slot or slot.run_id != run_id:
                    return
                slot.result = result
                slot.status = "done"
                slot.finished_at = time.time()
            save_disk(KIND_LOWEST, key, result)
        except Exception as exc:  # noqa: BLE001
            with self._lock:
                slot = self._slots.get(key)
                if not slot or slot.run_id != run_id:
                    return
                slot.status = "error"
                slot.error = str(exc)
                slot.finished_at = time.time()


service = LowestScreenService()
