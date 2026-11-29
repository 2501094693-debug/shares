from __future__ import annotations

import unittest

from analysis.macd.rank import (
    DEFAULT_WEIGHTS,
    FEATURE_KEYS,
    MIXED_FEATURES,
    RULE_FEATURES,
    apply_rank_scores,
    average_ranks,
    close_cheap_z,
    derive_features,
    feature_ic,
    fit_weights,
    near_trough_pref_z,
    normalize_weights,
    quiet_board_z,
    span_compact_z,
    spearman,
)


def _row(
    *,
    day: str,
    code: str,
    down_chg: float = 0.0,
    up_chg: float = 0.0,
    up_edge: float = 0.0,
    label: float | None = 0.0,
    valid: bool = True,
    open_ended: bool = False,
    extrema_span_pct: float | None = None,
    extrema_closer: str | None = None,
    limit_up_count: int | None = None,
    broken_count: int | None = None,
    close_rank: int | None = None,
    close_rank_n: int | None = None,
) -> dict:
    return {
        "signal_day": day,
        "code": code,
        "down_chg": down_chg,
        "up_chg": up_chg,
        "up_edge": up_edge,
        "max_close_gain": label,
        "valid": valid,
        "open_ended": open_ended,
        "extrema_span_pct": extrema_span_pct,
        "extrema_closer": extrema_closer,
        "limit_up_count": limit_up_count,
        "broken_count": broken_count,
        "close_rank": close_rank,
        "close_rank_n": close_rank_n,
    }


def _dataset(days: int = 12, per_day: int = 6) -> list[dict]:
    """标签只由 deep_drop 驱动，edge_over_up 无波动。"""
    rows: list[dict] = []
    for d in range(days):
        day = f"2026-03-{d + 1:02d}"
        for j in range(per_day):
            rows.append(
                _row(
                    day=day,
                    code=f"{j:06d}",
                    down_chg=-0.01 * (j + 1),  # deep_drop = 0.01*(j+1) 递增
                    up_chg=0.0,
                    up_edge=0.05,  # edge_over_up 恒定 → 无波动被跳过
                    label=0.02 * j,
                )
            )
    return rows


class TestDerive(unittest.TestCase):
    def test_deep_drop_and_edge_over_up(self) -> None:
        f = derive_features({"down_chg": -0.20, "up_chg": 0.05, "up_edge": 0.06})
        self.assertAlmostEqual(f["deep_drop"], 0.15)  # 0.20 - 0.05
        self.assertAlmostEqual(f["edge_over_up"], 0.01)  # 0.06 - 0.05

    def test_missing_inputs(self) -> None:
        f = derive_features({"down_chg": None, "up_chg": 0.05, "up_edge": 0.06})
        self.assertIsNone(f["deep_drop"])
        self.assertAlmostEqual(f["edge_over_up"], 0.01)
        f2 = derive_features({"down_chg": -0.2, "up_chg": 0.05, "up_edge": None})
        self.assertAlmostEqual(f2["deep_drop"], 0.15)
        self.assertIsNone(f2["edge_over_up"])

    def test_rule_features_present(self) -> None:
        f = derive_features(
            {
                "down_chg": -0.1,
                "up_chg": 0.02,
                "up_edge": 0.03,
                "extrema_span_pct": 0.15,
                "extrema_closer": "trough",
                "limit_up_count": 0,
                "broken_count": 0,
                "close_rank": 400,
                "close_rank_n": 480,
            }
        )
        for key in RULE_FEATURES:
            self.assertIn(key, f)
            self.assertIsNotNone(f[key])


