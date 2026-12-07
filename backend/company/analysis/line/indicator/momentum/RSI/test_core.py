"""RSI 纯函数单测（无网络）。"""

from __future__ import annotations

import unittest

from company.analysis.line.indicator.momentum.RSI.core import (
    _rsi_from_avg,
    _wilder_avg,
    compute_rsi,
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


class WilderAvgTests(unittest.TestCase):
    def test_sma_seed_then_rma(self) -> None:
        # period=3: SMA([1,2,3])=2；下一根 5 → (2*2+5)/3 = 3
        values = [1.0, 2.0, 3.0, 5.0]
        out = _wilder_avg(values, 3)
        self.assertIsNone(out[0])
        self.assertIsNone(out[1])
        self.assertAlmostEqual(out[2], 2.0)
        self.assertAlmostEqual(out[3], 3.0)

    def test_none_breaks_chain(self) -> None:
        values = [1.0, 2.0, None, 3.0, 4.0, 5.0]
        out = _wilder_avg(values, 3)
        self.assertIsNone(out[2])
        self.assertIsNone(out[3])
        self.assertIsNone(out[4])
        self.assertAlmostEqual(out[5], 4.0)


class RsiFromAvgTests(unittest.TestCase):
    def test_normal_ratio(self) -> None:
        self.assertAlmostEqual(_rsi_from_avg(0.7, 0.3, None), 70.0)

    def test_all_gain(self) -> None:
        self.assertAlmostEqual(_rsi_from_avg(1.0, 0.0, None), 100.0)

    def test_flat_keeps_prev(self) -> None:
        self.assertAlmostEqual(_rsi_from_avg(0.0, 0.0, 62.5), 62.5)

    def test_flat_no_prev_defaults_50(self) -> None:
        self.assertAlmostEqual(_rsi_from_avg(0.0, 0.0, None), 50.0)


class ComputeRsiTests(unittest.TestCase):
    def test_manual_period_3(self) -> None:
        # 收盘：10, 11, 10.5, 12, 11
        # 涨跌：  +1, -0.5, +1.5, -1
        # 前 3 个涨幅均值 AU=(1+0+1.5)/3=0.8333
        # 前 3 个跌幅均值 AD=(0+0.5+0)/3=0.1667
        # 第 4 根（date index 3）首个 RSI = 0.8333/(0.8333+0.1667)*100 = 83.333
        # 第 5 根：AU=(0.8333*2+0)/3=0.5556, AD=(0.1667*2+1)/3=0.4444
        # RSI = 0.5556/(0.5556+0.4444)*100 = 55.556
        dates = _dates(5)
        closes = [10.0, 11.0, 10.5, 12.0, 11.0]
        bars = [_bar(d, c) for d, c in zip(dates, closes)]
        out = compute_rsi(bars, dates[0], dates[-1], period=3)
        self.assertEqual(out["count"], 5)
        self.assertIsNone(out["items"][0]["rsi"])
        self.assertIsNone(out["items"][1]["rsi"])
        self.assertIsNone(out["items"][2]["rsi"])
        self.assertAlmostEqual(out["items"][3]["rsi"], 100.0 * (2.5 / 3.0) / 1.0, places=4)
        # 2.5/3 = AU, 0.5/3 = AD, RSI = (2.5/3) / 1 = 83.333...
        self.assertAlmostEqual(out["items"][3]["rsi"], 250.0 / 3.0, places=4)
        self.assertAlmostEqual(out["items"][4]["rsi"], 500.0 / 9.0, places=4)

    def test_monotonic_up_near_100(self) -> None:
        dates = _dates(40)
        bars = [_bar(d, 10.0 + i) for i, d in enumerate(dates)]
        out = compute_rsi(bars, dates[20], dates[-1], period=5)
        self.assertTrue(all(row["rsi"] is not None for row in out["items"]))
        self.assertAlmostEqual(out["latest"]["rsi"], 100.0, places=6)

    def test_monotonic_down_near_0(self) -> None:
        dates = _dates(40)
        bars = [_bar(d, 100.0 - i) for i, d in enumerate(dates)]
        out = compute_rsi(bars, dates[20], dates[-1], period=5)
        self.assertAlmostEqual(out["latest"]["rsi"], 0.0, places=6)

    def test_flat_series_rsi_50(self) -> None:
        dates = _dates(30)
        bars = [_bar(d, 10.0) for d in dates]
        out = compute_rsi(bars, dates[10], dates[-1], period=5)
        # 全平：首个有效 RSI 为 50，其后沿用
        for row in out["items"]:
            if row["rsi"] is not None:
                self.assertAlmostEqual(row["rsi"], 50.0, places=6)

    def test_range_slice(self) -> None:
        dates = _dates(30)
        bars = [_bar(d, 10.0 + (i % 5) * 0.2) for i, d in enumerate(dates)]
        beg = dates[20]
        end = dates[25]
        out = compute_rsi(bars, beg, end, period=5)
        self.assertEqual(out["beg"], beg)
        self.assertEqual(out["end"], end)
        self.assertEqual(out["count"], 6)
        self.assertTrue(all(row["rsi"] is not None for row in out["items"]))

    def test_defaults(self) -> None:
        dates = _dates(40)
        bars = [_bar(d, 10.0 + (i % 7) * 0.1) for i, d in enumerate(dates)]
        out = compute_rsi(bars, dates[20], dates[-1])
        self.assertEqual(out["period"], 14)
        self.assertIn("rsi", out["latest"])
        self.assertIn("avg_gain", out["latest"])
        self.assertIn("avg_loss", out["latest"])

    def test_invalid_params(self) -> None:
        bars = [_bar("2024-01-02", 10.0)]
        with self.assertRaises(ValueError):
            compute_rsi(bars, "2024-01-02", period=0)
        with self.assertRaises(ValueError):
            compute_rsi([], "2024-01-02")

    def test_empty_range(self) -> None:
        bars = [_bar("2024-01-02", 10.0)]
        with self.assertRaises(ValueError):
            compute_rsi(bars, "2024-02-01", "2024-02-28")


if __name__ == "__main__":
    unittest.main()
