"""峰谷区间涨停/炸板与金叉日收盘排名的纯函数单测（无网络）。"""

from __future__ import annotations

import unittest

from analysis.macd.hit_stats import (
    board_counts_for_extrema,
    extrema_board_span,
    rank_close_high_to_low,
)


def _bar(date: str, close: float, *, high: float | None = None, low: float | None = None, open_: float | None = None) -> dict:
    px = float(close)
    return {
        "time": date,
        "open": px if open_ is None else open_,
        "high": px if high is None else high,
        "low": px if low is None else low,
        "close": px,
    }


class ExtremaBoardSpanTests(unittest.TestCase):
    def test_trough_before_peak(self) -> None:
        self.assertEqual(
            extrema_board_span({"trough_date": "2024-01-03", "peak_date": "2024-01-05"}),
            ("2024-01-03", "2024-01-05"),
        )

    def test_swaps_when_peak_is_earlier(self) -> None:
        self.assertEqual(
            extrema_board_span({"trough_date": "2024-01-08", "peak_date": "2024-01-04"}),
            ("2024-01-04", "2024-01-08"),
        )

    def test_missing_side(self) -> None:
        self.assertIsNone(extrema_board_span({"trough_date": "2024-01-03"}))
        self.assertIsNone(extrema_board_span(None))


class BoardCountTests(unittest.TestCase):
    def test_counts_only_between_trough_and_peak(self) -> None:
        bars = [
            _bar("2024-01-02", 10.0),
            _bar("2024-01-03", 10.0),
            _bar("2024-01-04", 11.0, high=11.0, low=10.4, open_=10.5),
            _bar("2024-01-05", 11.5, high=12.10, low=11.2, open_=11.5),
            _bar("2024-01-08", 12.65, high=12.65, low=12.65, open_=12.65),
        ]
        out = board_counts_for_extrema(
            bars,
            {"trough_date": "2024-01-03", "peak_date": "2024-01-05"},
            code="600000",
        )
        self.assertEqual(out["board_beg"], "2024-01-03")
        self.assertEqual(out["board_end"], "2024-01-05")
        self.assertEqual(out["limit_up_count"], 1)
        self.assertEqual(out["broken_count"], 1)

    def test_missing_extrema_skips(self) -> None:
        out = board_counts_for_extrema(
            [_bar("2024-01-02", 10.0)],
            {"peak_date": "2024-01-02"},
            code="600000",
        )
        self.assertIsNone(out["limit_up_count"])
        self.assertIsNone(out["broken_count"])
        self.assertIsNone(out["board_beg"])


class CloseRankTests(unittest.TestCase):
    def test_highest_is_one(self) -> None:
        bars = [
            _bar("2026-01-05", 8.0),
            _bar("2026-01-06", 9.0),
            _bar("2026-01-07", 12.0),
        ]
        out = rank_close_high_to_low(bars, "2026-01-07", n=480)
        self.assertEqual(out["close_rank"], 1)
        self.assertEqual(out["close_rank_n"], 3)
        self.assertEqual(out["close_rank_bars"], 480)

    def test_lowest_is_last(self) -> None:
        bars = [
            _bar("2026-01-05", 12.0),
            _bar("2026-01-06", 11.0),
            _bar("2026-01-07", 8.0),
        ]
        out = rank_close_high_to_low(bars, "2026-01-07", n=10)
        self.assertEqual(out["close_rank"], 3)
        self.assertEqual(out["close_rank_n"], 3)

    def test_ties_do_not_take_a_better_slot(self) -> None:
        bars = [
            _bar("2026-01-05", 10.0),
            _bar("2026-01-06", 12.0),
            _bar("2026-01-07", 12.0),
        ]
        out = rank_close_high_to_low(bars, "2026-01-07", n=10)
        self.assertEqual(out["close_rank"], 1)

    def test_ignores_bars_after_signal_and_caps_window(self) -> None:
        bars = [
            _bar("2026-01-05", 20.0),
            _bar("2026-01-06", 9.0),
            _bar("2026-01-07", 10.0),
            _bar("2026-01-08", 30.0),
        ]
        out = rank_close_high_to_low(bars, "2026-01-07", n=2)
        self.assertEqual(out["close_rank_n"], 2)
        self.assertEqual(out["close_rank"], 1)

    def test_missing_signal_close(self) -> None:
        bars = [_bar("2026-01-05", 10.0)]
        out = rank_close_high_to_low(bars, "2026-01-08", n=5)
        self.assertIsNone(out["close_rank"])
        self.assertEqual(out["close_rank_n"], 1)


if __name__ == "__main__":
    unittest.main()
