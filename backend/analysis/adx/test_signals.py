"""ADX DI 交叉 / 即将交叉纯函数单测。"""

from __future__ import annotations

import unittest

from analysis.adx.signals import (
    SIGNAL_LONG_CROSS,
    SIGNAL_LONG_NEAR,
    SIGNAL_SHORT_CROSS,
    SIGNAL_SHORT_NEAR,
    classify_adx_signal,
    gap_velocity,
    relative_gap,
)


def _row(
    date: str,
    *,
    plus_di: float,
    minus_di: float,
    adx: float,
    dx: float | None = None,
) -> dict:
    return {
        "date": date,
        "plus_di": plus_di,
        "minus_di": minus_di,
        "adx": adx,
        "dx": dx if dx is not None else abs(plus_di - minus_di),
    }


class RelativeGapTests(unittest.TestCase):
    def test_basic(self) -> None:
        self.assertAlmostEqual(relative_gap(2.0, 20.0), 0.10, places=6)


class GapVelocityTests(unittest.TestCase):
    def test_velocity(self) -> None:
        gap_t, gap_prev, velocity = gap_velocity(0.5, 2.0)
        self.assertAlmostEqual(gap_t, 0.5, places=6)
        self.assertAlmostEqual(gap_prev, 2.0, places=6)
        self.assertAlmostEqual(velocity, 1.5, places=6)


class ClassifyAdxSignalTests(unittest.TestCase):
    def test_long_cross_confirmed(self) -> None:
        items = [
            _row("2026-01-08", plus_di=18.0, minus_di=22.0, adx=24.0),
            _row("2026-01-09", plus_di=23.0, minus_di=20.0, adx=26.0),
        ]
        out = classify_adx_signal(items, require_confirm=True, adx_threshold=25.0)
        self.assertTrue(out["matched"])
        self.assertEqual(out["primary"], SIGNAL_LONG_CROSS)
        self.assertTrue(out["bullish"])
        self.assertTrue(out["confirmed"])
        self.assertTrue(out["strong"])
        self.assertTrue(out["adx_rising"])

    def test_long_cross_rejected_without_confirm(self) -> None:
        # 交叉成立，但 ADX 下行且低于阈值 → 默认 require_confirm 时不入选
        items = [
            _row("2026-01-08", plus_di=18.0, minus_di=22.0, adx=22.0),
            _row("2026-01-09", plus_di=23.0, minus_di=20.0, adx=20.0),
        ]
        out = classify_adx_signal(items, require_confirm=True, adx_threshold=25.0)
        self.assertFalse(out["matched"])
        self.assertFalse(out["confirmed"])

        out2 = classify_adx_signal(items, require_confirm=False, adx_threshold=25.0)
        self.assertTrue(out2["matched"])
        self.assertEqual(out2["primary"], SIGNAL_LONG_CROSS)

    def test_short_cross(self) -> None:
        items = [
            _row("2026-01-08", plus_di=25.0, minus_di=18.0, adx=28.0),
            _row("2026-01-09", plus_di=19.0, minus_di=24.0, adx=30.0),
        ]
        out = classify_adx_signal(items)
        self.assertTrue(out["matched"])
        self.assertEqual(out["primary"], SIGNAL_SHORT_CROSS)
        self.assertFalse(out["bullish"])

    def test_long_near(self) -> None:
        # −DI 仍高：缺口 4 → 1，速度外推与相对缺口均可
        items = [
            _row("2026-01-08", plus_di=16.0, minus_di=20.0, adx=18.0),
            _row("2026-01-09", plus_di=19.0, minus_di=20.0, adx=19.0),
        ]
        out = classify_adx_signal(items, near_ratio=0.10, require_confirm=True)
        self.assertTrue(out["matched"])
        self.assertEqual(out["primary"], SIGNAL_LONG_NEAR)
        self.assertTrue(out["bullish"])
        self.assertTrue(out["gap_narrowing"])
        self.assertTrue(out["near_by_prediction"])

    def test_short_near(self) -> None:
        items = [
            _row("2026-01-08", plus_di=20.0, minus_di=16.0, adx=18.0),
            _row("2026-01-09", plus_di=20.0, minus_di=19.0, adx=19.0),
        ]
        out = classify_adx_signal(items, near_ratio=0.10)
        self.assertTrue(out["matched"])
        self.assertEqual(out["primary"], SIGNAL_SHORT_NEAR)
        self.assertFalse(out["bullish"])

    def test_near_rejected_when_gap_wide(self) -> None:
        items = [
            _row("2026-01-08", plus_di=10.0, minus_di=20.0, adx=15.0),
            _row("2026-01-09", plus_di=12.0, minus_di=20.0, adx=16.0),
        ]
        out = classify_adx_signal(items, near_ratio=0.05)
        self.assertFalse(out["matched"])
        self.assertFalse(out["near_by_relative_gap"])

    def test_near_rejected_when_widening(self) -> None:
        items = [
            _row("2026-01-08", plus_di=19.0, minus_di=20.0, adx=15.0),
            _row("2026-01-09", plus_di=17.0, minus_di=20.0, adx=16.0),
        ]
        out = classify_adx_signal(items, near_ratio=0.20)
        self.assertFalse(out["matched"])
        self.assertFalse(out["gap_narrowing"])

    def test_need_two_bars(self) -> None:
        out = classify_adx_signal(
            [_row("2026-01-09", plus_di=20.0, minus_di=18.0, adx=25.0)]
        )
        self.assertFalse(out["matched"])


if __name__ == "__main__":
    unittest.main()
