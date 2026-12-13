"""均线减速贴线 / 即将减速贴线纯函数单测。"""

from __future__ import annotations

import unittest

from analysis.average_line.signals import (
    SIGNAL_NEAR,
    SIGNAL_TOUCH,
    classify_ma_decel_touch,
    gap_velocity,
)


def _row(
    date: str,
    *,
    close: float,
    slope: float,
    accel: float,
    diff: float,
    period: int = 5,
    ma: float | None = None,
) -> dict:
    return {
        "date": date,
        "close": close,
        f"ma{period}": ma if ma is not None else close - diff,
        f"slope_{period}": slope,
        f"accel_{period}": accel,
        f"diff_{period}": diff,
    }


class GapVelocityTests(unittest.TestCase):
    def test_velocity(self) -> None:
        gap_t, gap_prev, velocity = gap_velocity(0.5, 2.0)
        self.assertAlmostEqual(gap_t, 0.5, places=6)
        self.assertAlmostEqual(gap_prev, 2.0, places=6)
        self.assertAlmostEqual(velocity, 1.5, places=6)


class ClassifyMaDecelTouchTests(unittest.TestCase):
    def test_touch_both_ready(self) -> None:
        # |accel| 已 ≤ eps，|diff|/close 已 ≤ 1%，slope<0，accel 抬升
        items = [
            _row(
                "2026-01-08",
                close=10.0,
                slope=-0.002,
                accel=-2e-4,
                diff=-0.20,
            ),
            _row(
                "2026-01-09",
                close=10.0,
                slope=-0.001,
                accel=-5e-5,
                diff=-0.05,
            ),
        ]
        out = classify_ma_decel_touch(items, slope_period=5, accel_eps=1e-4, near_ratio=0.01)
        self.assertTrue(out["matched"])
        self.assertEqual(out["primary"], SIGNAL_TOUCH)
        self.assertTrue(out["dyn_ready"])
        self.assertTrue(out["touch_ready"])

    def test_near_both_approaching(self) -> None:
        # 动能与贴线均未到位，但缺口收窄且外推进阈值
        items = [
            _row(
                "2026-01-08",
                close=10.0,
                slope=-0.003,
                accel=-5e-4,
                diff=-0.40,
            ),
            _row(
                "2026-01-09",
                close=10.0,
                slope=-0.002,
                accel=-2.5e-4,
                diff=-0.20,
            ),
        ]
        out = classify_ma_decel_touch(items, slope_period=5, accel_eps=1e-4, near_ratio=0.01)
        self.assertTrue(out["matched"])
        self.assertEqual(out["primary"], SIGNAL_NEAR)
        self.assertFalse(out["dyn_ready"])
        self.assertFalse(out["touch_ready"])
        self.assertTrue(out["dyn_approaching"])
        self.assertTrue(out["touch_approaching"])

    def test_and_requires_both_sides(self) -> None:
        # 动能到位，贴线仍远且未收窄 → 不入选
        items = [
            _row(
                "2026-01-08",
                close=10.0,
                slope=-0.002,
                accel=-2e-4,
                diff=-0.50,
            ),
            _row(
                "2026-01-09",
                close=10.0,
                slope=-0.001,
                accel=-5e-5,
                diff=-0.55,
            ),
        ]
        out = classify_ma_decel_touch(items, slope_period=5, accel_eps=1e-4, near_ratio=0.01)
        self.assertFalse(out["matched"])
        self.assertTrue(out["dyn_ready"])
        self.assertFalse(out["touch_approaching"])

    def test_slope_non_negative_rejected(self) -> None:
        items = [
            _row("2026-01-08", close=10.0, slope=-0.001, accel=-2e-4, diff=-0.05),
            _row("2026-01-09", close=10.0, slope=0.0001, accel=-5e-5, diff=-0.04),
        ]
        out = classify_ma_decel_touch(items)
        self.assertFalse(out["matched"])

    def test_require_accel_rising(self) -> None:
        # 两侧均已到位，但 accel 恶化（-3e-5 → -8e-5，仍 |accel|≤eps）
        items = [
            _row("2026-01-08", close=10.0, slope=-0.001, accel=-3e-5, diff=-0.05),
            _row("2026-01-09", close=10.0, slope=-0.002, accel=-8e-5, diff=-0.04),
        ]
        out = classify_ma_decel_touch(items, require_accel_rising=True)
        self.assertFalse(out["matched"])
        self.assertFalse(out["accel_rising"])

        out2 = classify_ma_decel_touch(items, require_accel_rising=False)
        self.assertTrue(out2["matched"])
        self.assertEqual(out2["primary"], SIGNAL_TOUCH)

    def test_slope_period_10(self) -> None:
        items = [
            _row(
                "2026-01-08",
                close=10.0,
                slope=-0.002,
                accel=-2e-4,
                diff=-0.20,
                period=10,
            ),
            _row(
                "2026-01-09",
                close=10.0,
                slope=-0.001,
                accel=-5e-5,
                diff=-0.05,
                period=10,
            ),
        ]
        out = classify_ma_decel_touch(items, slope_period=10)
        self.assertTrue(out["matched"])
        self.assertEqual(out["slope_period"], 10)
        self.assertEqual(out["primary"], SIGNAL_TOUCH)


if __name__ == "__main__":
    unittest.main()
