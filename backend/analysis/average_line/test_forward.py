"""均线减速贴线事后涨跌纯函数单测。"""

from __future__ import annotations

import unittest

from analysis.average_line.forward import find_hold_span, forward_gains_after_signal
from analysis.average_line.signals import SIGNAL_TOUCH


def _row(
    date: str,
    *,
    close: float,
    slope: float,
    accel: float,
    diff: float,
    period: int = 5,
) -> dict:
    return {
        "date": date,
        "close": close,
        f"ma{period}": close - diff,
        f"slope_{period}": slope,
        f"accel_{period}": accel,
        f"diff_{period}": diff,
    }


class ForwardGainsTests(unittest.TestCase):
    def test_touch_hold_until_slope_nonneg(self) -> None:
        # 信号日收 10；随后涨到 12；斜率转正日收 11
        items = [
            _row("2026-01-01", close=10.5, slope=-0.02, accel=-0.01, diff=-0.2),
            _row("2026-01-02", close=10.0, slope=-0.01, accel=0.0, diff=-0.05),
            _row("2026-01-03", close=11.0, slope=-0.005, accel=0.005, diff=-0.02),
            _row("2026-01-04", close=12.0, slope=-0.001, accel=0.004, diff=-0.01),
            _row("2026-01-05", close=11.0, slope=0.001, accel=0.002, diff=0.05),
        ]
        gain = forward_gains_after_signal(
            items,
            signal_date="2026-01-02",
            is_near=False,
            slope_period=5,
        )
        self.assertTrue(gain["valid"])
        self.assertAlmostEqual(float(gain["base_close"]), 10.0, places=4)
        self.assertEqual(gain["end_source"], "break")
        self.assertEqual(gain["break_date"], "2026-01-05")
        self.assertAlmostEqual(float(gain["max_close_gain"]), 0.2, places=4)

    def test_near_invalid_without_touch(self) -> None:
        items = [
            _row("2026-01-01", close=10.0, slope=-0.02, accel=-0.01, diff=-0.5),
            _row("2026-01-02", close=9.8, slope=-0.015, accel=-0.005, diff=-0.4),
            _row("2026-01-03", close=9.7, slope=-0.01, accel=0.005, diff=-0.3),
            _row("2026-01-04", close=9.6, slope=0.001, accel=0.011, diff=-0.2),
        ]
        gain = forward_gains_after_signal(
            items,
            signal_date="2026-01-02",
            is_near=True,
            slope_period=5,
        )
        self.assertFalse(gain["valid"])
        self.assertIs(gain["near_ok"], False)
        self.assertTrue(gain["judgment_failed"])

    def test_find_hold_span_near_upgrade(self) -> None:
        # 构造：先 near 条件不足，后一日进入 touch
        items = [
            _row("2026-01-01", close=10.0, slope=-0.02, accel=-0.002, diff=-0.3),
            _row("2026-01-02", close=10.0, slope=-0.015, accel=-0.0005, diff=-0.15),
            _row("2026-01-03", close=10.0, slope=-0.01, accel=0.0, diff=-0.05),
            _row("2026-01-04", close=10.5, slope=0.001, accel=0.011, diff=0.1),
        ]
        # 确认第 3 日可被判为 touch（双到位）
        from analysis.average_line.signals import classify_ma_decel_touch

        cross = classify_ma_decel_touch(items[:3], slope_period=5)
        self.assertEqual(cross.get("primary"), SIGNAL_TOUCH)

        span = find_hold_span(
            items,
            1,
            slope_period=5,
            is_near=True,
        )
        self.assertTrue(span["found"])
        self.assertTrue(span["near_ok"])
        self.assertEqual(span["beg_idx"], 2)
        self.assertEqual(span["break_date"], "2026-01-04")


if __name__ == "__main__":
    unittest.main()
