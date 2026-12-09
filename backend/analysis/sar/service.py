"""全市场 SAR 稳定区间筛选：后台任务 + 按参数落盘。"""

from __future__ import annotations

import copy
import threading
import time
from typing import Any

from analysis.persist import KIND_SAR, JobSlot, is_fresh, load_disk, save_disk
from analysis.sar.config import (
    CACHE_TAG,
    DEFAULT_ACCELERATION,
    DEFAULT_ADJUST,
    DEFAULT_BAND,
    DEFAULT_FACTOR,
    DEFAULT_INDEX,
    DEFAULT_LOOKBACK_DAYS,
    DEFAULT_MAXIMUM,
    DEFAULT_NEAR_RATIO,
    DEFAULT_SIGNAL_TYPE,
    DEFAULT_W_DIV,
    DEFAULT_W_PRIOR,
    DEFAULT_WORKERS,
)
from analysis.sar.screen import screen_sar_stable
from company.analysis.line.indicator.volatility.undulate.service import _iso


class SarStableScreenService:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._slots: dict[str, JobSlot] = {}

    @staticmethod
    def _make_key(
        *,
        band: float,
        index: str,
        factor: str,
        lookback: int,
        end: str,
        adjust: str,
        near_ratio: float,
        acceleration: float,
        maximum: float,
        w_prior: float,
        w_div: float,
        signal_type: str = DEFAULT_SIGNAL_TYPE,
    ) -> str:
        band_s = f"{float(band):.4g}".replace(".", "p")
        near_s = f"{float(near_ratio):.4g}".replace(".", "p")
        af_s = f"{float(acceleration):.4g}".replace(".", "p")
        mx_s = f"{float(maximum):.4g}".replace(".", "p")
        wp = f"{float(w_prior):.2g}".replace(".", "p")
        wd = f"{float(w_div):.2g}".replace(".", "p")
        end_s = str(end or "").strip() or "latest"
        st_s = str(signal_type or "").strip().lower() or DEFAULT_SIGNAL_TYPE
        return (
            f"e{end_s}_b{band_s}_i{index}_f{factor}_l{lookback}_a{adjust}"
            f"_n{near_s}_af{af_s}-{mx_s}_w{wp}-{wd}"
            f"_st{st_s}_{CACHE_TAG}"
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
            data = (
                copy.deepcopy(slot.result)
                if slot.status == "running"
                else slot.result
            )
            payload["data"] = data
            payload["progress"] = self._progress(data)

        if slot.status == "running":
            progress = payload.get("progress") or {"done": 0, "total": 0}
            done = progress.get("done") or 0
            total = progress.get("total") or 0
            if total:
                found = int((payload.get("data") or {}).get("found_count") or 0)
                payload["message"] = f"已分析 {done}/{total}，命中 {found}"
            else:
                payload["message"] = "正在加载股票索引…"
        return payload

    def run_or_poll(
        self,
        *,
        band: float = DEFAULT_BAND,
        index: str = DEFAULT_INDEX,
        factor: str = DEFAULT_FACTOR,
        lookback: int = DEFAULT_LOOKBACK_DAYS,
        end: str = "",
        adjust: str = DEFAULT_ADJUST,
        near_ratio: float = DEFAULT_NEAR_RATIO,
        acceleration: float = DEFAULT_ACCELERATION,
        maximum: float = DEFAULT_MAXIMUM,
        w_prior: float = DEFAULT_W_PRIOR,
        w_div: float = DEFAULT_W_DIV,
        signal_type: str = DEFAULT_SIGNAL_TYPE,
        force: bool = False,
        workers: int = DEFAULT_WORKERS,
    ) -> dict[str, Any]:
        end_key = _iso(end) if str(end or "").strip() else ""
        key = self._make_key(
            band=band,
            index=index,
            factor=factor,
            lookback=lookback,
            end=end_key,
            adjust=adjust,
            near_ratio=near_ratio,
            acceleration=acceleration,
            maximum=maximum,
            w_prior=w_prior,
            w_div=w_div,
            signal_type=signal_type,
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

        packed = load_disk(KIND_SAR, key) if need_disk else None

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
                end_key,
                band,
                index,
                factor,
                lookback,
                adjust,
                near_ratio,
                acceleration,
                maximum,
                w_prior,
                w_div,
                signal_type,
                workers,
                run_id,
            ),
            daemon=True,
            name="sar-stable-screen",
        )
        thread.start()
        with self._lock:
            return self._snapshot(self._slots[key])

    def _worker(
        self,
        key: str,
        end: str,
        band: float,
        index: str,
        factor: str,
        lookback: int,
        adjust: str,
        near_ratio: float,
        acceleration: float,
        maximum: float,
        w_prior: float,
        w_div: float,
        signal_type: str,
        workers: int,
        run_id: int,
    ) -> None:
        def on_update(payload: dict[str, Any]) -> None:
            with self._lock:
                slot = self._slots.get(key)
                if not slot or slot.run_id != run_id:
                    return
                slot.result = payload

        try:
            result = screen_sar_stable(
                band=band,
                index=index,
                factor=factor,
                lookback_days=lookback,
                end=end,
                adjust=adjust,
                near_ratio=near_ratio,
                acceleration=acceleration,
                maximum=maximum,
                w_prior=w_prior,
                w_div=w_div,
                signal_type=signal_type,
                workers=workers,
                on_update=on_update,
            )
            with self._lock:
                slot = self._slots.get(key)
                if not slot or slot.run_id != run_id:
                    return
                slot.result = result
                slot.status = "done"
                slot.finished_at = time.time()
            save_disk(KIND_SAR, key, result)
        except Exception as exc:  # noqa: BLE001
            with self._lock:
                slot = self._slots.get(key)
                if not slot or slot.run_id != run_id:
                    return
                slot.status = "error"
                slot.error = str(exc)
                slot.finished_at = time.time()


service = SarStableScreenService()
