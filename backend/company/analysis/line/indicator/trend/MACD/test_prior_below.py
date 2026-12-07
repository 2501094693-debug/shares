"""prior_below 纯函数单测（无网络）。"""

from __future__ import annotations

import math
import unittest

from analysis.macd.signals import SIGNAL_UNDER_CROSS, SIGNAL_UNDER_NEAR
from company.analysis.line.indicator.trend.MACD.prior_below import (
    analyze_prior_below,
    find_dif_below_span,
    leg_relative_vs_index,
    log_uniform_sum_dev,
)


def _row(date: str, dif: float, dea: float, close: float) -> dict:
    return {
        "date": date,
        "dif": dif,
        "dea": dea,
        "macd": 2 * (dif - dea),
        "close": close,
        "price": close,
    }


class LogUniformSumDevTests(unittest.TestCase):
    def test_uniform_path_near_zero(self) -> None:
        # 对数匀速：e^0, e^{-0.1}, e^{-0.2}, e^{-0.3}
        closes = [math.exp(-0.1 * i) for i in range(4)]
        out = log_uniform_sum_dev(closes, min_bars=3, min_log_move=1e-6)
        self.assertTrue(out["ok"])
        self.assertAlmostEqual(out["sum_dev"], 0.0, places=6)

    def test_above_chord_positive_sum(self) -> None:
        # 端点 1→e^{-0.3}；中间偏高（加速跌形态）
        closes = [1.0, math.exp(-0.05), math.exp(-0.08), math.exp(-0.3)]
        out = log_uniform_sum_dev(closes, min_bars=3, min_log_move=1e-6)
        self.assertTrue(out["ok"])
        self.assertGreater(out["sum_dev"], 0.0)

    def test_below_chord_negative_sum(self) -> None:
        # 中间偏低（先急后缓）
        closes = [1.0, math.exp(-0.22), math.exp(-0.28), math.exp(-0.3)]
        out = log_uniform_sum_dev(closes, min_bars=3, min_log_move=1e-6)
        self.assertTrue(out["ok"])
        self.assertLess(out["sum_dev"], 0.0)

    def test_insufficient(self) -> None:
        out = log_uniform_sum_dev([1.0, 0.9], min_bars=3)
        self.assertFalse(out["ok"])
        self.assertIsNone(out["sum_dev"])


class DifBelowSpanTests(unittest.TestCase):
    def test_cross_excludes_signal_day(self) -> None:
        items = [
            _row("2026-01-06", -0.5, -0.6, 11.0),  # DIF>DEA，打断
            _row("2026-01-07", -1.2, -1.0, 10.5),
            _row("2026-01-08", -1.3, -1.0, 9.5),
            _row("2026-01-09", -1.1, -1.0, 10.0),
            _row("2026-01-10", -0.9, -1.0, 10.2),  # 金叉
        ]
        span = find_dif_below_span(items, 4, include_signal=False)
        self.assertTrue(span["found"])
        self.assertEqual(span["beg"], "2026-01-07")
        self.assertEqual(span["end"], "2026-01-09")
        self.assertEqual(span["count"], 3)

    def test_near_includes_signal_day(self) -> None:
        items = [
            _row("2026-01-07", -1.2, -1.0, 10.5),
            _row("2026-01-08", -1.3, -1.0, 9.5),
            _row("2026-01-09", -1.05, -1.0, 10.0),  # 即将
        ]
        span = find_dif_below_span(items, 2, include_signal=True)
        self.assertTrue(span["found"])
        self.assertEqual(span["end"], "2026-01-09")
        self.assertEqual(span["count"], 3)


