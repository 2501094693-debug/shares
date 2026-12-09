"""门控：仅前低/前高真实间隔。"""

from __future__ import annotations

import unittest
from datetime import date, timedelta
from typing import Any

from analysis.lowest.gate import (
    evaluate_gate,
    evaluate_side_gate,
    prior_extreme_gap,
)


def _bar(day: str, c: float) -> dict[str, Any]:
    return {
        "date": day,
        "time": day,
        "open": c,
        "high": c + 0.1,
        "low": c - 0.1,
        "close": c,
        "volume": 1000.0,
    }


def _days(n: int, start: str = "2020-01-01") -> list[str]:
    y, m, d = (int(x) for x in start.split("-"))
    cur = date(y, m, d)
    out: list[str] = []
    for _ in range(n):
        out.append(cur.isoformat())
        cur += timedelta(days=1)
    return out


class PriorExtremeGapTests(unittest.TestCase):
    def test_sessions_full_not_capped(self) -> None:
        days = _days(100)
        bars = [_bar(days[i], 20.0) for i in range(100)]
        bars[10]["close"] = 5.0
        bars[99]["close"] = 10.0
        prior = prior_extreme_gap(bars, 99, series="close", kind="lower")
        self.assertFalse(prior["no_prior"])
        self.assertEqual(prior["sessions"], 99 - 10)
        self.assertEqual(prior["gap"], 99 - 10 - 1)
        self.assertEqual(prior["prior_date"], days[10])
        self.assertGreater(prior["sessions"], 60)

    def test_no_prior_lower(self) -> None:
        days = _days(80)
        bars = [_bar(days[i], 100.0 - i) for i in range(80)]
        prior = prior_extreme_gap(bars, 79, series="close", kind="lower")
        self.assertTrue(prior["no_prior"])
        self.assertEqual(prior["sessions"], 79)

    def test_yesterday_lower_sessions_one(self) -> None:
        days = _days(10)
        bars = [_bar(days[i], 10.0) for i in range(10)]
        bars[8]["close"] = 9.0
        bars[9]["close"] = 10.0
        prior = prior_extreme_gap(bars, 9, series="close", kind="lower")
        self.assertEqual(prior["sessions"], 1)
        self.assertEqual(prior["gap"], 0)


class SideGateTests(unittest.TestCase):
    def test_prior_sessions_pass(self) -> None:
        days = _days(120)
        bars = [_bar(days[i], 200.0 - i) for i in range(120)]
        g = evaluate_side_gate(
            bars,
            119,
            side="trough",
            min_prior_sessions=60,
        )
        self.assertTrue(g["passed"])
        self.assertTrue(g["a_prior"]["passed"])
        self.assertEqual(g["reason"], "prior_lower")
        self.assertNotIn("b_percentile", g)

    def test_short_prior_fail_even_if_near_bottom(self) -> None:
        """昨天更低 → 不过门；不再有分位后门控兜底。"""
        days = _days(100)
        bars = [_bar(days[i], 50.0) for i in range(100)]
        bars[98]["close"] = 1.0
        bars[99]["close"] = 2.0
        g = evaluate_side_gate(
            bars,
            99,
            side="trough",
            min_prior_sessions=60,
        )
        self.assertFalse(g["passed"])
        self.assertEqual(g["a_prior"]["sessions"], 1)

    def test_insufficient_history(self) -> None:
        days = _days(40)
        bars = [_bar(days[i], 40.0 - i) for i in range(40)]
        g = evaluate_side_gate(
            bars,
            39,
            side="trough",
            min_prior_sessions=60,
        )
        self.assertFalse(g["passed"])


class EvaluateGateTests(unittest.TestCase):
    def test_use_gate_false(self) -> None:
        days = _days(10)
        bars = [_bar(days[i], 10.0) for i in range(10)]
        g = evaluate_gate(bars, side="trough", use_gate=False)
        self.assertTrue(g["passed"])
        self.assertTrue(g["compute_extrema"])
        self.assertTrue(g["allow_trough"])

    def test_all_requires_either_side(self) -> None:
        days = _days(120)
        bars = [_bar(days[i], 200.0 - i) for i in range(120)]
        g = evaluate_gate(
            bars,
            side="all",
            min_prior_sessions=60,
            use_gate=True,
        )
        self.assertTrue(g["allow_trough"])
        self.assertTrue(g["compute_extrema"])


if __name__ == "__main__":
    unittest.main()
