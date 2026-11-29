"""涨停 / 炸板纯函数单测（无网络）。"""

from __future__ import annotations

import unittest

from company.analysis.line.speculation.core import (
    compute_boards,
    limit_up_price,
    limit_up_rate,
)


def _bar(date: str, *, o: float, h: float, l: float, c: float) -> dict:
    return {"time": date, "open": o, "high": h, "low": l, "close": c}


class LimitRateTests(unittest.TestCase):
    def test_main_board(self) -> None:
        self.assertAlmostEqual(limit_up_rate("600519"), 0.10)

    def test_st(self) -> None:
        self.assertAlmostEqual(limit_up_rate("000001", "*ST平安"), 0.05)

    def test_star(self) -> None:
        self.assertAlmostEqual(limit_up_rate("688981"), 0.20)

    def test_gem_before_reform(self) -> None:
        self.assertAlmostEqual(limit_up_rate("300750", date="2020-08-21"), 0.10)

    def test_gem_after_reform(self) -> None:
        self.assertAlmostEqual(limit_up_rate("300750", date="2020-08-24"), 0.20)

    def test_bse(self) -> None:
        self.assertAlmostEqual(limit_up_rate("830799"), 0.30)

    def test_round_half_up(self) -> None:
        self.assertAlmostEqual(limit_up_price(10.05, 0.10), 11.06)


class ComputeBoardsTests(unittest.TestCase):
    def test_limit_up_and_broken(self) -> None:
        bars = [
            _bar("2024-01-02", o=10.0, h=10.2, l=9.9, c=10.0),
            _bar("2024-01-03", o=10.5, h=11.0, l=10.4, c=11.0),
            _bar("2024-01-04", o=11.5, h=12.10, l=11.2, c=11.50),
        ]
        out = compute_boards(bars, "2024-01-03", "2024-01-04", code="600000")
        self.assertEqual(out["limit_up_count"], 1)
        self.assertEqual(out["broken_count"], 1)
        self.assertEqual(out["limit_up"][0]["date"], "2024-01-03")
        self.assertEqual(out["broken"][0]["date"], "2024-01-04")
        self.assertTrue(out["limit_up"][0]["one_word"] is False)

    def test_one_word(self) -> None:
        bars = [
            _bar("2024-01-02", o=10.0, h=10.0, l=10.0, c=10.0),
            _bar("2024-01-03", o=11.0, h=11.0, l=11.0, c=11.0),
        ]
        out = compute_boards(bars, "2024-01-03", code="600000")
        self.assertEqual(out["limit_up_count"], 1)
        self.assertEqual(out["one_word_count"], 1)
        self.assertTrue(out["limit_up"][0]["one_word"])

    def test_skip_no_limit_session(self) -> None:
        bars = [
            _bar("2024-01-02", o=10.0, h=10.0, l=10.0, c=10.0),
            _bar("2024-01-03", o=12.0, h=14.0, l=11.0, c=13.0),
        ]
        out = compute_boards(bars, "2024-01-03", code="600000")
        self.assertEqual(out["limit_up_count"], 0)
        self.assertEqual(out["broken_count"], 0)

    def test_gem_20(self) -> None:
        bars = [
            _bar("2024-01-02", o=10.0, h=10.0, l=10.0, c=10.0),
            _bar("2024-01-03", o=11.0, h=12.0, l=10.8, c=12.0),
        ]
        out = compute_boards(bars, "2024-01-03", code="300750")
        self.assertEqual(out["limit_up_count"], 1)
        self.assertAlmostEqual(out["limit_up"][0]["limit_price"], 12.0)

    def test_empty_range(self) -> None:
        bars = [_bar("2024-01-02", o=10.0, h=10.0, l=10.0, c=10.0)]
        with self.assertRaises(ValueError):
            compute_boards(bars, "2024-02-01", "2024-02-28", code="600000")

    def test_history_flag(self) -> None:
        bars = [
            _bar("2024-01-02", o=10.0, h=10.0, l=10.0, c=10.0),
            _bar("2024-01-03", o=10.2, h=10.3, l=10.1, c=10.2),
        ]
        out = compute_boards(
            bars, "2024-01-03", code="600000", return_history=True
        )
        self.assertEqual(len(out["history"]), 1)
        self.assertIsNone(out["history"][0]["kind"])


if __name__ == "__main__":
    unittest.main()
