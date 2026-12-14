"""均线斜率穿零 / 站稳均线纯函数单测。"""

from __future__ import annotations

import unittest

from analysis.average_line.signals import (
    SIGNAL_CROSS,
    SIGNAL_HOLD,
    classify_for_type,
    classify_ma_signals,
)


def _row(
    date: str,
    *,
    close: float,
    slopes: dict[int, float],
    diffs: dict[int, float] | None = None,
    mas: dict[int, float] | None = None,
) -> dict:
    out: dict = {"date": date, "close": close}
    for p, slope in slopes.items():
        out[f"slope_{p}"] = slope
        diff = (diffs or {}).get(p)
        if diff is None:
            diff = 0.0
        out[f"diff_{p}"] = diff
        ma = (mas or {}).get(p)
        if ma is None:
            ma = close - diff
        out[f"ma{p}"] = ma
    return out


class ClassifyMaSignalsTests(unittest.TestCase):
    def test_slope_cross_with_neg_streak(self) -> None:
        # 连续 3 日 slope<0 后穿零
        items = [
            _row("2026-01-06", close=10.0, slopes={5: -0.003, 10: 0.001, 20: 0.0, 60: 0.0}),
            _row("2026-01-07", close=10.0, slopes={5: -0.002, 10: 0.001, 20: 0.0, 60: 0.0}),
            _row("2026-01-08", close=10.0, slopes={5: -0.001, 10: 0.001, 20: 0.0, 60: 0.0}),
            _row("2026-01-09", close=10.0, slopes={5: 0.0001, 10: 0.001, 20: 0.0, 60: 0.0}),
        ]
        out = classify_ma_signals(items, periods=(5, 10, 20, 60))
        self.assertTrue(out["cross_matched"])
        self.assertIn(5, out["cross_periods"])
        self.assertEqual(out["primary"], SIGNAL_CROSS)
        detail5 = next(d for d in out["periods"] if d["period"] == 5)
        self.assertTrue(detail5["slope_cross"])
        self.assertEqual(detail5["neg_streak_before"], 3)
        self.assertEqual(detail5["slope_side"], "above")
        self.assertEqual(detail5["side_streak"], 1)

    def test_not_cross_shows_side_streak(self) -> None:
        items = [
            _row("2026-01-07", close=10.0, slopes={5: -0.002, 10: -0.001, 20: -0.001, 60: -0.001}),
            _row("2026-01-08", close=10.0, slopes={5: -0.0015, 10: -0.001, 20: -0.001, 60: -0.001}),
            _row("2026-01-09", close=10.0, slopes={5: -0.001, 10: -0.001, 20: -0.001, 60: -0.001}),
        ]
        out = classify_ma_signals(items, periods=(5, 10, 20, 60))
        self.assertFalse(out["cross_matched"])
        detail5 = next(d for d in out["periods"] if d["period"] == 5)
        self.assertFalse(detail5["slope_cross"])
        self.assertEqual(detail5["slope_side"], "below")
        self.assertEqual(detail5["side_streak"], 3)
        self.assertIsNone(detail5["neg_streak_before"])

    def test_hold_ok_diff_sum(self) -> None:
        # 周期 5：最近 5 根 diff 之和 ≥ 0
        items = []
        for i, d in enumerate(["01", "02", "03", "04", "05", "06"]):
            # 前几日任意斜率；最后一日不穿零
            items.append(
                _row(
                    f"2026-01-{d}",
                    close=10.0,
                    slopes={5: -0.001, 10: -0.001, 20: -0.001, 60: -0.001},
                    diffs={5: 0.1 if i >= 1 else -0.05, 10: -1.0, 20: -1.0, 60: -1.0},
                )
            )
        out = classify_ma_signals(items, periods=(5, 10, 20, 60))
        self.assertTrue(out["hold_matched"])
        self.assertIn(5, out["hold_periods"])
        self.assertIn(SIGNAL_HOLD, out["signals"])
        detail5 = next(d for d in out["periods"] if d["period"] == 5)
        self.assertTrue(detail5["hold_ok"])
        self.assertIsNotNone(detail5["diff_sum"])
        self.assertGreaterEqual(float(detail5["diff_sum"]), 0.0)

    def test_classify_for_type_isolates(self) -> None:
        items = [
            _row("2026-01-08", close=10.0, slopes={5: -0.001, 10: 0.0, 20: 0.0, 60: 0.0}, diffs={5: 0.2}),
            _row("2026-01-09", close=10.0, slopes={5: 0.001, 10: 0.0, 20: 0.0, 60: 0.0}, diffs={5: 0.2}),
        ]
        # 只有 2 根，hold(N=5) 不成立；cross 成立
        full = classify_ma_signals(items, periods=(5,))
        self.assertTrue(full["cross_matched"])
        self.assertFalse(full["hold_matched"])

        only_cross = classify_for_type(full, "cross")
        self.assertTrue(only_cross["matched"])
        self.assertEqual(only_cross["primary"], SIGNAL_CROSS)

        only_hold = classify_for_type(full, "hold")
        self.assertFalse(only_hold["matched"])
        self.assertIsNone(only_hold["primary"])

        all_view = classify_for_type(full, "all")
        self.assertTrue(all_view["matched"])
        self.assertEqual(all_view["primary"], SIGNAL_CROSS)

    def test_both_can_match(self) -> None:
        items = []
        for i, d in enumerate(["01", "02", "03", "04", "05", "06"]):
            slope5 = -0.001 if i < 5 else 0.001
            prev_needed = -0.002 if i == 4 else slope5
            # i=4: slope still neg; i=5: cross
            items.append(
                _row(
                    f"2026-01-{d}",
                    close=10.0,
                    slopes={
                        5: slope5 if i != 4 else prev_needed,
                        10: 0.0,
                        20: 0.0,
                        60: 0.0,
                    },
                    diffs={5: 0.05, 10: -1.0, 20: -1.0, 60: -1.0},
                )
            )
        # Fix day 5 (index 4) and day 6 for clean cross: day5 slope<0, day6 >=0
        items[4] = _row(
            "2026-01-05",
            close=10.0,
            slopes={5: -0.001, 10: 0.0, 20: 0.0, 60: 0.0},
            diffs={5: 0.05, 10: -1.0, 20: -1.0, 60: -1.0},
        )
        items[5] = _row(
            "2026-01-06",
            close=10.0,
            slopes={5: 0.001, 10: 0.0, 20: 0.0, 60: 0.0},
            diffs={5: 0.05, 10: -1.0, 20: -1.0, 60: -1.0},
        )
        out = classify_ma_signals(items, periods=(5, 10, 20, 60))
        self.assertTrue(out["cross_matched"])
        self.assertTrue(out["hold_matched"])
        self.assertEqual(out["signals"], [SIGNAL_CROSS, SIGNAL_HOLD])


if __name__ == "__main__":
    unittest.main()
