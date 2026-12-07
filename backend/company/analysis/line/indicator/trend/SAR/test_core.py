"""SAR 纯函数单测（无网络）。"""

from __future__ import annotations

import unittest

from company.analysis.line.indicator.trend.SAR.core import compute_sar


def _bar(date: str, high: float, low: float, close: float | None = None) -> dict:
    if close is None:
        close = (high + low) / 2
    return {
        "time": date,
        "open": close,
        "high": high,
        "low": low,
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


class ComputeSarTests(unittest.TestCase):
    def test_manual_first_bars(self) -> None:
        # 手算，acceleration=0.02，maximum=0.20
        # idx0 只作参照。idx1：Up=2，Down=-1 → 多头
        #   SAR=8，EP=12，未跌破，AF 仍 0.02；下一根 SAR=8.08
        # idx2：低点 7 <= 8.08，反转为空
        #   输出 SAR=EP=12，AF 回到 0.02，EP=7；下一根被夹到 12
        # idx3：高点 13 >= 12，反转为多
        #   输出 SAR=EP=7，AF=0.02，EP=13；下一根被夹到 7
        # idx4：未跌破，创新高，AF=0.04，EP=14，输出 SAR=7
        dates = _dates(5)
        bars = [
            _bar(dates[0], 10, 8, 9),
            _bar(dates[1], 12, 9, 11),
            _bar(dates[2], 11, 7, 8),
            _bar(dates[3], 13, 8, 12),
            _bar(dates[4], 14, 11, 13),
        ]
        out = compute_sar(bars, dates[0], dates[-1])
        self.assertEqual(out["count"], 5)
        self.assertIsNone(out["items"][0]["sar"])
        self.assertIsNone(out["items"][0]["trend"])

        row1 = out["items"][1]
        self.assertAlmostEqual(row1["sar"], 8.0)
        self.assertEqual(row1["trend"], 1)
        self.assertFalse(row1["reversal"])
        self.assertAlmostEqual(row1["af"], 0.02)
        self.assertAlmostEqual(row1["ep"], 12.0)

        row2 = out["items"][2]
        self.assertAlmostEqual(row2["sar"], 12.0)
        self.assertEqual(row2["trend"], -1)
        self.assertTrue(row2["reversal"])
        self.assertAlmostEqual(row2["af"], 0.02)
        self.assertAlmostEqual(row2["ep"], 7.0)

        row3 = out["items"][3]
        self.assertAlmostEqual(row3["sar"], 7.0)
        self.assertEqual(row3["trend"], 1)
        self.assertTrue(row3["reversal"])
        self.assertAlmostEqual(row3["ep"], 13.0)

        row4 = out["items"][4]
        self.assertAlmostEqual(row4["sar"], 7.0)
        self.assertEqual(row4["trend"], 1)
        self.assertFalse(row4["reversal"])
        self.assertAlmostEqual(row4["af"], 0.04)
        self.assertAlmostEqual(row4["ep"], 14.0)

    def test_initial_short_when_down_dominates(self) -> None:
        # idx1：Up=-1，Down=2 → 空头，SAR=前高 10
        dates = _dates(2)
        bars = [
            _bar(dates[0], 10, 8, 9),
            _bar(dates[1], 9, 6, 7),
        ]
        out = compute_sar(bars, dates[0], dates[-1])
        row = out["items"][1]
        self.assertAlmostEqual(row["sar"], 10.0)
        self.assertEqual(row["trend"], -1)
        self.assertFalse(row["reversal"])
        self.assertAlmostEqual(row["ep"], 6.0)

    def test_uptrend_stays_long_below_price(self) -> None:
        dates = _dates(30)
        bars = [
            _bar(d, 10.0 + i + 1.0, 10.0 + i, 10.0 + i + 0.6)
            for i, d in enumerate(dates)
        ]
        out = compute_sar(bars, dates[10], dates[-1])
        self.assertTrue(all(row["sar"] is not None for row in out["items"]))
        self.assertTrue(all(row["trend"] == 1 for row in out["items"]))
        self.assertLess(out["latest"]["sar"], out["latest"]["low"])

    def test_downtrend_stays_short_above_price(self) -> None:
        dates = _dates(30)
        bars = [
            _bar(d, 100.0 - i, 100.0 - i - 1.0, 100.0 - i - 0.4)
            for i, d in enumerate(dates)
        ]
        out = compute_sar(bars, dates[10], dates[-1])
        self.assertTrue(all(row["trend"] == -1 for row in out["items"]))
        self.assertGreater(out["latest"]["sar"], out["latest"]["high"])

    def test_af_caps_at_maximum(self) -> None:
        dates = _dates(20)
        bars = [
            _bar(d, 10.0 + i + 1.0, 10.0 + i, 10.0 + i + 0.5)
            for i, d in enumerate(dates)
        ]
        out = compute_sar(
            bars, dates[0], dates[-1], acceleration=0.05, maximum=0.2
        )
        self.assertAlmostEqual(out["latest"]["af"], 0.2)
        self.assertLessEqual(max(row["af"] or 0 for row in out["items"]), 0.2)

    def test_acceleration_above_maximum_is_capped(self) -> None:
        dates = _dates(3)
        bars = [_bar(d, 10.0 + i, 9.0 + i, 9.5 + i) for i, d in enumerate(dates)]
        out = compute_sar(bars, dates[0], dates[-1], acceleration=0.3, maximum=0.2)
        self.assertAlmostEqual(out["acceleration"], 0.2)
        self.assertAlmostEqual(out["maximum"], 0.2)

    def test_gap_restarts(self) -> None:
        dates = _dates(5)
        bars = [
            _bar(dates[0], 10, 8, 9),
            _bar(dates[1], 12, 9, 11),
            _bar(dates[2], 1, 5, 3),  # high < low，整根无效
            _bar(dates[3], 14, 11, 13),
            _bar(dates[4], 16, 13, 15),
        ]
        out = compute_sar(bars, dates[0], dates[-1])
        self.assertIsNotNone(out["items"][1]["sar"])
        self.assertIsNone(out["items"][2]["sar"])
        self.assertIsNone(out["items"][3]["sar"])
        self.assertIsNotNone(out["items"][4]["sar"])

    def test_defaults_and_slice(self) -> None:
        dates = _dates(20)
        bars = [
            _bar(d, 10.0 + (i % 7) + 1.0, 10.0 + (i % 5), 10.0 + (i % 6) + 0.4)
            for i, d in enumerate(dates)
        ]
        out = compute_sar(bars, dates[12], dates[16])
        self.assertAlmostEqual(out["acceleration"], 0.02)
        self.assertAlmostEqual(out["maximum"], 0.2)
        self.assertEqual(out["beg"], dates[12])
        self.assertEqual(out["end"], dates[16])
        self.assertEqual(out["count"], 5)
        self.assertIn("sar", out["latest"])
        self.assertIn("trend", out["latest"])

    def test_invalid_params(self) -> None:
        bars = [_bar("2024-01-02", 11, 9, 10)]
        with self.assertRaises(ValueError):
            compute_sar(bars, "2024-01-02", acceleration=0)
        with self.assertRaises(ValueError):
            compute_sar(bars, "2024-01-02", maximum=0)
        with self.assertRaises(ValueError):
            compute_sar([], "2024-01-02")

    def test_empty_range(self) -> None:
        bars = [_bar("2024-01-02", 11, 9, 10)]
        with self.assertRaises(ValueError):
            compute_sar(bars, "2024-02-01", "2024-02-28")


if __name__ == "__main__":
    unittest.main()
