"""成交量 z 全市场按日聚合单测。"""

from __future__ import annotations

import unittest

from analysis.ratio.analyze import analyze_volume_z_on_bars
from analysis.ratio.screen import assemble_days


class AssembleDaysTests(unittest.TestCase):
    def test_split_by_date_and_side(self) -> None:
        over = [
            {"code": "000002", "date": "2024-01-03", "z": 3.1},
            {"code": "600519", "date": "2024-01-02", "z": 4.2},
            {"code": "000001", "date": "2024-01-02", "z": 5.0},
        ]
        under = [
            {"code": "601398", "date": "2024-01-02", "z": -3.5},
            {"code": "600036", "date": "2024-01-03", "z": -4.1},
        ]
        days = assemble_days(over, under)
        self.assertEqual([d["date"] for d in days], ["2024-01-02", "2024-01-03"])
        self.assertEqual(days[0]["over_count"], 2)
        self.assertEqual(days[0]["under_count"], 1)
        self.assertEqual([r["code"] for r in days[0]["over"]], ["000001", "600519"])
        self.assertEqual(days[0]["under"][0]["code"], "601398")
        self.assertEqual(days[1]["over"][0]["code"], "000002")
        self.assertEqual(days[1]["under"][0]["code"], "600036")


class AnalyzeOnBarsTests(unittest.TestCase):
    def test_range_hits(self) -> None:
        bars = []
        for i in range(25):
            vol = 100.0 + (i % 3)
            if i == 21:
                vol = 1.0
            if i == 22:
                vol = 400.0
            bars.append(
                {
                    "date": f"2024-02-{i + 1:02d}",
                    "close": 10.0 + i * 0.1,
                    "volume": vol,
                }
            )
        out = analyze_volume_z_on_bars(
            bars,
            "2024-02-21",
            "2024-02-24",
            window=20,
            z_threshold=3.0,
            code="600519",
        )
        over_dates = [r["date"] for r in out["over"]]
        under_dates = [r["date"] for r in out["under"]]
        self.assertIn("2024-02-23", over_dates)
        self.assertIn("2024-02-22", under_dates)
        self.assertGreaterEqual(out["over_count"], 1)
        self.assertGreaterEqual(out["under_count"], 1)

        over = next(r for r in out["over"] if r["date"] == "2024-02-23")
        self.assertIsNotNone(over.get("day_chg"))
        self.assertIsNotNone(over.get("close_rank"))
        self.assertIn("extrema_peak_date", over)
        self.assertIn("prior_extrema", over)
        self.assertTrue(over.get("valid"))
        self.assertEqual(over.get("end_source"), "latest")
        self.assertEqual(over.get("end_date"), "2024-02-25")
        self.assertIsNotNone(over.get("max_close_gain"))
        self.assertIsNotNone(over.get("end_close_gain"))
        self.assertEqual(out.get("forward_bars"), 0)


if __name__ == "__main__":
    unittest.main()
