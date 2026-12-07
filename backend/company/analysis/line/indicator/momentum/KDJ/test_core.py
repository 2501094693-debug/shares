"""KDJ 纯函数单测（无网络）。"""

from __future__ import annotations

import unittest

from company.analysis.line.indicator.momentum.KDJ.core import _sma_step, compute_kdj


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


class SmaStepTests(unittest.TestCase):
    def test_seed_50(self) -> None:
        # (75 + 2*50) / 3 = 175/3
        self.assertAlmostEqual(_sma_step(None, 75.0, 3), 175.0 / 3.0)

    def test_recursive(self) -> None:
        # (0 + 2*(175/3)) / 3 = 350/9
        self.assertAlmostEqual(_sma_step(175.0 / 3.0, 0.0, 3), 350.0 / 9.0)


class ComputeKdjTests(unittest.TestCase):
    def test_manual_n3(self) -> None:
        # 见 core 公式：第 3 根 RSV=75，K=175/3，D=475/9，J=625/9
        # 第 4 根 RSV=0，K=350/9，D=1300/27，J=550/27
        dates = _dates(4)
        bars = [
            _bar(dates[0], close=9.0, high=10.0, low=8.0),
            _bar(dates[1], close=10.0, high=11.0, low=9.0),
            _bar(dates[2], close=11.0, high=12.0, low=10.0),
            _bar(dates[3], close=9.0, high=11.0, low=9.0),
        ]
        out = compute_kdj(bars, dates[0], dates[-1], n=3, m1=3, m2=3)
        self.assertEqual(out["count"], 4)
        self.assertIsNone(out["items"][0]["k"])
        self.assertIsNone(out["items"][1]["k"])

        first = out["items"][2]
        self.assertAlmostEqual(first["rsv"], 75.0, places=4)
        self.assertAlmostEqual(first["k"], 175.0 / 3.0, places=4)
        self.assertAlmostEqual(first["d"], 475.0 / 9.0, places=4)
        self.assertAlmostEqual(first["j"], 625.0 / 9.0, places=4)

        second = out["items"][3]
        self.assertAlmostEqual(second["rsv"], 0.0, places=4)
        self.assertAlmostEqual(second["k"], 350.0 / 9.0, places=4)
        self.assertAlmostEqual(second["d"], 1300.0 / 27.0, places=4)
        self.assertAlmostEqual(second["j"], 550.0 / 27.0, places=4)

    def test_j_equals_3k_minus_2d(self) -> None:
        dates = _dates(20)
        bars = [
            _bar(d, close=10.0 + (i % 5) * 0.4, high=11.0 + i * 0.1, low=9.0)
            for i, d in enumerate(dates)
        ]
        out = compute_kdj(bars, dates[0], dates[-1], n=5, m1=3, m2=3)
        for row in out["items"]:
            if row["k"] is None:
                continue
            self.assertAlmostEqual(row["j"], 3 * row["k"] - 2 * row["d"], places=4)

    def test_flat_range_stays_50(self) -> None:
        dates = _dates(12)
        bars = [_bar(d, 10.0, high=10.0, low=10.0) for d in dates]
        out = compute_kdj(bars, dates[0], dates[-1], n=3, m1=3, m2=3)
        self.assertAlmostEqual(out["latest"]["rsv"], 50.0, places=6)
        self.assertAlmostEqual(out["latest"]["k"], 50.0, places=6)
        self.assertAlmostEqual(out["latest"]["d"], 50.0, places=6)
        self.assertAlmostEqual(out["latest"]["j"], 50.0, places=6)

    def test_close_at_window_high_rsv_100(self) -> None:
        dates = _dates(5)
        bars = [
            _bar(d, close=10.0 + i, high=10.0 + i, low=8.0)
            for i, d in enumerate(dates)
        ]
        out = compute_kdj(bars, dates[-1], dates[-1], n=3, m1=3, m2=3)
        self.assertAlmostEqual(out["latest"]["rsv"], 100.0, places=4)

    def test_range_slice(self) -> None:
        dates = _dates(30)
        bars = [
            _bar(d, close=10.0 + (i % 4) * 0.3, high=12.0, low=9.0)
            for i, d in enumerate(dates)
        ]
        beg = dates[20]
        end = dates[25]
        out = compute_kdj(bars, beg, end, n=9, m1=3, m2=3)
        self.assertEqual(out["beg"], beg)
        self.assertEqual(out["end"], end)
        self.assertEqual(out["count"], 6)
        self.assertTrue(all(row["k"] is not None for row in out["items"]))

    def test_defaults(self) -> None:
        dates = _dates(30)
        bars = [
            _bar(d, close=10.0 + (i % 6) * 0.2, high=11.0, low=9.0)
            for i, d in enumerate(dates)
        ]
        out = compute_kdj(bars, dates[15], dates[-1])
        self.assertEqual(out["n"], 9)
        self.assertEqual(out["m1"], 3)
        self.assertEqual(out["m2"], 3)
        self.assertIn("j", out["latest"])

    def test_invalid_bar_breaks_chain(self) -> None:
        dates = _dates(8)
        bars = [
            _bar(d, close=10.0 + i * 0.2, high=12.0, low=9.0)
            for i, d in enumerate(dates)
        ]
        bars[4] = {"time": dates[4], "high": 1.0, "low": 2.0, "close": 1.5}
        out = compute_kdj(bars, dates[0], dates[-1], n=3, m1=3, m2=3)
        by_date = {row["date"]: row for row in out["items"]}
        self.assertIsNone(by_date[dates[4]]["k"])
        self.assertIsNone(by_date[dates[5]]["k"])
        self.assertIsNone(by_date[dates[6]]["k"])
        self.assertIsNotNone(by_date[dates[7]]["k"])

    def test_invalid_params(self) -> None:
        bars = [_bar("2024-01-02", 10.0, high=11.0, low=9.0)]
        with self.assertRaises(ValueError):
            compute_kdj(bars, "2024-01-02", n=0)
        with self.assertRaises(ValueError):
            compute_kdj([], "2024-01-02")

    def test_empty_range(self) -> None:
        bars = [_bar("2024-01-02", 10.0, high=11.0, low=9.0)]
        with self.assertRaises(ValueError):
            compute_kdj(bars, "2024-02-01", "2024-02-28")


if __name__ == "__main__":
    unittest.main()
