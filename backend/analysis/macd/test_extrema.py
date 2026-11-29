"""金叉日往前 240 根算三级峰谷、先峰后谷查询的纯函数单测。"""

from __future__ import annotations

import unittest

from analysis.macd.extrema import (
    analyze_hit_prior_extrema,
    bars_ending_on,
    flatten_prior_extrema,
)


def _bar(date: str, close: float) -> dict:
    return {
        "time": date,
        "open": close,
        "close": close,
        "high": close,
        "low": close,
        "volume": 100.0,
    }


class BarsEndingOnTests(unittest.TestCase):
    def test_takes_last_n_on_or_before_day(self):
        bars = [
            _bar("2026-01-05", 1.0),
            _bar("2026-01-06", 2.0),
            _bar("2026-01-07", 3.0),
            _bar("2026-01-08", 4.0),
            _bar("2026-01-09", 5.0),
        ]
        out = bars_ending_on(bars, "2026-01-08", n=3)
        self.assertEqual([b["time"] for b in out], ["2026-01-06", "2026-01-07", "2026-01-08"])

    def test_excludes_later_bars(self):
        bars = [_bar("2026-01-08", 1.0), _bar("2026-01-09", 9.0)]
        out = bars_ending_on(bars, "2026-01-08", n=240)
        self.assertEqual([b["time"] for b in out], ["2026-01-08"])


class HitPriorExtremaTests(unittest.TestCase):
    def test_peak_then_trough_before_peak(self):
        # 谷 8 → 峰 12 → 峰后小谷 10.5（应忽略）→ 信号日 11.0；之后更高点不进窗
        dates = [
            "2026-01-05",
            "2026-01-06",
            "2026-01-07",
            "2026-01-08",
            "2026-01-09",
            "2026-01-10",
            "2026-01-12",
            "2026-01-13",
            "2026-01-14",
            "2026-01-15",
        ]
        closes = [9.0, 8.0, 9.0, 10.0, 11.0, 12.0, 10.5, 10.8, 11.0, 20.0]
        bars = [_bar(d, c) for d, c in zip(dates, closes)]
        out = analyze_hit_prior_extrema(
            bars, day="2026-01-14", close=11.0, layers=1
        )
        self.assertEqual(out["window_end"], "2026-01-14")
        self.assertEqual(out["peak_date"], "2026-01-10")
        self.assertEqual(out["trough_date"], "2026-01-06")
        self.assertNotEqual(out["trough_date"], "2026-01-12")
        self.assertAlmostEqual(out["peak_price"], 12.0, places=4)
        self.assertAlmostEqual(out["trough_price"], 8.0, places=4)
        self.assertEqual(out["closer"], "peak")
        self.assertEqual(out["closer_label"], "波峰")
        self.assertAlmostEqual(out["gap"], -1.0, places=6)
        self.assertAlmostEqual(out["span"], 4.0, places=6)
        self.assertIsNone(out["reason"])

        flat = flatten_prior_extrema(out)
        self.assertEqual(flat["extrema_closer"], "peak")
        self.assertEqual(flat["extrema_peak_date"], "2026-01-10")
        self.assertEqual(flat["extrema_trough_date"], "2026-01-06")

        empty_l3 = analyze_hit_prior_extrema(
            bars, day="2026-01-14", close=11.0, layers=3
        )
        self.assertEqual(empty_l3["window_end"], "2026-01-14")
        self.assertEqual(empty_l3["extrema_count"], 0)
        self.assertIsNone(empty_l3["closer"])

    def test_short_history_empty(self):
        bars = [_bar("2026-01-08", 10.0), _bar("2026-01-09", 11.0)]
        out = analyze_hit_prior_extrema(bars, day="2026-01-09", close=11.0)
        self.assertIsNone(out["closer"])
        self.assertEqual(out["reason"], "bars_short")


if __name__ == "__main__":
    unittest.main()
