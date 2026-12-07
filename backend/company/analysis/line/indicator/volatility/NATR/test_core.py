"""NATR / ATR 纯函数单测（无网络）。"""

from __future__ import annotations

import unittest

from company.analysis.line.indicator.volatility.NATR.core import (
    _wilder_atr,
    compute_natr,
    true_range,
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


class TrueRangeTests(unittest.TestCase):
    def test_no_prev_close_uses_hl(self) -> None:
        self.assertAlmostEqual(true_range(12.0, 10.0, None), 2.0)

    def test_gap_up_uses_high_vs_prev(self) -> None:
        # 跳空高开：H=12, L=11, 昨收=9 → |12-9|=3 > H-L=1
        self.assertAlmostEqual(true_range(12.0, 11.0, 9.0), 3.0)

    def test_gap_down_uses_low_vs_prev(self) -> None:
        # 跳空低开：H=8, L=7, 昨收=10 → |7-10|=3 > H-L=1
        self.assertAlmostEqual(true_range(8.0, 7.0, 10.0), 3.0)


class WilderAtrTests(unittest.TestCase):
    def test_sma_seed_then_rma(self) -> None:
        # period=3: SMA([1,2,3])=2；下一根 5 → (2*2+5)/3 = 3
        values = [1.0, 2.0, 3.0, 5.0]
        out = _wilder_atr(values, 3)
        self.assertIsNone(out[0])
        self.assertIsNone(out[1])
        self.assertAlmostEqual(out[2], 2.0)
        self.assertAlmostEqual(out[3], 3.0)

    def test_none_breaks_chain(self) -> None:
        values = [1.0, 2.0, None, 3.0, 4.0, 5.0]
        out = _wilder_atr(values, 3)
        self.assertIsNone(out[2])
        self.assertIsNone(out[3])
        self.assertIsNone(out[4])
        self.assertAlmostEqual(out[5], 4.0)


class ComputeNatrTests(unittest.TestCase):
    def test_constant_price_zero_natr(self) -> None:
        dates = _dates(40)
        bars = [_bar(d, 10.0) for d in dates]
        out = compute_natr(bars, dates[0], dates[-1], period=5)
        latest = out["latest"]
        self.assertIsNotNone(latest["atr"])
        self.assertAlmostEqual(latest["atr"], 0.0, places=6)
        self.assertAlmostEqual(latest["natr"], 0.0, places=6)

    def test_natr_equals_atr_over_close(self) -> None:
        dates = _dates(30)
        bars = [
            _bar(d, close=10.0 + i * 0.1, high=10.5 + i * 0.1, low=9.5 + i * 0.1)
            for i, d in enumerate(dates)
        ]
        out = compute_natr(bars, dates[10], dates[-1], period=5)
        for row in out["items"]:
            if row["atr"] is None or row["close"] is None:
                continue
            self.assertAlmostEqual(
                row["natr"], row["atr"] / row["close"] * 100.0, places=6
            )

    def test_range_slice_and_warmup(self) -> None:
        dates = _dates(30)
        bars = [
            _bar(d, close=10.0, high=11.0, low=9.0) for d in dates
        ]
        beg = dates[20]
        end = dates[25]
        out = compute_natr(bars, beg, end, period=5)
        self.assertEqual(out["beg"], beg)
        self.assertEqual(out["end"], end)
        self.assertEqual(out["count"], 6)
        self.assertTrue(all(row["atr"] is not None for row in out["items"]))
        # 无跳空时 TR≈2，ATR 应接近 2
        self.assertAlmostEqual(out["latest"]["atr"], 2.0, places=4)

    def test_defaults(self) -> None:
        dates = _dates(40)
        bars = [
            _bar(d, close=10.0 + (i % 5) * 0.2, high=10.5, low=9.5)
            for i, d in enumerate(dates)
        ]
        out = compute_natr(bars, dates[20], dates[-1])
        self.assertEqual(out["period"], 14)
        self.assertIn("tr", out["latest"])
        self.assertIn("atr", out["latest"])
        self.assertIn("natr", out["latest"])

    def test_invalid_params(self) -> None:
        bars = [_bar("2024-01-02", 10.0)]
        with self.assertRaises(ValueError):
            compute_natr(bars, "2024-01-02", period=0)
        with self.assertRaises(ValueError):
            compute_natr([], "2024-01-02")

    def test_empty_range(self) -> None:
        bars = [_bar("2024-01-02", 10.0)]
        with self.assertRaises(ValueError):
            compute_natr(bars, "2024-02-01", "2024-02-28")


if __name__ == "__main__":
    unittest.main()
