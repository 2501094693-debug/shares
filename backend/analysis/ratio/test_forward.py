"""异常日后涨跌纯函数单测（无网络）。"""

from __future__ import annotations

import unittest

from analysis.ratio.forward import (
    forward_gains_after_signal,
    gain_fields,
    normalize_forward_bars,
)


def _bar(date: str, close: float) -> dict:
    return {
        "date": date,
        "open": close,
        "high": close,
        "low": close,
        "close": close,
        "volume": 100.0,
    }


class NormalizeForwardBarsTests(unittest.TestCase):
    def test_zero_and_none_mean_latest(self) -> None:
        self.assertIsNone(normalize_forward_bars(None))
        self.assertIsNone(normalize_forward_bars(0))
        self.assertIsNone(normalize_forward_bars(-1))
        self.assertEqual(normalize_forward_bars(60), 60)


class ForwardGainsTests(unittest.TestCase):
    def test_default_to_latest(self) -> None:
        bars = [
            _bar("2026-01-08", 9.0),
            _bar("2026-01-09", 10.0),  # signal
            _bar("2026-01-10", 11.0),
            _bar("2026-01-13", 9.5),
            _bar("2026-01-14", 12.0),
        ]
        out = forward_gains_after_signal(bars, signal_date="2026-01-09")
        self.assertTrue(out["valid"])
        self.assertTrue(out["open_ended"])
        self.assertEqual(out["end_source"], "latest")
        self.assertEqual(out["end_date"], "2026-01-14")
        self.assertEqual(out["hold_days"], 4)
        self.assertAlmostEqual(out["max_close_gain"], 0.2, places=6)  # 12/10-1
        self.assertEqual(out["max_close_date"], "2026-01-14")
        self.assertAlmostEqual(out["max_close_drop"], -0.05, places=6)
        self.assertAlmostEqual(out["end_close_gain"], 0.2, places=6)
        self.assertEqual(out["asof_end_date"], "2026-01-14")
        self.assertAlmostEqual(out["asof_max_close_gain"], 0.2, places=6)

    def test_horizon_max_gain_and_drop(self) -> None:
        bars = [
            _bar("2026-01-08", 9.0),
            _bar("2026-01-09", 10.0),  # signal
            _bar("2026-01-10", 11.0),
            _bar("2026-01-13", 9.5),
            _bar("2026-01-14", 12.0),  # beyond horizon=3
        ]
        out = forward_gains_after_signal(
            bars, signal_date="2026-01-09", forward_bars=3
        )
        self.assertTrue(out["valid"])
        self.assertFalse(out["open_ended"])
        self.assertEqual(out["end_source"], "horizon")
        self.assertEqual(out["end_date"], "2026-01-13")
        self.assertEqual(out["hold_days"], 3)
        self.assertAlmostEqual(out["max_close_gain"], 0.1, places=6)  # 11/10-1
        self.assertEqual(out["max_close_date"], "2026-01-10")
        self.assertAlmostEqual(out["max_close_drop"], -0.05, places=6)  # 9.5/10-1
        self.assertAlmostEqual(out["end_close_gain"], -0.05, places=6)
        # asof 不受 horizon 截断
        self.assertEqual(out["asof_end_date"], "2026-01-14")
        self.assertAlmostEqual(out["asof_max_close_gain"], 0.2, places=6)

    def test_open_ended_when_horizon_exceeds_data(self) -> None:
        bars = [
            _bar("2026-01-09", 10.0),
            _bar("2026-01-10", 10.5),
            _bar("2026-01-13", 11.0),
        ]
        out = forward_gains_after_signal(
            bars, signal_date="2026-01-09", forward_bars=60
        )
        self.assertTrue(out["valid"])
        self.assertTrue(out["open_ended"])
        self.assertEqual(out["end_source"], "latest")
        self.assertEqual(out["end_date"], "2026-01-13")
        self.assertAlmostEqual(out["max_close_gain"], 0.1, places=6)
        self.assertAlmostEqual(out["end_close_gain"], 0.1, places=6)

    def test_missing_signal_day(self) -> None:
        out = forward_gains_after_signal(
            [_bar("2026-01-10", 10.0)],
            signal_date="2026-01-09",
            forward_bars=5,
        )
        self.assertFalse(out["valid"])
        self.assertIsNone(out["max_close_gain"])

    def test_gain_fields_flatten(self) -> None:
        bars = [
            _bar("2026-01-09", 10.0),
            _bar("2026-01-10", 11.0),
        ]
        flat = gain_fields(
            forward_gains_after_signal(bars, signal_date="2026-01-09")
        )
        self.assertTrue(flat["valid"])
        self.assertAlmostEqual(flat["max_close_gain"], 0.1, places=6)
        self.assertEqual(flat["hold_days"], 2)
        self.assertEqual(flat["end_source"], "latest")


if __name__ == "__main__":
    unittest.main()
