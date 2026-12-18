"""成交量统计纯函数单测（无网络）。"""

from __future__ import annotations

import unittest

from company.analysis.line.indicator.normal.volume.core import compute_volume


def _bar(date: str, volume: float, close: float = 10.0) -> dict:
    return {
        "time": date,
        "open": close,
        "high": close,
        "low": close,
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


class CumulativeVolumeTests(unittest.TestCase):
    def test_cum_and_ratio(self) -> None:
        dates = _dates(6)
        volumes = [10, 20, 30, 40, 50, 60]
        bars = [_bar(d, v) for d, v in zip(dates, volumes)]
        out = compute_volume(
            bars,
            dates[-1],
            dates[-1],
            cum_periods=(3, 5),
            stat_periods=(2,),
            free_float_shares=100_000,
        )
        row = out["latest"]

        self.assertEqual(row["volume"], 60)
        self.assertEqual(row["volume_shares"], 60 * 100)
        # 最近 3 日：40 + 50 + 60 = 150 手
        self.assertEqual(row["cum_vol_3"], 150)
        # 最近 5 日：20 + 30 + 40 + 50 + 60 = 200 手
        self.assertEqual(row["cum_vol_5"], 200)
        # 占比 = 累计成交量（股） ÷ 自由流通股
        self.assertAlmostEqual(row["cum_vol_ratio_3"], 150 * 100 / 100_000, places=8)
        self.assertAlmostEqual(row["cum_vol_ratio_5"], 200 * 100 / 100_000, places=8)

    def test_ratio_none_without_free_float(self) -> None:
        dates = _dates(4)
        bars = [_bar(d, 10.0) for d in dates]
        out = compute_volume(bars, dates[-1], cum_periods=(3,), stat_periods=(2,))
        row = out["latest"]
        self.assertIsNone(out["free_float_shares"])
        self.assertEqual(row["cum_vol_3"], 30)
        self.assertIsNone(row["cum_vol_ratio_3"])

    def test_insufficient_warmup(self) -> None:
        dates = _dates(2)
        bars = [_bar(d, 10.0) for d in dates]
        out = compute_volume(
            bars,
            dates[0],
            dates[0],
            cum_periods=(3,),
            stat_periods=(5,),
        )
        row = out["latest"]
        self.assertIsNone(row["cum_vol_3"])
        self.assertIsNone(row["mean_5"])
        self.assertIsNone(row["std_5"])
        self.assertIsNone(row["gt1_5"])


class VolumeStatsTests(unittest.TestCase):
    def test_mean_std_and_std_counts(self) -> None:
        dates = _dates(5)
        volumes = [1, 1, 1, 10, 10]
        bars = [_bar(d, v) for d, v in zip(dates, volumes)]
        out = compute_volume(
            bars,
            dates[-1],
            dates[-1],
            cum_periods=(3,),
            stat_periods=(5,),
        )
        row = out["latest"]
        # 均值 4.6；总体方差的均值 = 19.44，std ≈ 4.4086
        self.assertAlmostEqual(row["mean_5"], 4.6, places=2)
        self.assertAlmostEqual(row["std_5"], 4.4086, places=2)
        # mean + 1σ ≈ 9.0086：两根 10 手都超过 → 2
        self.assertEqual(row["gt1_5"], 2)
        # mean + 2σ ≈ 13.417：没有超过 → 0
        self.assertEqual(row["gt2_5"], 0)
        self.assertEqual(row["gt3_5"], 0)

    def test_flat_volume_zero_std(self) -> None:
        dates = _dates(5)
        bars = [_bar(d, 5) for d in dates]
        out = compute_volume(
            bars,
            dates[-1],
            dates[-1],
            cum_periods=(3,),
            stat_periods=(5,),
        )
        row = out["latest"]
        self.assertAlmostEqual(row["mean_5"], 5.0)
        self.assertAlmostEqual(row["std_5"], 0.0)
        self.assertEqual(row["gt1_5"], 0)
        self.assertEqual(row["gt2_5"], 0)
        self.assertEqual(row["gt3_5"], 0)

    def test_period2_mean_std(self) -> None:
        dates = _dates(2)
        bars = [_bar(d, v) for d, v in zip(dates, [10, 30])]
        out = compute_volume(
            bars,
            dates[-1],
            dates[-1],
            cum_periods=(3,),
            stat_periods=(2,),
        )
        row = out["latest"]
        self.assertAlmostEqual(row["mean_2"], 20.0)
        self.assertAlmostEqual(row["std_2"], 10.0)


class ComputeVolumeTests(unittest.TestCase):
    def test_range_slice_and_sorting(self) -> None:
        dates = _dates(10)
        bars = [_bar(d, 10 + i) for i, d in enumerate(dates)]
        shuffled = list(reversed(bars))
        out = compute_volume(
            shuffled,
            dates[7],
            dates[8],
            cum_periods=(3,),
            stat_periods=(5,),
        )
        self.assertEqual(out["count"], 2)
        self.assertEqual(out["beg"], dates[7])
        self.assertEqual(out["end"], dates[8])
        self.assertEqual([r["date"] for r in out["items"]], [dates[7], dates[8]])
        # 磁盘中按日期排序后，最后一天仍是区间末日
        self.assertEqual(out["latest"]["date"], dates[8])

    def test_invalid_bars(self) -> None:
        with self.assertRaises(ValueError):
            compute_volume([], "2024-01-02")

    def test_invalid_periods(self) -> None:
        bars = [_bar("2024-01-02", 10)]
        with self.assertRaises(ValueError):
            compute_volume(bars, "2024-01-02", cum_periods=(10, 3))
        with self.assertRaises(ValueError):
            compute_volume(bars, "2024-01-02", stat_periods=(5, 5))
        with self.assertRaises(ValueError):
            compute_volume(bars, "2024-01-02", stat_periods=(0,))
        with self.assertRaises(ValueError):
            compute_volume(bars, "2024-01-02", cum_periods=())

    def test_invalid_free_float(self) -> None:
        bars = [_bar("2024-01-02", 10)]
        with self.assertRaises(ValueError):
            compute_volume(bars, "2024-01-02", free_float_shares=0)
        with self.assertRaises(ValueError):
            compute_volume(bars, "2024-01-02", free_float_shares=-5)

    def test_invalid_date_range(self) -> None:
        bars = [_bar("2024-01-02", 10)]
        with self.assertRaises(ValueError):
            compute_volume(bars, "2024-01-05", "2024-01-02")

    def test_volume_missing_is_none(self) -> None:
        dates = _dates(3)
        bars = [_bar(d, 10) for d in dates]
        bars[-1]["volume"] = None
        out = compute_volume(bars, dates[-1], cum_periods=(3,), stat_periods=(2,))
        row = out["latest"]
        self.assertIsNone(row["volume"])
        self.assertIsNone(row["cum_vol_3"])
        self.assertIsNone(row["mean_2"])
        self.assertIsNone(row["std_2"])


if __name__ == "__main__":
    unittest.main()
