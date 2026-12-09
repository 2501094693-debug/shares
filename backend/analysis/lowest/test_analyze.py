"""前低/前高贴近：纯函数单测。"""

from __future__ import annotations

import unittest
from typing import Any

from analysis.lowest.analyze import (
    analyze_near_extrema_on_bars,
    analyze_near_extrema_range_on_bars,
    best_near_extrema,
    normalize_side,
    normalize_threshold,
)
from analysis.lowest.screen import assemble_days


def _bar(day: str, *, o: float, h: float, l: float, c: float) -> dict[str, Any]:
    return {
        "date": day,
        "time": day,
        "open": o,
        "high": h,
        "low": l,
        "close": c,
        "volume": 1000.0,
    }


def _valley_then_peak_series() -> list[dict[str, Any]]:
    """构造明显谷→峰→回落贴近谷的序列。

    前段下行到谷 10，再上行到峰 20，最后回到约 10.2（贴谷）。
    """
    bars: list[dict[str, Any]] = []
    prices = [20, 18, 16, 14, 12, 10, 11, 13, 15, 17, 19, 20, 18, 16, 14, 12, 10.2]
    for i, p in enumerate(prices):
        day = f"2024-01-{i + 1:02d}"
        bars.append(_bar(day, o=p, h=p + 0.3, l=p - 0.3, c=p))
    return bars


class NormalizeTests(unittest.TestCase):
    def test_threshold_ok(self) -> None:
        self.assertAlmostEqual(normalize_threshold(0.03), 0.03)

    def test_threshold_bad(self) -> None:
        with self.assertRaises(ValueError):
            normalize_threshold(0.5)

    def test_side(self) -> None:
        self.assertEqual(normalize_side("trough"), "trough")
        with self.assertRaises(ValueError):
            normalize_side("x")


class BestNearTests(unittest.TestCase):
    def test_within_threshold(self) -> None:
        points = [
            {
                "type": "trough",
                "date": "2024-01-06",
                "price": 10.0,
                "span_days": 5,
                "score": 80,
                "left_gap": 0.2,
                "right_gap": 0.15,
                "gap_mean": 0.175,
                "gap_max": 0.2,
                "score_gap": 8.0,
                "left_date": "2024-01-03",
                "right_date": "2024-01-10",
            },
            {"type": "trough", "date": "2024-01-01", "price": 9.0, "span_days": 3, "score": 50},
        ]
        hit = best_near_extrema(points, [("close", 10.2)], threshold=0.03)
        assert hit is not None
        self.assertEqual(hit["date"], "2024-01-06")
        self.assertAlmostEqual(hit["dist_rel"], 0.02, places=6)
        self.assertEqual(hit["ref"], "close")
        self.assertAlmostEqual(hit["gap_max"], 0.2, places=6)
        self.assertEqual(hit["left_date"], "2024-01-03")
        self.assertEqual(hit["right_date"], "2024-01-10")

    def test_outside_threshold(self) -> None:
        points = [{"type": "trough", "date": "2024-01-06", "price": 10.0}]
        self.assertIsNone(
            best_near_extrema(points, [("close", 10.5)], threshold=0.03)
        )

    def test_low_beats_close_when_closer(self) -> None:
        points = [{"type": "trough", "date": "2024-01-06", "price": 10.0, "score": 1}]
        hit = best_near_extrema(
            points,
            [("close", 10.4), ("low", 10.1)],
            threshold=0.05,
        )
        assert hit is not None
        self.assertEqual(hit["ref"], "low")
        self.assertAlmostEqual(hit["dist_rel"], 0.01, places=6)

    def test_prefer_nearer_date_on_tie(self) -> None:
        points = [
            {"type": "peak", "date": "2024-01-01", "price": 20.0},
            {"type": "peak", "date": "2024-02-01", "price": 20.0},
        ]
        hit = best_near_extrema(points, [("close", 20.0)], threshold=0.03)
        assert hit is not None
        self.assertEqual(hit["date"], "2024-02-01")