class AnalyzePriorBelowTests(unittest.TestCase):
    def test_under_cross_window_expands_to_signal(self) -> None:
        # 核段 DIF<DEA = 01-06~01-10；分析窗 = [01-05, 01-11金叉]
        # 先猛砸后磨到谷：下跌腿中间偏低 → s_down<0 → down_accel=-s>0
        items = [
            _row("2026-01-05", -0.4, -0.5, 12.0),  # 核段前一日
            _row("2026-01-06", -1.20, -1.0, 10.0),
            _row("2026-01-07", -1.25, -1.0, 8.2),
            _row("2026-01-08", -1.30, -1.0, 8.1),
            _row("2026-01-09", -1.35, -1.0, 8.0),  # 谷
            _row("2026-01-10", -1.10, -1.0, 8.5),
            _row("2026-01-11", -0.90, -1.0, 9.0),  # 金叉
        ]
        out = analyze_prior_below(
            items, 6, signal=SIGNAL_UNDER_CROSS, min_bars=3, min_log_move=1e-6
        )
        self.assertTrue(out["found"])
        self.assertEqual(out["beg"], "2026-01-05")
        self.assertEqual(out["end"], "2026-01-11")
        self.assertEqual(out["core_beg"], "2026-01-06")
        self.assertEqual(out["core_end"], "2026-01-10")
        self.assertEqual(out["trough_date"], "2026-01-09")
        self.assertTrue(out["down"]["found"])
        self.assertLess(out["down"]["sum_dev"], 0.0)
        self.assertGreater(out["down_accel"], 0.0)
        self.assertAlmostEqual(out["down_chg"], 8.0 / 12.0 - 1.0, places=6)
        self.assertAlmostEqual(out["up_chg"], 9.0 / 8.0 - 1.0, places=6)

    def test_near_window_expands_prev_and_keeps_signal(self) -> None:
        # 核段含即将日；分析窗再左扩一日
        items = [
            _row("2026-01-05", -0.5, -0.6, 11.0),  # 核段前一日 DIF≥DEA
            _row("2026-01-06", -1.2, -1.0, 10.0),
            _row("2026-01-07", -1.3, -1.0, 8.0),  # 谷
            _row("2026-01-08", -1.25, -1.0, 8.05),
            _row("2026-01-09", -1.15, -1.0, 8.1),
            _row("2026-01-10", -1.05, -1.0, 9.5),  # 即将日
        ]
        out = analyze_prior_below(
            items, 5, signal=SIGNAL_UNDER_NEAR, min_bars=3, min_log_move=1e-6
        )
        self.assertTrue(out["found"])
        self.assertEqual(out["beg"], "2026-01-05")
        self.assertEqual(out["end"], "2026-01-10")
        self.assertEqual(out["core_beg"], "2026-01-06")
        self.assertEqual(out["trough_date"], "2026-01-07")
        self.assertTrue(out["up"]["found"])
        self.assertLess(out["up"]["sum_dev"], 0.0)
        self.assertGreater(out["up_accel"], 0.0)
        self.assertAlmostEqual(out["down_chg"], 8.0 / 11.0 - 1.0, places=6)
        self.assertAlmostEqual(out["up_chg"], 9.5 / 8.0 - 1.0, places=6)

    def test_missing_prev_day_not_found(self) -> None:
        # 核段从序列首根开始 → 无前一交易日
        items = [
            _row("2026-01-08", -1.2, -1.0, 10.0),
            _row("2026-01-09", -1.1, -1.0, 9.0),
            _row("2026-01-10", -0.9, -1.0, 9.5),  # 金叉
        ]
        out = analyze_prior_below(items, 2, signal=SIGNAL_UNDER_CROSS, min_bars=3)
        self.assertFalse(out["found"])
        self.assertIn("前一交易日", str(out.get("reason") or ""))

    def test_chg_even_when_accel_null(self) -> None:
        # 有前一日；下跌腿/上涨腿样本短 → accel null，chg 仍有
        items = [
            _row("2026-01-07", -0.5, -0.6, 10.5),  # 前一日
            _row("2026-01-08", -1.2, -1.0, 10.0),
            _row("2026-01-09", -1.1, -1.0, 9.0),  # 谷
            _row("2026-01-10", -0.9, -1.0, 9.5),  # 金叉
        ]
        out = analyze_prior_below(
            items, 3, signal=SIGNAL_UNDER_CROSS, min_bars=3
        )
        self.assertTrue(out["found"])
        self.assertEqual(out["beg"], "2026-01-07")
        self.assertEqual(out["end"], "2026-01-10")
        self.assertEqual(out["trough_date"], "2026-01-09")
        # 下跌腿 01-07→09 共 3 根可出 accel；上涨腿 09→10 仅 2 根 → up null
        self.assertIsNone(out["up_accel"])
        self.assertAlmostEqual(out["down_chg"], 9.0 / 10.5 - 1.0, places=6)
        self.assertAlmostEqual(out["up_chg"], 9.5 / 9.0 - 1.0, places=6)
        self.assertIsNone(out["up_edge"])
        self.assertIsNone(out["up_mean_abs_dif"])

    def test_up_leg_relative_vs_index(self) -> None:
        # 窗扩后谷=01-07；上涨腿日收益 01-08,01-09,01-10
        items = [
            _row("2026-01-05", -0.5, -0.6, 11.0),
            _row("2026-01-06", -1.2, -1.0, 10.0),
            _row("2026-01-07", -1.3, -1.0, 8.0),  # 谷
            _row("2026-01-08", -1.25, -1.0, 8.05),
            _row("2026-01-09", -1.15, -1.0, 8.1),
            _row("2026-01-10", -1.05, -1.0, 9.5),  # 即将
        ]
        # 指数匀速涨：每天 +1%（相对前收）
        index_closes = {
            "2026-01-07": 100.0,
            "2026-01-08": 101.0,
            "2026-01-09": 102.01,
            "2026-01-10": 103.0301,
        }
        out = analyze_prior_below(
            items,
            5,
            signal=SIGNAL_UNDER_NEAR,
            min_bars=3,
            min_log_move=1e-6,
            index_closes=index_closes,
        )
        self.assertTrue(out["found"])
        self.assertEqual(out["trough_date"], "2026-01-07")
        self.assertIsNotNone(out["up_edge"])
        self.assertIsNotNone(out["up_mean_abs_dif"])
        # 手算三日 dif 之和 / 均值绝对值
        rs = [
            8.05 / 8.0 - 1.0,
            8.1 / 8.05 - 1.0,
            9.5 / 8.1 - 1.0,
        ]
        rb = [0.01, 0.01, 0.01]
        difs = [a - b for a, b in zip(rs, rb)]
        self.assertAlmostEqual(out["up_edge"], sum(difs), places=6)
        self.assertAlmostEqual(
            out["up_mean_abs_dif"],
            sum(abs(d) for d in difs) / len(difs),
            places=6,
        )
        self.assertEqual(out["up"]["relative_count"], 3)


class LegRelativeTests(unittest.TestCase):
    def test_empty_without_index(self) -> None:
        items = [_row("2026-01-08", -1.0, -0.5, 10.0), _row("2026-01-09", -0.9, -1.0, 11.0)]
        out = leg_relative_vs_index(items, 0, 1, None)
        self.assertIsNone(out["edge"])
        self.assertEqual(out["count"], 0)


if __name__ == "__main__":
    unittest.main()
