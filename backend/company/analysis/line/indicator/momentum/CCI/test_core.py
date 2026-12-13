"""CCI 纯函数单测（无网络）。"""

from __future__ import annotations

import unittest

from company.analysis.line.indicator.momentum.CCI.core import (
    CCI_CONST,
    _cci_at,
    _typical_price,
    compute_cci,
)


def _bar(date: str, close: float, **extra: float) -> dict:
    return {
        "time": date,
        "open": extra.get("open", close),
        "high": extra.get("high", close),
        "low": extra.get("low", close),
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


class TypicalPriceTests(unittest.TestCase):
    def test_average_of_hlc(self) -> None:
        self.assertAlmostEqual(_typical_price(12.0, 9.0, 10.5), 10.5)


class CciAtTests(unittest.TestCase):
    def test_manual_period_3(self) -> None:
        # TP: 10, 11, 12 → MA=11, MD=(1+0+1)/3=2/3
        # CCI = (12-11) / (0.015 * 2/3) = 1 / 0.01 = 100
        tps = [10.0, 11.0, 12.0]
        ma, md, cci = _cci_at(2, 3, tps)
        self.assertAlmostEqual(ma, 11.0)
        self.assertAlmostEqual(md, 2.0 / 3.0)
        self.assertAlmostEqual(cci, 100.0)

    def test_flat_md_zero_cci_zero(self) -> None:
        tps = [10.0, 10.0, 10.0]
        ma, md, cci = _cci_at(2, 3, tps)
        self.assertAlmostEqual(ma, 10.0)
        self.assertAlmostEqual(md, 0.0)
        self.assertAlmostEqual(cci, 0.0)

    def test_insufficient_bars(self) -> None:
        self.assertEqual(_cci_at(1, 3, [10.0, 11.0]), (None, None, None))

    def test_none_in_window(self) -> None:
        self.assertEqual(_cci_at(2, 3, [10.0, None, 12.0]), (None, None, None))


class ComputeCciTests(unittest.TestCase):
    def test_manual_period_3(self) -> None:
        dates = _dates(3)
        bars = [
            _bar(dates[0], close=10.0, high=10.0, low=10.0),
            _bar(dates[1], close=11.0, high=11.0, low=11.0),
            _bar(dates[2], close=12.0, high=12.0, low=12.0),
        ]
        out = compute_cci(bars, dates[0], dates[-1], period=3)
        self.assertEqual(out["count"], 3)
        self.assertIsNone(out["items"][0]["cci"])
        self.assertIsNone(out["items"][1]["cci"])
        last = out["items"][2]
        self.assertAlmostEqual(last["tp"], 12.0)
        self.assertAlmostEqual(last["ma"], 11.0)
        self.assertAlmostEqual(last["md"], round(2.0 / 3.0, 6))
        self.assertAlmostEqual(last["cci"], 100.0)

    def test_ohlc_typical_price(self) -> None:
        dates = _dates(3)
        bars = [
            _bar(dates[0], close=10.0, high=12.0, low=9.0),  # TP=31/3
            _bar(dates[1], close=11.0, high=13.0, low=10.0),  # TP=34/3
            _bar(dates[2], close=12.0, high=14.0, low=11.0),  # TP=37/3
        ]
        out = compute_cci(bars, dates[-1], dates[-1], period=3)
        tps = [31.0 / 3.0, 34.0 / 3.0, 37.0 / 3.0]
        ma = sum(tps) / 3.0
        md = sum(abs(v - ma) for v in tps) / 3.0
        expected = (tps[-1] - ma) / (CCI_CONST * md)
        self.assertAlmostEqual(out["latest"]["cci"], expected, places=4)

    def test_flat_series_cci_zero(self) -> None:
        dates = _dates(20)
        bars = [_bar(d, 10.0, high=10.0, low=10.0) for d in dates]
        out = compute_cci(bars, dates[10], dates[-1], period=5)
        for row in out["items"]:
            if row["cci"] is not None:
                self.assertAlmostEqual(row["cci"], 0.0, places=6)

    def test_range_slice(self) -> None:
        dates = _dates(30)
        bars = [
            _bar(d, close=10.0 + (i % 5) * 0.2, high=11.0, low=9.0)
            for i, d in enumerate(dates)
        ]
        beg = dates[20]
        end = dates[25]
        out = compute_cci(bars, beg, end, period=5)
        self.assertEqual(out["beg"], beg)
        self.assertEqual(out["end"], end)
        self.assertEqual(out["count"], 6)
        self.assertTrue(all(row["cci"] is not None for row in out["items"]))

    def test_defaults(self) -> None:
        dates = _dates(40)
        bars = [
            _bar(d, close=10.0 + (i % 7) * 0.1, high=11.0, low=9.0)
            for i, d in enumerate(dates)
        ]
        out = compute_cci(bars, dates[20], dates[-1])
        self.assertEqual(out["period"], 14)
        self.assertIn("cci", out["latest"])
        self.assertIn("tp", out["latest"])
        self.assertIn("ma", out["latest"])
        self.assertIn("md", out["latest"])

    def test_invalid_bar_skips_window(self) -> None:
        dates = _dates(8)
        bars = [
            _bar(d, close=10.0 + i * 0.2, high=12.0, low=9.0)
            for i, d in enumerate(dates)
        ]
        bars[4] = {"time": dates[4], "high": 1.0, "low": 2.0, "close": 1.5}
        out = compute_cci(bars, dates[0], dates[-1], period=3)
        by_date = {row["date"]: row for row in out["items"]}
        self.assertIsNone(by_date[dates[4]]["cci"])
        self.assertIsNone(by_date[dates[5]]["cci"])
        self.assertIsNone(by_date[dates[6]]["cci"])
        self.assertIsNotNone(by_date[dates[7]]["cci"])

    def test_invalid_params(self) -> None:
        bars = [_bar("2024-01-02", 10.0, high=11.0, low=9.0)]
        with self.assertRaises(ValueError):
            compute_cci(bars, "2024-01-02", period=0)
        with self.assertRaises(ValueError):
            compute_cci([], "2024-01-02")

    def test_empty_range(self) -> None:
        bars = [_bar("2024-01-02", 10.0, high=11.0, low=9.0)]
        with self.assertRaises(ValueError):
            compute_cci(bars, "2024-02-01", "2024-02-28")


if __name__ == "__main__":
    unittest.main()
