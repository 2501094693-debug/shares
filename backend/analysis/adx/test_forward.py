"""信号后 ADX DI 持有段涨跌纯函数单测。"""

from __future__ import annotations

import unittest

from analysis.adx.forward import (
    SIDE_LONG,
    SIDE_SHORT,
    forward_gains_after_signal,
)


def _row(
    date: str,
    *,
    plus_di: float,
    minus_di: float,
    close: float,
    adx: float = 25.0,
) -> dict:
    return {
        "date": date,
        "plus_di": plus_di,
        "minus_di": minus_di,
        "adx": adx,
        "close": close,
    }


class ForwardGainsAfterSignalTests(unittest.TestCase):
    def test_long_cross_until_first_short(self) -> None:
        # 多头交叉 01-09，01-10 仍 +DI 占优，01-13 −DI 占优 → 截止
        items = [
            _row("2026-01-08", plus_di=18.0, minus_di=22.0, close=9.6),
            _row("2026-01-09", plus_di=23.0, minus_di=20.0, close=10.0),
            _row("2026-01-10", plus_di=24.0, minus_di=19.0, close=11.0),
            _row("2026-01-13", plus_di=18.0, minus_di=25.0, close=10.5),
            _row("2026-01-14", plus_di=17.0, minus_di=26.0, close=12.0),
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
            _row("2026-01-09", plus_di=23.0, minus_di=20.0, close=10.0),
            _row("2026-01-10", plus_di=24.0, minus_di=19.0, close=10.5),
            _row("2026-01-13", plus_di=25.0, minus_di=18.0, close=11.0),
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
        # 即将：01-09 仍 −DI 占优但缺口收窄；01-10 真正交叉；01-13 反向
        items = [
            _row("2026-01-08", plus_di=16.0, minus_di=20.0, close=9.4),
            _row("2026-01-09", plus_di=19.0, minus_di=20.0, close=10.0),
            _row("2026-01-10", plus_di=22.0, minus_di=18.0, close=10.8),
            _row("2026-01-13", plus_di=17.0, minus_di=24.0, close=10.2),
        ]
        out = forward_gains_after_signal(
            items, signal_date="2026-01-09", is_near=True, side=SIDE_LONG
        )
        self.assertTrue(out["valid"])
        self.assertTrue(out["near_ok"])
        self.assertEqual(out["cross_date"], "2026-01-10")
        self.assertEqual(out["end_date"], "2026-01-13")

    def test_near_fails_when_gap_widens(self) -> None:
        items = [
            _row("2026-01-09", plus_di=19.0, minus_di=20.0, close=10.0),
            _row("2026-01-10", plus_di=17.0, minus_di=21.0, close=9.8),
        ]
        out = forward_gains_after_signal(
            items, signal_date="2026-01-09", is_near=True, side=SIDE_LONG
        )
        self.assertFalse(out["valid"])
        self.assertFalse(out["near_ok"])

    def test_short_side(self) -> None:
        items = [
            _row("2026-01-09", plus_di=18.0, minus_di=24.0, close=10.0),
            _row("2026-01-10", plus_di=17.0, minus_di=25.0, close=9.5),
            _row("2026-01-13", plus_di=22.0, minus_di=18.0, close=9.8),
        ]
        out = forward_gains_after_signal(
            items, signal_date="2026-01-09", is_near=False, side=SIDE_SHORT
        )
        self.assertTrue(out["valid"])
        self.assertEqual(out["end_date"], "2026-01-13")
        self.assertAlmostEqual(out["max_close_drop"], -0.05, places=6)


if __name__ == "__main__":
    unittest.main()
