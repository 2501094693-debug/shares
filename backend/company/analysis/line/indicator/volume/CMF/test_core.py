"""CMF 纯函数单测（无网络）。"""

from __future__ import annotations

import unittest

from company.analysis.line.indicator.volume.CMF.core import (
    _cmf_at,
    compute_cmf,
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


class CmfAtTests(unittest.TestCase):
    def test_manual_period_3(self) -> None:
        # CLV×Vol: +100, -50, 0 → sum_mfv=50; vols 100+50+80=230 → 50/230
        mfvs = [100.0, -50.0, 0.0]
        vols = [100.0, 50.0, 80.0]
        cmf = _cmf_at(2, 3, mfvs, vols)
        self.assertAlmostEqual(cmf, 50.0 / 230.0)

    def test_zero_volume_sum(self) -> None:
        mfvs = [0.0, 0.0, 0.0]
        vols = [0.0, 0.0, 0.0]
        self.assertAlmostEqual(_cmf_at(2, 3, mfvs, vols), 0.0)

    def test_insufficient_bars(self) -> None:
        self.assertIsNone(_cmf_at(1, 3, [1.0, 2.0], [10.0, 20.0]))

    def test_none_in_window(self) -> None:
        self.assertIsNone(_cmf_at(2, 3, [1.0, None, 2.0], [10.0, 20.0, 30.0]))


class ComputeCmfTests(unittest.TestCase):
    def test_manual_period_3(self) -> None:
        dates = _dates(3)
        bars = [
            _bar(dates[0], high=12.0, low=10.0, close=12.0, volume=100.0),  # +100
            _bar(dates[1], high=12.0, low=10.0, close=10.0, volume=50.0),  # -50
            _bar(dates[2], high=12.0, low=10.0, close=11.0, volume=80.0),  # 0
        ]
        out = compute_cmf(bars, dates[0], dates[-1], period=3)
        self.assertEqual(out["count"], 3)
        self.assertEqual(out["period"], 3)
        self.assertIsNone(out["items"][0]["cmf"])
        self.assertIsNone(out["items"][1]["cmf"])
        last = out["items"][2]
        self.assertAlmostEqual(last["clv"], 0.0)
        self.assertAlmostEqual(last["money_flow"], 0.0)
        self.assertAlmostEqual(last["cmf"], 50.0 / 230.0, places=6)
        self.assertAlmostEqual(out["latest"]["cmf"], 50.0 / 230.0, places=6)

    def test_warmup_before_beg(self) -> None:
        dates = _dates(5)
        bars = [
            _bar(d, high=12.0, low=10.0, close=12.0, volume=100.0) for d in dates
        ]
        # period=3：从 dates[2] 起才有值；beg=dates[3] 时应已暖机完成
        out = compute_cmf(bars, dates[3], dates[-1], period=3)
        self.assertEqual(out["count"], 2)
        self.assertTrue(all(row["cmf"] is not None for row in out["items"]))
        self.assertAlmostEqual(out["items"][0]["cmf"], 1.0)
        self.assertAlmostEqual(out["items"][1]["cmf"], 1.0)

    def test_range_slice(self) -> None:
        dates = _dates(15)
        bars = [
            _bar(
                d,
                high=12.0,
                low=10.0,
                close=11.0 + (i % 3) * 0.5,
                volume=100.0 + i,
            )
            for i, d in enumerate(dates)
        ]
        beg = dates[8]
        end = dates[12]
        out = compute_cmf(bars, beg, end, period=5)
        self.assertEqual(out["beg"], beg)
        self.assertEqual(out["end"], end)
        self.assertEqual(out["count"], 5)
        self.assertTrue(all(row["cmf"] is not None for row in out["items"]))

    def test_invalid_bar_breaks_window(self) -> None:
        dates = _dates(4)
        bars = [
            _bar(dates[0], high=12.0, low=10.0, close=12.0, volume=100.0),
            {"time": dates[1], "high": 1.0, "low": 2.0, "close": 1.5, "volume": 50.0},
            _bar(dates[2], high=12.0, low=10.0, close=10.0, volume=40.0),
            _bar(dates[3], high=12.0, low=10.0, close=11.0, volume=20.0),
        ]
        out = compute_cmf(bars, dates[0], dates[-1], period=3)
        by_date = {row["date"]: row for row in out["items"]}
        self.assertIsNone(by_date[dates[1]]["clv"])
        self.assertIsNone(by_date[dates[1]]["money_flow"])
        # 含无效 K 的窗口均为 None；dates[3] 窗口为 [1,2,3] 仍含无效
        self.assertIsNone(by_date[dates[2]]["cmf"])
        self.assertIsNone(by_date[dates[3]]["cmf"])

    def test_defaults(self) -> None:
        dates = _dates(40)
        bars = [
            _bar(d, high=12.0, low=10.0, close=11.0 + (i % 4) * 0.3, volume=100.0)
            for i, d in enumerate(dates)
        ]
        out = compute_cmf(bars, dates[25], dates[-1])
        self.assertEqual(out["period"], 20)
        self.assertTrue(all(row["cmf"] is not None for row in out["items"]))

    def test_invalid_params(self) -> None:
        with self.assertRaises(ValueError):
            compute_cmf([], "2024-01-02")
        bars = [_bar("2024-01-02", high=11.0, low=10.0, close=10.5, volume=1.0)]
        with self.assertRaises(ValueError):
            compute_cmf(bars, "2024-01-02", period=0)

    def test_empty_range(self) -> None:
        bars = [_bar("2024-01-02", high=11.0, low=10.0, close=10.5, volume=1.0)]
        with self.assertRaises(ValueError):
            compute_cmf(bars, "2024-02-01", "2024-02-28")


if __name__ == "__main__":
    unittest.main()
