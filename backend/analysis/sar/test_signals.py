"""SAR 翻多 / 即将翻多纯函数单测。"""

from __future__ import annotations

import unittest

from analysis.sar.signals import (
    SIGNAL_LONG_FLIP,
    SIGNAL_LONG_NEAR,
    SIGNAL_SHORT_FLIP,
    SIGNAL_SHORT_NEAR,
    classify_sar_signal,
    gap_velocity,
    relative_gap,
)


def _row(
    date: str,
    *,
    sar: float,
    trend: int,
    high: float,
    low: float,
    close: float | None = None,
    af: float = 0.02,
    reversal: bool = False,
) -> dict:
    mid = close if close is not None else (high + low) / 2.0
    return {
        "date": date,
        "sar": sar,
        "trend": trend,
        "high": high,
        "low": low,
        "close": mid,
        "af": af,
        "ep": high if trend == 1 else low,
        "reversal": reversal,
    }


class RelativeGapTests(unittest.TestCase):
    def test_basic(self) -> None:
        # gap/|sar| = 0.20 / 10 = 0.02
        self.assertAlmostEqual(relative_gap(0.20, 10.0), 0.02, places=6)


class GapVelocityTests(unittest.TestCase):
    def test_velocity(self) -> None:
        gap_t, gap_prev, velocity = gap_velocity(0.05, 0.20)
        self.assertAlmostEqual(gap_t, 0.05, places=6)
        self.assertAlmostEqual(gap_prev, 0.20, places=6)
        self.assertAlmostEqual(velocity, 0.15, places=6)


class ClassifySarSignalTests(unittest.TestCase):
    def test_long_flip(self) -> None:
        items = [
            _row("2026-01-08", sar=10.0, trend=-1, high=9.5, low=9.0),
            _row("2026-01-09", sar=9.2, trend=1, high=10.5, low=9.8, reversal=True),
        ]
        out = classify_sar_signal(items)
        self.assertTrue(out["matched"])
        self.assertEqual(out["primary"], SIGNAL_LONG_FLIP)
        self.assertTrue(out["bullish"])

    def test_short_flip(self) -> None:
        items = [
            _row("2026-01-08", sar=9.0, trend=1, high=10.5, low=9.8),
            _row("2026-01-09", sar=10.2, trend=-1, high=10.0, low=9.0, reversal=True),
        ]
        out = classify_sar_signal(items)
        self.assertTrue(out["matched"])
        self.assertEqual(out["primary"], SIGNAL_SHORT_FLIP)
        self.assertFalse(out["bullish"])

    def test_long_near(self) -> None:
        # 空头：缺口 0.40 → 0.10，速度外推与相对缺口均可
        items = [
            _row("2026-01-08", sar=10.0, trend=-1, high=9.60, low=9.0),
            _row("2026-01-09", sar=10.0, trend=-1, high=9.90, low=9.2),
        ]
        out = classify_sar_signal(items, near_ratio=0.02)
        self.assertTrue(out["matched"])
        self.assertEqual(out["primary"], SIGNAL_LONG_NEAR)
        self.assertTrue(out["gap_narrowing"])
        self.assertTrue(out["near_by_prediction"])
        self.assertTrue(out["near_by_relative_gap"])

    def test_short_near(self) -> None:
        items = [
            _row("2026-01-08", sar=10.0, trend=1, high=11.0, low=10.40),
            _row("2026-01-09", sar=10.0, trend=1, high=10.8, low=10.10),
        ]
        out = classify_sar_signal(items, near_ratio=0.02)
        self.assertTrue(out["matched"])
        self.assertEqual(out["primary"], SIGNAL_SHORT_NEAR)
        self.assertTrue(out["near_by_prediction"])
        self.assertTrue(out["near_by_relative_gap"])

    def test_near_rejected_when_gap_wide(self) -> None:
        # 缺口 0.50 → 0.30：预测下日 0.10，相对缺口 0.03，都不达标
        items = [
            _row("2026-01-08", sar=10.0, trend=-1, high=9.50, low=9.0),
            _row("2026-01-09", sar=10.0, trend=-1, high=9.70, low=9.1),
        ]
        out = classify_sar_signal(items, near_ratio=0.02)
        self.assertFalse(out["matched"])
        self.assertFalse(out["near_by_prediction"])
        self.assertFalse(out["near_by_relative_gap"])

    def test_near_rejected_when_widening(self) -> None:
        items = [
            _row("2026-01-08", sar=10.0, trend=-1, high=9.90, low=9.0),
            _row("2026-01-09", sar=10.0, trend=-1, high=9.80, low=9.0),
        ]
        out = classify_sar_signal(items, near_ratio=0.05)
        self.assertFalse(out["matched"])
        self.assertTrue(out["near_by_relative_gap"])
        self.assertFalse(out["gap_narrowing"])

    def test_near_accepted_by_relative_gap_alone(self) -> None:
        # 缺口 0.11 → 0.10：速度不足以预测翻转，但相对缺口达标
        items = [
            _row("2026-01-08", sar=10.0, trend=-1, high=9.89, low=9.0),
            _row("2026-01-09", sar=10.0, trend=-1, high=9.90, low=9.1),
        ]
        out = classify_sar_signal(items, near_ratio=0.01)
        self.assertTrue(out["matched"])
        self.assertEqual(out["primary"], SIGNAL_LONG_NEAR)
        self.assertFalse(out["near_by_prediction"])
        self.assertTrue(out["near_by_relative_gap"])

    def test_need_two_bars(self) -> None:
        out = classify_sar_signal(
            [_row("2026-01-09", sar=10.0, trend=-1, high=9.9, low=9.0)]
        )
        self.assertFalse(out["matched"])


if __name__ == "__main__":
    unittest.main()
