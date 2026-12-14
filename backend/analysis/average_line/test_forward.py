"""均线信号事后涨跌纯函数单测。"""

from __future__ import annotations

import unittest

from analysis.average_line.forward import forward_gains_after_signal


def _row(date: str, *, close: float, slope: float = -0.01) -> dict:
    return {
        "date": date,
        "close": close,
        "slope_5": slope,
        "ma5": close,
        "diff_5": 0.0,
    }


class ForwardGainsTests(unittest.TestCase):
    def test_hold_to_series_end(self) -> None:
        items = [
            _row("2026-01-01", close=10.5),
            _row("2026-01-02", close=10.0),
            _row("2026-01-03", close=11.0),
            _row("2026-01-04", close=12.0),
            _row("2026-01-05", close=11.0, slope=0.001),
        ]
        gain = forward_gains_after_signal(items, signal_date="2026-01-02")
        self.assertTrue(gain["valid"])
        self.assertAlmostEqual(float(gain["base_close"]), 10.0, places=4)
        self.assertEqual(gain["end_source"], "latest")
        self.assertEqual(gain["end_date"], "2026-01-05")
        self.assertTrue(gain["open_ended"])
        self.assertAlmostEqual(float(gain["end_close_gain"]), 0.1, places=4)
        self.assertAlmostEqual(float(gain["max_close_gain"]), 0.2, places=4)

    def test_missing_signal_date(self) -> None:
        items = [
            _row("2026-01-01", close=10.0),
            _row("2026-01-02", close=10.5),
        ]
        gain = forward_gains_after_signal(items, signal_date="2026-01-09")
        self.assertFalse(gain["valid"])
        self.assertIsNone(gain["end_close_gain"])

    def test_zero_base_invalid(self) -> None:
        items = [
            _row("2026-01-01", close=0.0),
            _row("2026-01-02", close=1.0),
        ]
        gain = forward_gains_after_signal(items, signal_date="2026-01-01")
        self.assertFalse(gain["valid"])


if __name__ == "__main__":
    unittest.main()
