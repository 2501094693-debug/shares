"""ADL 纯函数单测（无网络）。"""

from __future__ import annotations

import unittest

from company.analysis.line.indicator.volume.ADL.core import (
    compute_adl,
    money_flow_multiplier,
)


def _bar(
    date: str,
    *,
    high: float,
    low: float,
    close: float,
    volume: float,
) -> dict:
    return {
        "time": date,
        "open": close,
        "high": high,
        "low": low,
        "close": close,
        "volume": volume,
    }


def _dates(n: int, start: str = "2024-01-02") -> list[str]:
    from datetime import datetime, timedelta

    cur = datetime.strptime(start, "%Y-%m-%d")
    out: list[str] = []
    for _ in range(n):
        out.append(cur.strftime("%Y-%m-%d"))
        cur += timedelta(days=1)
    return out


class ClvTests(unittest.TestCase):
    def test_close_at_high(self) -> None:
        self.assertAlmostEqual(money_flow_multiplier(12.0, 10.0, 12.0), 1.0)

    def test_close_at_low(self) -> None:
        self.assertAlmostEqual(money_flow_multiplier(12.0, 10.0, 10.0), -1.0)

    def test_close_mid(self) -> None:
        self.assertAlmostEqual(money_flow_multiplier(12.0, 10.0, 11.0), 0.0)

    def test_flat_bar_zero(self) -> None:
        self.assertAlmostEqual(money_flow_multiplier(10.0, 10.0, 10.0), 0.0)


class ComputeAdlTests(unittest.TestCase):
    def test_manual_three_bars(self) -> None:
        dates = _dates(3)
        bars = [
            _bar(dates[0], high=12.0, low=10.0, close=12.0, volume=100.0),  # +100
            _bar(dates[1], high=12.0, low=10.0, close=10.0, volume=50.0),  # -50
            _bar(dates[2], high=12.0, low=10.0, close=11.0, volume=80.0),  # 0
        ]
        out = compute_adl(bars, dates[0], dates[-1])
        self.assertEqual(out["count"], 3)
        self.assertAlmostEqual(out["items"][0]["clv"], 1.0)
        self.assertAlmostEqual(out["items"][0]["money_flow"], 100.0)
        self.assertAlmostEqual(out["items"][0]["adl"], 100.0)
        self.assertAlmostEqual(out["items"][1]["money_flow"], -50.0)
        self.assertAlmostEqual(out["items"][1]["adl"], 50.0)
        self.assertAlmostEqual(out["items"][2]["money_flow"], 0.0)
        self.assertAlmostEqual(out["items"][2]["adl"], 50.0)
        self.assertAlmostEqual(out["latest"]["adl"], 50.0)

    def test_warmup_accumulates_before_beg(self) -> None:
        dates = _dates(5)
        bars = [
            _bar(dates[0], high=11.0, low=10.0, close=11.0, volume=10.0),  # +10
            _bar(dates[1], high=11.0, low=10.0, close=11.0, volume=10.0),  # +10 → 20
            _bar(dates[2], high=11.0, low=10.0, close=10.0, volume=10.0),  # -10 → 10
            _bar(dates[3], high=11.0, low=10.0, close=11.0, volume=10.0),  # +10 → 20
            _bar(dates[4], high=11.0, low=10.0, close=11.0, volume=10.0),  # +10 → 30
        ]
        out = compute_adl(bars, dates[2], dates[-1])
        self.assertEqual(out["count"], 3)
        self.assertAlmostEqual(out["items"][0]["adl"], 10.0)
        self.assertAlmostEqual(out["items"][1]["adl"], 20.0)
        self.assertAlmostEqual(out["items"][2]["adl"], 30.0)

    def test_range_slice(self) -> None:
        dates = _dates(10)
        bars = [
            _bar(d, high=12.0, low=10.0, close=11.0 + (i % 3) * 0.5, volume=100.0)
            for i, d in enumerate(dates)
        ]
        beg = dates[4]
        end = dates[7]
        out = compute_adl(bars, beg, end)
        self.assertEqual(out["beg"], beg)
        self.assertEqual(out["end"], end)
        self.assertEqual(out["count"], 4)
        self.assertTrue(all(row["adl"] is not None for row in out["items"]))

    def test_invalid_bar_skips_add(self) -> None:
        dates = _dates(4)
        bars = [
            _bar(dates[0], high=12.0, low=10.0, close=12.0, volume=100.0),
            {"time": dates[1], "high": 1.0, "low": 2.0, "close": 1.5, "volume": 50.0},
            _bar(dates[2], high=12.0, low=10.0, close=10.0, volume=40.0),
            _bar(dates[3], high=12.0, low=10.0, close=11.0, volume=20.0),
        ]
        out = compute_adl(bars, dates[0], dates[-1])
        by_date = {row["date"]: row for row in out["items"]}
        self.assertAlmostEqual(by_date[dates[0]]["adl"], 100.0)
        self.assertIsNone(by_date[dates[1]]["clv"])
        self.assertIsNone(by_date[dates[1]]["money_flow"])
        self.assertAlmostEqual(by_date[dates[1]]["adl"], 100.0)
        self.assertAlmostEqual(by_date[dates[2]]["adl"], 60.0)
        self.assertAlmostEqual(by_date[dates[3]]["adl"], 60.0)

    def test_zero_volume(self) -> None:
        dates = _dates(2)
        bars = [
            _bar(dates[0], high=12.0, low=10.0, close=12.0, volume=0.0),
            _bar(dates[1], high=12.0, low=10.0, close=10.0, volume=50.0),
        ]
        out = compute_adl(bars, dates[0], dates[-1])
        self.assertAlmostEqual(out["items"][0]["money_flow"], 0.0)
        self.assertAlmostEqual(out["items"][0]["adl"], 0.0)
        self.assertAlmostEqual(out["items"][1]["adl"], -50.0)

    def test_invalid_params(self) -> None:
        with self.assertRaises(ValueError):
            compute_adl([], "2024-01-02")

    def test_empty_range(self) -> None:
        bars = [_bar("2024-01-02", high=11.0, low=10.0, close=10.5, volume=1.0)]
        with self.assertRaises(ValueError):
            compute_adl(bars, "2024-02-01", "2024-02-28")


if __name__ == "__main__":
    unittest.main()
