"""异常日涨跌幅与收盘价格排名纯函数单测（无网络）。"""

from __future__ import annotations

import unittest

from analysis.ratio.hit_stats import day_change_on, rank_close_high_to_low


def _bar(date: str, close: float, *, volume: float = 100.0, pct_chg: float | None = None) -> dict:
    row = {
        "date": date,
        "open": close,
        "high": close,
        "low": close,
        "close": close,
        "volume": volume,
    }
    if pct_chg is not None:
        row["pct_chg"] = pct_chg
    return row


class DayChangeTests(unittest.TestCase):
    def test_decimal_from_prev_close(self) -> None:
        bars = [
            _bar("2024-01-02", 10.0),
            _bar("2024-01-03", 11.0),
        ]
        out = day_change_on(bars, "2024-01-03")
        self.assertEqual(out["close"], 11.0)
        self.assertEqual(out["prev_close"], 10.0)
        self.assertAlmostEqual(out["day_chg"], 0.1, places=6)
        self.assertAlmostEqual(out["pct_chg"], 10.0, places=4)

    def test_keeps_source_pct_chg(self) -> None:
        bars = [
            _bar("2024-01-02", 10.0),
            _bar("2024-01-03", 10.5, pct_chg=5.12),
        ]
        out = day_change_on(bars, "2024-01-03")
        self.assertAlmostEqual(out["day_chg"], 0.05, places=6)
        self.assertAlmostEqual(out["pct_chg"], 5.12, places=4)

    def test_missing_day(self) -> None:
        out = day_change_on([_bar("2024-01-02", 10.0)], "2024-01-03")
        self.assertIsNone(out["day_chg"])
        self.assertIsNone(out["close"])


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

    def test_lowest_is_last(self) -> None:
        bars = [
            _bar("2026-01-05", 12.0),
            _bar("2026-01-06", 11.0),
            _bar("2026-01-07", 8.0),
        ]
        out = rank_close_high_to_low(bars, "2026-01-07", n=10)
        self.assertEqual(out["close_rank"], 3)

    def test_ignores_bars_after_signal(self) -> None:
        bars = [
            _bar("2026-01-05", 20.0),
            _bar("2026-01-06", 9.0),
            _bar("2026-01-07", 10.0),
            _bar("2026-01-08", 30.0),
        ]
        out = rank_close_high_to_low(bars, "2026-01-07", n=2)
        self.assertEqual(out["close_rank_n"], 2)
        self.assertEqual(out["close_rank"], 1)


if __name__ == "__main__":
    unittest.main()
