"""成交量 z 纯函数单测。"""

from __future__ import annotations

import math
import unittest

from analysis.ratio.anomaly import sample_mean_std, volume_z_series, z_score


class SampleMeanStdTests(unittest.TestCase):
    def test_basic(self) -> None:
        stats = sample_mean_std([1.0, 2.0, 3.0])
        assert stats is not None
        mean, std = stats
        self.assertAlmostEqual(mean, 2.0)
        self.assertAlmostEqual(std, math.sqrt(1.0))

    def test_zero_std(self) -> None:
        self.assertIsNone(sample_mean_std([5.0, 5.0, 5.0]))

    def test_too_short(self) -> None:
        self.assertIsNone(sample_mean_std([1.0]))


class ZScoreTests(unittest.TestCase):
    def test_z(self) -> None:
        prior = [10.0, 10.0, 10.0, 10.0, 10.0, 12.0, 8.0, 10.0, 11.0, 9.0]
        z = z_score(16.0, prior)
        assert z is not None
        mean, std = sample_mean_std(prior)  # type: ignore[misc]
        self.assertAlmostEqual(z, (16.0 - mean) / std)


class VolumeZSeriesTests(unittest.TestCase):
    def test_spike_detected(self) -> None:
        # 略有波动的 20 天 + 1 天巨量（全相同会 σ=0 → None）
        vols: list[float | None] = [100.0 + (i % 3) for i in range(20)] + [400.0]
        zs = volume_z_series(vols, window=20)
        self.assertIsNone(zs[19])
        assert zs[20] is not None
        self.assertGreater(zs[20], 3.0)

    def test_drop_detected(self) -> None:
        vols: list[float | None] = [100.0 + (i % 3) for i in range(20)] + [1.0]
        zs = volume_z_series(vols, window=20)
        assert zs[20] is not None
        self.assertLess(zs[20], -3.0)

    def test_gap_skips(self) -> None:
        vols: list[float | None] = [100.0] * 10 + [None] + [100.0] * 10 + [200.0]
        zs = volume_z_series(vols, window=20)
        # 窗口含 None，最后一日不算
        self.assertIsNone(zs[-1])


if __name__ == "__main__":
    unittest.main()
