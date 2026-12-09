"""adx screen 精简行单元测试。"""

from __future__ import annotations

import unittest

from analysis.adx.config import (
    SIGNAL_TYPE_ALL,
    SIGNAL_TYPE_LONG,
    SIGNAL_TYPE_SHORT,
)
from analysis.adx.screen import signal_type_matches, slim_row
from analysis.universe import is_eligible_stock


class SignalTypeFilterTests(unittest.TestCase):
    def test_all_passes_any(self) -> None:
        self.assertTrue(signal_type_matches({"bullish": True}, SIGNAL_TYPE_ALL))
        self.assertTrue(signal_type_matches({"bullish": False}, SIGNAL_TYPE_ALL))
        self.assertTrue(signal_type_matches({}, SIGNAL_TYPE_ALL))

    def test_long_only(self) -> None:
        self.assertTrue(signal_type_matches({"bullish": True}, SIGNAL_TYPE_LONG))
        self.assertFalse(signal_type_matches({"bullish": False}, SIGNAL_TYPE_LONG))
        self.assertFalse(signal_type_matches({}, SIGNAL_TYPE_LONG))

    def test_short_only(self) -> None:
        self.assertTrue(signal_type_matches({"bullish": False}, SIGNAL_TYPE_SHORT))
        self.assertFalse(signal_type_matches({"bullish": True}, SIGNAL_TYPE_SHORT))
        self.assertFalse(signal_type_matches({}, SIGNAL_TYPE_SHORT))

    def test_case_insensitive(self) -> None:
        self.assertTrue(signal_type_matches({"bullish": True}, " LONG "))
        self.assertTrue(signal_type_matches({"bullish": False}, "Short"))

    def test_invalid_falls_back_to_all(self) -> None:
        self.assertTrue(signal_type_matches({"bullish": True}, "unknown"))


class UniverseFilterTests(unittest.TestCase):
    def test_eligible_excludes_boards_st_delisted(self) -> None:
        self.assertTrue(is_eligible_stock({"code": "600519", "name": "贵州茅台"}))
        self.assertFalse(is_eligible_stock({"code": "300750", "name": "宁德时代"}))
        self.assertFalse(is_eligible_stock({"code": "688981", "name": "中芯国际"}))
        self.assertFalse(is_eligible_stock({"code": "600000", "name": "ST示例"}))
        self.assertFalse(is_eligible_stock({"code": "600001", "name": "退市示例"}))


class SlimRowTests(unittest.TestCase):
    def test_found_row(self) -> None:
        pack = {
            "found": True,
            "code": "600519",
            "name": "贵州茅台",
            "index": "000001",
            "range": {"beg": "2026-01-01", "end": "2026-01-09", "count": 7},
            "adx": {
                "cross": {
                    "primary": "多头交叉",
                    "signals": ["多头交叉"],
                    "date": "2026-01-09",
                    "plus_di": 28.0,
                    "minus_di": 18.0,
                    "adx": 30.0,
                    "adx_rising": True,
                    "strong": True,
                    "confirmed": True,
                    "bullish": True,
                },
                "latest": {"plus_di": 28.0, "minus_di": 18.0, "adx": 30.0},
            },
            "score": {
                "score_close": 80.0,
                "score_low": 60.0,
                "score_prior": 70.0,
                "div_score": 20.0,
                "score_total": 55.0,
            },
            "divergence": {
                "reverse_count": 2,
                "score": 20.0,
                "index": {"name": "上证指数"},
            },
            "low_point_close": {"date": "2026-01-03", "price": 1600.0},
            "low_point_low": {"date": "2026-01-02", "price": 1580.0},
        }
        row = slim_row(pack)
        self.assertIsNotNone(row)
        assert row is not None
        self.assertEqual(row["code"], "600519")
        self.assertEqual(row["adx_signal"], "多头交叉")
        self.assertEqual(row["score_total"], 55.0)
        self.assertEqual(row["reverse_count"], 2)
        self.assertEqual(row["count"], 7)
        self.assertEqual(row["adx"], 30.0)
        self.assertEqual(row["plus_di"], 28.0)

    def test_not_found(self) -> None:
        self.assertIsNone(slim_row({"found": False, "code": "600519"}))


if __name__ == "__main__":
    unittest.main()