class TestRuleZ(unittest.TestCase):
    def test_span_compact_threshold(self) -> None:
        self.assertAlmostEqual(span_compact_z(0.0) or 0, 1.0)
        self.assertAlmostEqual(span_compact_z(0.15) or 0, 0.5)
        self.assertAlmostEqual(span_compact_z(0.30) or 0, 0.0)
        self.assertAlmostEqual(span_compact_z(0.60) or 0, -1.0)
        self.assertAlmostEqual(span_compact_z(0.90) or 0, -1.0)
        self.assertIsNone(span_compact_z(None))

    def test_quiet_board_levels(self) -> None:
        self.assertEqual(quiet_board_z(0), 1.0)
        self.assertEqual(quiet_board_z(1), 0.0)
        self.assertEqual(quiet_board_z(2), -1.0)
        self.assertEqual(quiet_board_z(5), -1.0)
        self.assertIsNone(quiet_board_z(None))

    def test_close_cheap_midpoint(self) -> None:
        # 名次越后越好；中位 pct=0.5 → 0
        self.assertAlmostEqual(close_cheap_z(1, 481) or 0, -1.0)
        self.assertAlmostEqual(close_cheap_z(241, 481) or 0, 0.0, places=3)
        self.assertAlmostEqual(close_cheap_z(481, 481) or 0, 1.0)
        self.assertGreater(close_cheap_z(400, 480) or 0, 0.0)
        self.assertLess(close_cheap_z(100, 480) or 0, 0.0)
        self.assertIsNone(close_cheap_z(None, 480))

    def test_near_trough_and_peak_exception(self) -> None:
        self.assertEqual(near_trough_pref_z("trough", span_pct=0.5, touch=3), 1.0)
        # 近峰 + 大跨度 + 多炒作 → 偏负
        low = near_trough_pref_z("peak", span_pct=0.50, touch=3)
        self.assertIsNotNone(low)
        self.assertLess(low or 0, 0.0)
        # 近峰 + 紧凑 + 无炒作 → 高分
        high = near_trough_pref_z("peak", span_pct=0.10, touch=0)
        self.assertIsNotNone(high)
        self.assertGreater(high or 0, 0.9)
        # 近峰紧凑但炒过两次 → 只得紧凑抬升
        mid = near_trough_pref_z("peak", span_pct=0.10, touch=2)
        self.assertAlmostEqual(mid or 0, 0.4)  # -0.5 + 0.9
        # 近峰跨度大即使无炒作也不抬升
        wide_quiet = near_trough_pref_z("peak", span_pct=0.50, touch=0)
        self.assertAlmostEqual(wide_quiet or 0, -0.5)
        self.assertIsNone(near_trough_pref_z(None, span_pct=0.1, touch=0))


class TestRanks(unittest.TestCase):
    def test_average_ranks_ties(self) -> None:
        self.assertEqual(average_ranks([10.0, 20.0, 20.0, 30.0]), [0.0, 1.5, 1.5, 3.0])

    def test_spearman_monotonic(self) -> None:
        self.assertAlmostEqual(spearman([1, 2, 3, 4], [4, 3, 2, 1]) or 0.0, -1.0)
        self.assertAlmostEqual(spearman([1, 2, 3, 4], [10, 20, 30, 40]) or 0.0, 1.0)

    def test_spearman_flat_returns_none(self) -> None:
        self.assertIsNone(spearman([1, 1, 1, 1], [1, 2, 3, 4]))


class TestWeights(unittest.TestCase):
    def test_default_block_split(self) -> None:
        w = normalize_weights(DEFAULT_WEIGHTS)
        self.assertAlmostEqual(sum(abs(v) for v in w.values()), 1.0, places=3)
        old = sum(abs(w[k]) for k in MIXED_FEATURES)
        new = sum(abs(w[k]) for k in RULE_FEATURES)
        self.assertAlmostEqual(old, 0.30, places=3)
        self.assertAlmostEqual(new, 0.70, places=3)
        self.assertAlmostEqual(w["deep_drop"], 0.15, places=3)
        self.assertAlmostEqual(w["span_compact"], 0.20, places=3)

    def test_normalize_keeps_fixed_rules(self) -> None:
        w = normalize_weights({"deep_drop": 2.0, "bogus": 9.0, "edge_over_up": 0})
        self.assertEqual(set(w), set(FEATURE_KEYS))
        self.assertAlmostEqual(w["deep_drop"], 0.30, places=3)
        self.assertNotIn("bogus", w)
        self.assertAlmostEqual(w["quiet_board"], 0.15, places=3)

    def test_normalize_falls_back_to_default(self) -> None:
        w = normalize_weights({})
        self.assertEqual(set(w), set(FEATURE_KEYS))


