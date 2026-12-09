"""信号后 SAR 趋势持有段涨跌纯函数单测。"""

from __future__ import annotations

import unittest

from analysis.sar.forward import (
    SIDE_LONG,
    SIDE_SHORT,
    forward_gains_after_signal,
)


def _sar(
    date: str,
    *,
    trend: int,
    sar: float,
    high: float,
    low: float,
    close: float,
) -> dict:
    return {
        "date": date,
        "trend": trend,
        "sar": sar,
        "high": high,
        "low": low,
        "close": close,
        "af": 0.02,
        "reversal": False,
    }


class ForwardGainsAfterSignalTests(unittest.TestCase):
    def test_long_flip_until_first_short(self) -> None:
        # 翻多 01-09，01-10 仍多，01-13 翻空 → 截止
        items = [
            _sar("2026-01-08", trend=-1, sar=10.5, high=9.8, low=9.5, close=9.6),
            _sar("2026-01-09", trend=1, sar=9.5, high=10.5, low=9.8, close=10.0),
            _sar("2026-01-10", trend=1, sar=9.6, high=11.2, low=10.0, close=11.0),
            _sar("2026-01-13", trend=-1, sar=11.0, high=10.8, low=10.2, close=10.5),
            _sar("2026-01-14", trend=-1, sar=10.9, high=10.6, low=10.0, close=12.0),
        ]
        out = forward_gains_after_signal(
            items, signal_date="2026-01-09", is_near=False, side=SIDE_LONG
        )
        self.assertTrue(out["valid"])
        self.assertEqual(out["end_date"], "2026-01-13")
        self.assertEqual(out["end_source"], "break")
        self.assertEqual(out["hold_days"], 3)
        self.assertAlmostEqual(out["max_close_gain"], 0.1, places=6)
        self.assertEqual(out["max_close_date"], "2026-01-10")
        self.assertAlmostEqual(out["end_close_gain"], 0.05, places=6)

    def test_open_ended_uses_latest(self) -> None:
        items = [
            _sar("2026-01-09", trend=1, sar=9.5, high=10.5, low=9.8, close=10.0),
            _sar("2026-01-10", trend=1, sar=9.6, high=10.8, low=10.0, close=10.5),
            _sar("2026-01-13", trend=1, sar=9.7, high=11.2, low=10.4, close=11.0),
        ]
        out = forward_gains_after_signal(
            items, signal_date="2026-01-09", is_near=False, side=SIDE_LONG
        )
        self.assertTrue(out["valid"])
        self.assertTrue(out["open_ended"])
        self.assertEqual(out["end_source"], "latest")
        self.assertEqual(out["end_date"], "2026-01-13")
        self.assertAlmostEqual(out["max_close_gain"], 0.1, places=6)

    def test_near_ok_then_break(self) -> None:
        # 即将：01-09 仍空头逼近；01-10 翻多；01-13 翻空
        items = [
            _sar("2026-01-08", trend=-1, sar=10.5, high=9.5, low=9.2, close=9.4),
            _sar("2026-01-09", trend=-1, sar=10.2, high=10.0, low=9.6, close=10.0),
            _sar("2026-01-10", trend=1, sar=9.6, high=10.9, low=10.1, close=10.8),
            _sar("2026-01-13", trend=-1, sar=10.9, high=10.5, low=10.0, close=10.2),
        ]
        out = forward_gains_after_signal(
            items, signal_date="2026-01-09", is_near=True, side=SIDE_LONG
        )
        self.assertTrue(out["valid"])
        self.assertTrue(out["near_ok"])
        self.assertEqual(out["cross_date"], "2026-01-10")
        self.assertEqual(out["end_date"], "2026-01-13")
        self.assertAlmostEqual(out["max_close_gain"], 0.08, places=6)
        self.assertAlmostEqual(out["end_close_gain"], 0.02, places=6)

    def test_near_fail_invalid(self) -> None:
        # 即将后缺口扩大 → 无效
        items = [
            _sar("2026-01-09", trend=-1, sar=10.2, high=10.0, low=9.6, close=10.0),
            _sar("2026-01-10", trend=-1, sar=10.3, high=9.7, low=9.4, close=9.5),
        ]
        out = forward_gains_after_signal(
            items, signal_date="2026-01-09", is_near=True, side=SIDE_LONG
        )
        self.assertFalse(out["valid"])
        self.assertFalse(out["near_ok"])
        self.assertTrue(out["judgment_failed"])
        self.assertIsNone(out["max_close_gain"])

    def test_near_pending_invalid(self) -> None:
        # 数据用尽仍未分胜负 → 无效
        items = [
            _sar("2026-01-09", trend=-1, sar=10.2, high=10.0, low=9.6, close=10.0),
            _sar("2026-01-10", trend=-1, sar=10.15, high=10.05, low=9.7, close=10.1),
        ]
        out = forward_gains_after_signal(
            items, signal_date="2026-01-09", is_near=True, side=SIDE_LONG
        )
        self.assertFalse(out["valid"])
        self.assertTrue(out["judgment_failed"])

    def test_short_flip_until_first_long(self) -> None:
        items = [
            _sar("2026-01-09", trend=-1, sar=11.0, high=10.5, low=9.8, close=10.0),
            _sar("2026-01-10", trend=-1, sar=10.9, high=10.2, low=9.5, close=9.6),
            _sar("2026-01-13", trend=1, sar=9.5, high=10.0, low=9.4, close=9.8),
        ]
        out = forward_gains_after_signal(
            items, signal_date="2026-01-09", is_near=False, side=SIDE_SHORT
        )
        self.assertTrue(out["valid"])
        self.assertEqual(out["end_date"], "2026-01-13")
        self.assertEqual(out["end_source"], "break")
        self.assertAlmostEqual(out["max_close_drop"], -0.04, places=6)

    def test_missing_signal_day(self) -> None:
        items = [
            _sar("2026-01-10", trend=1, sar=9.5, high=10.5, low=9.8, close=10.0),
        ]
        out = forward_gains_after_signal(
            items, signal_date="2026-01-09", is_near=False, side=SIDE_LONG
        )
        self.assertFalse(out["valid"])
        self.assertEqual(out["hold_days"], 0)


if __name__ == "__main__":
    unittest.main()