class AnalyzeOnBarsTests(unittest.TestCase):
    def test_hit_trough_by_close(self) -> None:
        bars = _valley_then_peak_series()
        # 强制末收贴近谷：末 bar close≈谷
        bars[-1]["close"] = 10.2
        bars[-1]["low"] = 10.15
        bars[-1]["high"] = 10.4
        out = analyze_near_extrema_on_bars(
            bars,
            threshold=0.03,
            layers=1,
            lookback_bars=50,
            side="all",
            code="000001",
            use_gate=False,
        )
        self.assertTrue(out["hit"])
        self.assertIn(out["side"], ("trough", "both"))
        assert out["trough"] is not None
        self.assertLessEqual(float(out["trough"]["dist_rel"]), 0.03)

    def test_hit_peak_by_high(self) -> None:
        # 末段贴近峰：构造上行后停在峰附近
        bars: list[dict[str, Any]] = []
        prices = [10, 12, 14, 16, 18, 20, 18, 16, 14, 12, 10, 12, 14, 16, 18, 19.7]
        for i, p in enumerate(prices):
            day = f"2024-03-{i + 1:02d}"
            bars.append(_bar(day, o=p, h=p + 0.2, l=p - 0.2, c=p))
        bars[-1]["high"] = 20.0
        bars[-1]["close"] = 19.7
        out = analyze_near_extrema_on_bars(
            bars,
            threshold=0.03,
            layers=1,
            lookback_bars=50,
            side="peak",
            code="000002",
            use_gate=False,
        )
        self.assertTrue(out["hit"])
        self.assertEqual(out["side"], "peak")
        assert out["peak"] is not None

    def test_side_filter_trough_only(self) -> None:
        bars = _valley_then_peak_series()
        bars[-1]["close"] = 10.2
        bars[-1]["high"] = 19.5  # 即使 high 贴近峰，side=trough 也不算贴峰
        out = analyze_near_extrema_on_bars(
            bars,
            threshold=0.03,
            layers=1,
            lookback_bars=50,
            side="trough",
            use_gate=False,
        )
        self.assertTrue(out["hit"])
        self.assertIsNone(out["peak"])
        self.assertIsNotNone(out["trough"])

    def test_allow_today_as_extrema(self) -> None:
        # V 形：中间高、两端低，最新日本身就是谷
        bars = [
            _bar("2024-05-01", o=12, h=12.2, l=11.8, c=12),
            _bar("2024-05-02", o=13, h=13.2, l=12.8, c=13),
            _bar("2024-05-03", o=14, h=14.2, l=13.8, c=14),
            _bar("2024-05-04", o=13, h=13.2, l=12.8, c=13),
            _bar("2024-05-05", o=10, h=10.2, l=9.8, c=10),
        ]
        out = analyze_near_extrema_on_bars(
            bars,
            threshold=0.03,
            layers=1,
            lookback_bars=20,
            side="trough",
            use_gate=False,
        )
        self.assertTrue(out["hit"])
        assert out["trough"] is not None
        self.assertEqual(out["trough"]["date"], "2024-05-05")

    def test_asof_truncates(self) -> None:
        bars = _valley_then_peak_series()
        out = analyze_near_extrema_on_bars(
            bars,
            asof="2024-01-06",
            threshold=0.03,
            layers=1,
            lookback_bars=50,
            side="trough",
            use_gate=False,
        )
        self.assertEqual(out["date"], "2024-01-06")

    def test_gate_blocks_short_history(self) -> None:
        bars = _valley_then_peak_series()
        bars[-1]["close"] = 10.2
        out = analyze_near_extrema_on_bars(
            bars,
            threshold=0.03,
            layers=1,
            lookback_bars=50,
            side="trough",
            use_gate=True,
            min_prior_sessions=60,
        )
        self.assertFalse(out["hit"])
        self.assertFalse((out.get("gate") or {}).get("passed"))


class RangeOnBarsTests(unittest.TestCase):
    def test_range_collects_hits(self) -> None:
        bars = _valley_then_peak_series()
        # 末几日贴近谷，应有命中
        out = analyze_near_extrema_range_on_bars(
            bars,
            "2024-01-14",
            "2024-01-17",
            threshold=0.05,
            layers=1,
            lookback_bars=50,
            side="trough",
            code="000001",
            use_gate=False,
        )
        self.assertGreaterEqual(out["day_count"], 1)
        self.assertEqual(out["hit_count"], len(out["hits"]))
        for row in out["hits"]:
            self.assertTrue(row["hit"])
            self.assertGreaterEqual(row["date"], "2024-01-14")
            self.assertLessEqual(row["date"], "2024-01-17")


class AssembleDaysTests(unittest.TestCase):
    def test_bucket_by_date(self) -> None:
        hits = [
            {"code": "1", "date": "2024-01-02", "dist_rel": 0.02, "side": "trough", "trough": {}},
            {"code": "2", "date": "2024-01-01", "dist_rel": 0.01, "side": "peak", "peak": {}},
            {"code": "3", "date": "2024-01-02", "dist_rel": 0.01, "side": "both", "trough": {}, "peak": {}},
        ]
        days = assemble_days(hits)
        self.assertEqual([d["date"] for d in days], ["2024-01-01", "2024-01-02"])
        self.assertEqual(days[1]["hit_count"], 2)
        self.assertEqual(days[1]["items"][0]["code"], "3")  # 更小 dist


if __name__ == "__main__":
    unittest.main()