class TestApplyRankScores(unittest.TestCase):
    def test_cross_section_ordering(self) -> None:
        rows = [
            _row(day="2026-03-02", code="000001", down_chg=-0.05, up_chg=0.05, up_edge=0.05),
            _row(day="2026-03-02", code="000002", down_chg=-0.10, up_chg=0.04, up_edge=0.06),
            _row(day="2026-03-02", code="000003", down_chg=-0.20, up_chg=0.02, up_edge=0.10),
        ]
        apply_rank_scores(rows, weights=DEFAULT_WEIGHTS, stats={})
        scores = [r["rank_score"] for r in rows]
        self.assertGreater(scores[2], scores[1])
        self.assertGreater(scores[1], scores[0])
        for row in rows:
            self.assertGreaterEqual(row["rank_score"], 0.0)
            self.assertLessEqual(row["rank_score"], 100.0)
            self.assertEqual(set(row["rank_parts"]), set(FEATURE_KEYS))
            self.assertIn("deep_drop", row)

    def test_single_row_without_structure_is_neutral(self) -> None:
        rows = [_row(day="2026-03-02", code="000001", down_chg=-0.2, up_chg=0.05, up_edge=0.2)]
        apply_rank_scores(rows, weights=DEFAULT_WEIGHTS, stats={})
        self.assertAlmostEqual(rows[0]["rank_score"], 50.0)

    def test_missing_factor_stays_neutral(self) -> None:
        rows = [
            _row(day="2026-03-02", code="000001", down_chg=-0.20, up_chg=0.05),
            _row(day="2026-03-02", code="000002", down_chg=None, up_chg=0.05),
            _row(day="2026-03-02", code="000003", down_chg=-0.05, up_chg=0.05),
        ]
        apply_rank_scores(rows, weights={"deep_drop": 1.0}, stats={})
        self.assertAlmostEqual(rows[1]["rank_parts"]["deep_drop"], 0.0)
        # 仅旧块有信息时结构 z=0，缺因子行仍接近中性但会受固定规则权重影响→仍为 50
        self.assertAlmostEqual(rows[1]["rank_score"], 50.0)
        self.assertGreater(rows[0]["rank_score"], rows[1]["rank_score"])
        self.assertLess(rows[2]["rank_score"], rows[1]["rank_score"])

    def test_direction_deep_drop_better(self) -> None:
        rows = [
            _row(day="2026-03-02", code="A", down_chg=-0.05, up_chg=0.02),
            _row(day="2026-03-02", code="B", down_chg=-0.15, up_chg=0.02),
        ]
        apply_rank_scores(rows, weights={"deep_drop": 1.0}, stats={})
        self.assertGreater(rows[1]["rank_score"], rows[0]["rank_score"])

    def test_direction_edge_over_up_better(self) -> None:
        rows = [
            _row(day="2026-03-02", code="A", up_edge=0.03, up_chg=0.05),
            _row(day="2026-03-02", code="B", up_edge=0.10, up_chg=0.05),
        ]
        apply_rank_scores(rows, weights={"edge_over_up": 1.0}, stats={})
        self.assertGreater(rows[1]["rank_score"], rows[0]["rank_score"])

    def test_pool_stats_pull_toward_absolute_level(self) -> None:
        stats = {"deep_drop": {"median": 0.0, "scale": 0.01, "n": 100}}
        rows = [
            _row(day="2026-03-02", code="A", down_chg=-0.20, up_chg=0.02),
            _row(day="2026-03-02", code="B", down_chg=-0.10, up_chg=0.02),
        ]
        apply_rank_scores(rows, weights={"deep_drop": 1.0}, stats=stats)
        # 旧块只占 30%，极端 deep_drop 不再轻松到 90+，但仍应明显高于另一只
        self.assertGreater(rows[0]["rank_score"], rows[1]["rank_score"])
        self.assertGreater(rows[0]["rank_score"], 50.0)

    def test_structure_good_beats_bad(self) -> None:
        good = _row(
            day="2026-03-02",
            code="GOOD",
            down_chg=-0.10,
            up_chg=0.02,
            up_edge=0.03,
            extrema_span_pct=0.10,
            extrema_closer="trough",
            limit_up_count=0,
            broken_count=0,
            close_rank=400,
            close_rank_n=480,
        )
        bad = _row(
            day="2026-03-02",
            code="BAD",
            down_chg=-0.10,
            up_chg=0.02,
            up_edge=0.03,
            extrema_span_pct=0.55,
            extrema_closer="peak",
            limit_up_count=3,
            broken_count=2,
            close_rank=20,
            close_rank_n=480,
        )
        rows = [good, bad]
        apply_rank_scores(rows, weights=DEFAULT_WEIGHTS, stats={})
        self.assertGreater(rows[0]["rank_score"], rows[1]["rank_score"])
        self.assertEqual(set(rows[0]["rank_parts"]), set(FEATURE_KEYS))

    def test_near_peak_compact_quiet_can_score_high(self) -> None:
        near_trough = _row(
            day="2026-03-02",
            code="T",
            extrema_span_pct=0.10,
            extrema_closer="trough",
            limit_up_count=0,
            broken_count=0,
            close_rank=240,
            close_rank_n=480,
        )
        near_peak_ok = _row(
            day="2026-03-02",
            code="P",
            extrema_span_pct=0.10,
            extrema_closer="peak",
            limit_up_count=0,
            broken_count=0,
            close_rank=240,
            close_rank_n=480,
        )
        near_peak_wide = _row(
            day="2026-03-02",
            code="W",
            extrema_span_pct=0.50,
            extrema_closer="peak",
            limit_up_count=0,
            broken_count=0,
            close_rank=240,
            close_rank_n=480,
        )
        rows = [near_trough, near_peak_ok, near_peak_wide]
        apply_rank_scores(rows, weights=DEFAULT_WEIGHTS, stats={})
        self.assertGreater(rows[1]["rank_parts"]["near_trough_pref"], 0.9)
        self.assertLess(rows[2]["rank_parts"]["near_trough_pref"], 0.0)
        self.assertGreater(rows[1]["rank_score"], rows[2]["rank_score"])


