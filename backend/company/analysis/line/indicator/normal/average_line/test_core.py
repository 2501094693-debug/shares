"""均线三维分析纯函数单测（无网络）。"""

from __future__ import annotations

import unittest

from company.analysis.line.indicator.normal.average_line.core import (
    compute_ma_alignment,
    structure_components,
)


def _bar(date: str, close: float) -> dict:
    return {
        "time": date,
        "open": close,
        "high": close,
        "low": close,
        "close": close,
    }


def _dates(n: int, start: str = "2024-01-02") -> list[str]:
    from datetime import datetime, timedelta

    cur = datetime.strptime(start, "%Y-%m-%d")
    out: list[str] = []
    for _ in range(n):
        out.append(cur.strftime("%Y-%m-%d"))
        cur += timedelta(days=1)
    return out


class StructureComponentsTests(unittest.TestCase):
    def test_perfect_bull(self) -> None:
        parts = structure_components([10.03, 10.02, 10.01, 10.00], 10.0)
        self.assertAlmostEqual(parts["dir"], 1.0)
        self.assertAlmostEqual(parts["spread"], 0.003)

    def test_perfect_bear(self) -> None:
        parts = structure_components([10.00, 10.01, 10.02, 10.03], 10.0)
        self.assertAlmostEqual(parts["dir"], -1.0)

    def test_tangled_near_zero_dir(self) -> None:
        parts = structure_components([10.03, 10.01, 10.02, 10.02], 10.0)
        self.assertAlmostEqual(parts["dir"], 0.0)


class DynamicsAndDiffTests(unittest.TestCase):
    def test_slope_accel_and_diff_series(self) -> None:
        dates = _dates(40)
        bars = [_bar(d, 10.0 + i) for i, d in enumerate(dates)]
        out = compute_ma_alignment(
            bars, dates[20], dates[-1], periods=(5, 10, 20)
        )
        latest = out["latest"]
        self.assertNotIn("score_hold", latest)
        self.assertNotIn("above_5", latest)
        self.assertNotIn("hold_5", latest)
        self.assertGreater(latest["slope_5"], 0.0)
        self.assertIsNotNone(latest["accel_5"])
        self.assertIsNotNone(latest["diff_5"])
        self.assertIsNotNone(latest["diff_20"])
        # 上涨序列中，价格应在均线上方 → diff > 0
        self.assertGreater(latest["diff_5"], 0.0)
        self.assertAlmostEqual(
            latest["diff_5"], latest["close"] - latest["ma5"], places=6
        )

    def test_slope_equals_ma_diff_over_close(self) -> None:
        dates = _dates(20)
        bars = [_bar(d, 10.0 + i * 0.5) for i, d in enumerate(dates)]
        full = compute_ma_alignment(bars, dates[0], dates[-1], periods=(5, 10))
        by_date = {row["date"]: row for row in full["items"]}
        d1, d0 = dates[12], dates[11]
        row1, row0 = by_date[d1], by_date[d0]
        expected = (row1["ma5"] - row0["ma5"]) / row1["close"]
        self.assertAlmostEqual(row1["slope_5"], expected, places=6)
        self.assertAlmostEqual(
            row1["accel_5"], row1["slope_5"] - row0["slope_5"], places=6
        )


class ComputeMaAlignmentTests(unittest.TestCase):
    def test_rising_dir_and_positive_diff(self) -> None:
        dates = _dates(120)
        bars = [_bar(d, 10.0 + i * 0.1) for i, d in enumerate(dates)]
        out = compute_ma_alignment(
            bars, dates[80], dates[-1], periods=(5, 10, 20, 60)
        )
        latest = out["latest"]
        self.assertGreater(latest["dir"], 0.0)
        self.assertGreater(latest["spread"], 0.0)
        self.assertGreater(latest["diff_60"], 0.0)
        self.assertGreater(latest["slope_60"], 0.0)

    def test_falling_negative_diff(self) -> None:
        dates = _dates(120)
        bars = [_bar(d, 100.0 - i * 0.1) for i, d in enumerate(dates)]
        out = compute_ma_alignment(
            bars, dates[80], dates[-1], periods=(5, 10, 20, 60)
        )
        latest = out["latest"]
        self.assertLess(latest["dir"], 0.0)
        self.assertLess(latest["diff_60"], 0.0)
        self.assertLess(latest["slope_60"], 0.0)

    def test_range_slice(self) -> None:
        dates = _dates(50)
        bars = [_bar(d, 10.0 + (i % 5) * 0.2) for i, d in enumerate(dates)]
        beg, end = dates[30], dates[35]
        out = compute_ma_alignment(bars, beg, end, periods=(5, 10))
        self.assertEqual(out["count"], 6)

    def test_invalid_params(self) -> None:
        bars = [_bar("2024-01-02", 10.0)]
        with self.assertRaises(ValueError):
            compute_ma_alignment(bars, "2024-01-02", periods=(10, 5))
        with self.assertRaises(ValueError):
            compute_ma_alignment(bars, "2024-01-02", periods=(5, 5))
        with self.assertRaises(ValueError):
            compute_ma_alignment([], "2024-01-02")


if __name__ == "__main__":
    unittest.main()
