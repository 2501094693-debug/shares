"""BOLL 纯函数单测（无网络）。"""

from __future__ import annotations

import math
import unittest

from company.analysis.line.indicator.volatility.BOLL.core import compute_boll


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


class ComputeBollTests(unittest.TestCase):
    def test_known_window(self) -> None:
        # period=3, k=2，窗口 [1,2,3]
        # mid=2，σ=sqrt(2/3)，upper/lower = mid ± 2σ
        dates = _dates(3)
        bars = [_bar(d, c) for d, c in zip(dates, [1.0, 2.0, 3.0])]
        out = compute_boll(bars, dates[0], dates[-1], period=3, k=2)
        self.assertIsNone(out["items"][0]["mid"])
        self.assertIsNone(out["items"][1]["mid"])
        row = out["items"][2]
        mid = 2.0
        std = math.sqrt(2.0 / 3.0)
        upper = mid + 2.0 * std
        lower = mid - 2.0 * std
        self.assertAlmostEqual(row["mid"], round(mid, 6))
        self.assertAlmostEqual(row["std"], round(std, 6))
        self.assertAlmostEqual(row["upper"], round(upper, 6))
        self.assertAlmostEqual(row["lower"], round(lower, 6))
        self.assertAlmostEqual(row["bandwidth"], round((upper - lower) / mid, 6))
        self.assertAlmostEqual(row["pb"], round((3.0 - lower) / (upper - lower), 6))

    def test_constant_price_collapsed_band(self) -> None:
        dates = _dates(10)
        bars = [_bar(d, 10.0) for d in dates]
        out = compute_boll(bars, dates[0], dates[-1], period=5, k=2)
        latest = out["latest"]
        self.assertAlmostEqual(latest["mid"], 10.0)
        self.assertAlmostEqual(latest["std"], 0.0)
        self.assertAlmostEqual(latest["upper"], 10.0)
        self.assertAlmostEqual(latest["lower"], 10.0)
        self.assertAlmostEqual(latest["bandwidth"], 0.0)
        self.assertIsNone(latest["pb"])

    def test_none_breaks_window(self) -> None:
        dates = _dates(6)
        closes = [10.0, 11.0, None, 12.0, 13.0, 14.0]
        bars = []
        for d, c in zip(dates, closes):
            if c is None:
                bars.append({"time": d, "close": None, "high": None, "low": None})
            else:
                bars.append(_bar(d, c))
        out = compute_boll(bars, dates[0], dates[-1], period=3, k=2)
        by_date = {row["date"]: row for row in out["items"]}
        self.assertIsNone(by_date[dates[2]]["mid"])
        self.assertIsNone(by_date[dates[4]]["mid"])
        self.assertIsNotNone(by_date[dates[5]]["mid"])
        self.assertAlmostEqual(by_date[dates[5]]["mid"], 13.0)

    def test_range_slice_uses_prior_bars(self) -> None:
        dates = _dates(8)
        closes = [1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0]
        bars = [_bar(d, c) for d, c in zip(dates, closes)]
        beg = dates[5]
        end = dates[6]
        out = compute_boll(bars, beg, end, period=3, k=2)
        self.assertEqual(out["count"], 2)
        self.assertEqual(out["beg"], beg)
        self.assertEqual(out["end"], end)
        # 窗口 [4,5,6] → mid=5
        self.assertAlmostEqual(out["items"][0]["mid"], 5.0)
        self.assertAlmostEqual(out["items"][1]["mid"], 6.0)
        self.assertGreater(out["items"][0]["upper"], out["items"][0]["mid"])
        self.assertLess(out["items"][0]["lower"], out["items"][0]["mid"])

    def test_defaults(self) -> None:
        dates = _dates(30)
        bars = [_bar(d, 10.0 + (i % 5) * 0.2) for i, d in enumerate(dates)]
        out = compute_boll(bars, dates[20], dates[-1])
        self.assertEqual(out["period"], 20)
        self.assertEqual(out["k"], 2.0)
        self.assertIsNotNone(out["latest"]["mid"])
        self.assertIsNotNone(out["latest"]["pb"])

    def test_invalid_params(self) -> None:
        bars = [_bar("2024-01-02", 10.0)]
        with self.assertRaises(ValueError):
            compute_boll(bars, "2024-01-02", period=0)
        with self.assertRaises(ValueError):
            compute_boll(bars, "2024-01-02", k=-1)
        with self.assertRaises(ValueError):
            compute_boll([], "2024-01-02")

    def test_empty_range(self) -> None:
        bars = [_bar("2024-01-02", 10.0)]
        with self.assertRaises(ValueError):
            compute_boll(bars, "2024-02-01", "2024-02-28")


if __name__ == "__main__":
    unittest.main()
