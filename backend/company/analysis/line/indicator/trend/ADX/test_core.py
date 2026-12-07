"""DMI / ADX 纯函数单测（无网络）。"""

from __future__ import annotations

import unittest

from company.analysis.line.indicator.trend.ADX.core import (
    _dx,
    _wilder_avg,
    compute_adx,
    directional_movement,
)


def _bar(date: str, high: float, low: float, close: float) -> dict:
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


class DirectionalMovementTests(unittest.TestCase):
    def test_up_dominates(self) -> None:
        plus_dm, minus_dm = directional_movement(12, 9, 10, 8)
        self.assertEqual(plus_dm, 2.0)
        self.assertEqual(minus_dm, 0.0)

    def test_down_dominates(self) -> None:
        plus_dm, minus_dm = directional_movement(11, 7, 12, 9)
        self.assertEqual(plus_dm, 0.0)
        self.assertEqual(minus_dm, 2.0)

    def test_equal_move_is_zero(self) -> None:
        plus_dm, minus_dm = directional_movement(11, 7, 10, 8)
        self.assertEqual(plus_dm, 0.0)
        self.assertEqual(minus_dm, 0.0)


class WilderAvgTests(unittest.TestCase):
    def test_sma_seed_then_rma(self) -> None:
        values = [1.0, 2.0, 3.0, 5.0]
        out = _wilder_avg(values, 3)
        self.assertIsNone(out[0])
        self.assertIsNone(out[1])
        self.assertAlmostEqual(out[2], 2.0)
        self.assertAlmostEqual(out[3], 3.0)


class DxTests(unittest.TestCase):
    def test_spread(self) -> None:
        self.assertAlmostEqual(_dx(30.0, 10.0), 50.0)

    def test_both_zero(self) -> None:
        self.assertIsNone(_dx(0.0, 0.0))


class ComputeAdxTests(unittest.TestCase):
    def test_manual_period_2(self) -> None:
        # 手算见注释。第一根只作参照，DM/TR 从第二根起。
        # idx1: +DM=2 −DM=0 TR=3
        # idx2: +DM=0 −DM=2 TR=4
        # idx3: +DM=2 −DM=0 TR=5
        # idx4: +DM=1 −DM=0 TR=3
        # period=2 首个平滑在 idx2：
        #   +DM_avg=1, −DM_avg=1, TR_avg=3.5 → DI 相等，DX=0
        # idx3：+DI=35.294118 −DI=11.764706 DX=50
        #        ADX 首值 = (0+50)/2 = 25
        # idx4：DX=200/3，ADX=(25+200/3)/2 = 275/6
        dates = _dates(5)
        bars = [
            _bar(dates[0], 10, 8, 9),
            _bar(dates[1], 12, 9, 11),
            _bar(dates[2], 11, 7, 8),
            _bar(dates[3], 13, 8, 12),
            _bar(dates[4], 14, 11, 13),
        ]
        out = compute_adx(bars, dates[0], dates[-1], period=2)
        self.assertEqual(out["count"], 5)
        self.assertIsNone(out["items"][0]["plus_di"])
        self.assertIsNone(out["items"][1]["plus_di"])
        self.assertIsNone(out["items"][2]["adx"])

        row2 = out["items"][2]
        self.assertAlmostEqual(row2["plus_dm_avg"], 1.0, places=6)
        self.assertAlmostEqual(row2["minus_dm_avg"], 1.0, places=6)
        self.assertAlmostEqual(row2["tr_avg"], 3.5, places=6)
        self.assertAlmostEqual(row2["plus_di"], 200.0 / 7.0, places=5)
        self.assertAlmostEqual(row2["dx"], 0.0, places=6)

        row3 = out["items"][3]
        self.assertAlmostEqual(row3["plus_di"], 150.0 / 4.25, places=5)
        self.assertAlmostEqual(row3["minus_di"], 50.0 / 4.25, places=5)
        self.assertAlmostEqual(row3["dx"], 50.0, places=5)
        self.assertAlmostEqual(row3["adx"], 25.0, places=5)

        row4 = out["items"][4]
        self.assertAlmostEqual(row4["dx"], 200.0 / 3.0, places=5)
        self.assertAlmostEqual(row4["adx"], 275.0 / 6.0, places=5)

    def test_uptrend_plus_di_leads(self) -> None:
        dates = _dates(40)
        bars = [
            _bar(d, 10.0 + i + 1.0, 10.0 + i, 10.0 + i + 0.6)
            for i, d in enumerate(dates)
        ]
        out = compute_adx(bars, dates[30], dates[-1], period=5)
        latest = out["latest"]
        self.assertIsNotNone(latest["adx"])
        self.assertGreater(latest["plus_di"], latest["minus_di"])
        self.assertGreater(latest["adx"], 20.0)

    def test_downtrend_minus_di_leads(self) -> None:
        dates = _dates(40)
        bars = [
            _bar(d, 100.0 - i, 100.0 - i - 1.0, 100.0 - i - 0.4)
            for i, d in enumerate(dates)
        ]
        out = compute_adx(bars, dates[30], dates[-1], period=5)
        latest = out["latest"]
        self.assertGreater(latest["minus_di"], latest["plus_di"])
        self.assertGreater(latest["adx"], 20.0)

    def test_flat_has_no_direction(self) -> None:
        dates = _dates(20)
        bars = [_bar(d, 10.0, 10.0, 10.0) for d in dates]
        out = compute_adx(bars, dates[5], dates[-1], period=3)
        for row in out["items"]:
            self.assertIsNone(row["plus_di"])
            self.assertIsNone(row["adx"])

    def test_defaults_and_slice(self) -> None:
        dates = _dates(50)
        bars = [
            _bar(d, 10.0 + (i % 7) + 1.0, 10.0 + (i % 5), 10.0 + (i % 6) + 0.4)
            for i, d in enumerate(dates)
        ]
        out = compute_adx(bars, dates[40], dates[45])
        self.assertEqual(out["period"], 14)
        self.assertEqual(out["beg"], dates[40])
        self.assertEqual(out["end"], dates[45])
        self.assertEqual(out["count"], 6)
        self.assertIn("plus_di", out["latest"])
        self.assertIn("adx", out["latest"])

    def test_invalid_params(self) -> None:
        bars = [_bar("2024-01-02", 11, 9, 10)]
        with self.assertRaises(ValueError):
            compute_adx(bars, "2024-01-02", period=0)
        with self.assertRaises(ValueError):
            compute_adx([], "2024-01-02")

    def test_empty_range(self) -> None:
        bars = [_bar("2024-01-02", 11, 9, 10)]
        with self.assertRaises(ValueError):
            compute_adx(bars, "2024-02-01", "2024-02-28")


if __name__ == "__main__":
    unittest.main()