class TestFitWeights(unittest.TestCase):
    def test_recovers_dominant_factor(self) -> None:
        fit = fit_weights(_dataset())
        self.assertEqual(fit["source"], "fit")
        self.assertIn("deep_drop", fit["weights"])
        # 旧块合计 0.30；主导因子应吃满旧块
        self.assertAlmostEqual(fit["weights"]["deep_drop"], 0.30, places=2)
        self.assertEqual(fit["ic"]["deep_drop"]["days"], 12)
        for key in RULE_FEATURES:
            self.assertIn(key, fit["weights"])

    def test_falls_back_when_too_few_days(self) -> None:
        fit = fit_weights(_dataset(days=3))
        self.assertEqual(fit["source"], "default")
        self.assertEqual(fit["weights"], normalize_weights(DEFAULT_WEIGHTS))

    def test_excludes_invalid_and_open_ended(self) -> None:
        rows = _dataset(days=12)
        rows[0]["valid"] = False
        rows[1]["open_ended"] = True
        fit = fit_weights(rows)
        self.assertEqual(fit["rows"], len(rows) - 2)

    def test_feature_ic_needs_min_samples(self) -> None:
        rows = _dataset(days=12, per_day=4)
        ic = feature_ic(rows, keys=("deep_drop",), min_samples=5)
        self.assertEqual(ic["deep_drop"]["days"], 0)


if __name__ == "__main__":
    unittest.main()
