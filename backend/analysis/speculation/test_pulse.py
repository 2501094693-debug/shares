"""涨跌停行业炒作 / 退潮纯函数单测（无网络）。"""

from __future__ import annotations

import unittest

from analysis.speculation.pulse import (
    UNCLASSIFIED,
    aggregate_day,
    build_industry_totals,
)


def _up(
    code: str,
    *,
    board: int = 1,
    high_days: str = "",
    l1: str = "",
    l2: str = "",
    l3: str = "",
    l3_code: str = "",
    first_seal: str = "09:30:00",
) -> dict:
    return {
        "code": code,
        "name": f"名{code}",
        "board_count": board,
        "high_days": high_days or (f"{board}连板" if board > 1 else "首板"),
        "first_seal": first_seal,
        "l1_name": l1,
        "l2_name": l2,
        "l3_name": l3,
        "l3_code": l3_code,
        "reason_type": "测试",
    }


def _down(
    code: str,
    *,
    l1: str = "",
    l2: str = "",
    l3: str = "",
    l3_code: str = "",
    amount: float = 0,
    change_pct: float = -10,
) -> dict:
    return {
        "code": code,
        "name": f"名{code}",
        "amount": amount,
        "change_pct": change_pct,
        "l1_name": l1,
        "l2_name": l2,
        "l3_name": l3,
        "l3_code": l3_code,
    }


class TotalsTests(unittest.TestCase):
    def test_build_totals(self) -> None:
        stocks = [
            {"l1_name": "电子", "l2_name": "半导体", "l3_name": "集成电路", "l3_code": "A1"},
            {"l1_name": "电子", "l2_name": "半导体", "l3_name": "集成电路", "l3_code": "A1"},
            {"l1_name": "食品饮料", "l2_name": "白酒", "l3_name": "白酒", "l3_code": "B1"},
        ]
        totals = build_industry_totals(stocks)
        self.assertEqual(totals["l1"]["电子"], 2)
        self.assertEqual(totals["l2"]["半导体"], 2)
        self.assertEqual(totals["l3"]["集成电路"], 2)
        self.assertEqual(totals["l3"]["code:A1"], 2)
        self.assertEqual(totals["l3"]["白酒"], 1)


class AggregateDayTests(unittest.TestCase):
    def setUp(self) -> None:
        self.totals = {
            "l1": {"电子": 40, "食品饮料": 20},
            "l2": {"半导体": 30, "白酒": 15},
            "l3": {
                "集成电路": 10,
                "code:SW1": 10,
                "白酒": 8,
                "code:SW2": 8,
            },
        }
        self.day = {
            "date": "2026-12-01",
            "date_raw": "20261201",
            "limit_up": [
                _up(
                    "1",
                    board=3,
                    high_days="4天3板",
                    l1="电子",
                    l2="半导体",
                    l3="集成电路",
                    l3_code="SW1",
                    first_seal="09:35:00",
                ),
                _up(
                    "2",
                    board=2,
                    high_days="2连板",
                    l1="电子",
                    l2="半导体",
                    l3="集成电路",
                    l3_code="SW1",
                    first_seal="09:40:00",
                ),
                _up("3", board=1, l1="食品饮料", l2="白酒", l3="白酒", l3_code="SW2"),
                _up("9", board=2, high_days="2连板"),  # 未分类
            ],
            "limit_down": [
                {
                    **_down("4", l1="食品饮料", l2="白酒", l3="白酒", l3_code="SW2"),
                    "amount": 1e8,
                    "change_pct": -10.0,
                },
                {
                    **_down("5", l1="食品饮料", l2="白酒", l3="白酒", l3_code="SW2"),
                    "amount": 3e8,
                    "change_pct": -9.5,
                },
                {
                    **_down("6", l1="电子", l2="半导体", l3="集成电路", l3_code="SW1"),
                    "amount": 2e8,
                    "change_pct": -10.0,
                },
                {**_down("8"), "amount": 5e7, "change_pct": -5.0},  # 未分类
            ],
        }

    def test_speculation_and_fade_split(self) -> None:
        out = aggregate_day(self.day, self.totals)
        l3_up = {r["name"]: r for r in out["speculation"]["l3"]}
        l3_down = {r["name"]: r for r in out["fade"]["l3"]}

        self.assertIn("集成电路", l3_up)
        self.assertEqual(l3_up["集成电路"]["up_count"], 2)
        self.assertEqual(l3_up["集成电路"]["down_count"], 1)
        self.assertEqual(l3_up["集成电路"]["total"], 10)
        self.assertEqual(l3_up["集成电路"]["max_board"], 3)

        self.assertIn("白酒", l3_up)
        self.assertEqual(l3_up["白酒"]["up_count"], 1)
        self.assertEqual(l3_up["白酒"]["down_count"], 2)

        self.assertIn("白酒", l3_down)
        self.assertEqual(l3_down["白酒"]["down_count"], 2)
        self.assertEqual(l3_down["白酒"]["up_count"], 1)
        self.assertEqual(l3_down["白酒"]["total"], 8)

        self.assertIn("集成电路", l3_down)
        self.assertEqual(l3_down["集成电路"]["down_count"], 1)

    def test_sort_order(self) -> None:
        out = aggregate_day(self.day, self.totals)
        up_names = [r["name"] for r in out["speculation"]["l3"] if r["name"] != UNCLASSIFIED]
        # 集成电路 up=2 排在白酒 up=1 前
        self.assertEqual(up_names[0], "集成电路")
        self.assertEqual(up_names[1], "白酒")

        down_names = [r["name"] for r in out["fade"]["l3"] if r["name"] != UNCLASSIFIED]
        self.assertEqual(down_names[0], "白酒")
        self.assertEqual(down_names[1], "集成电路")

    def test_unclassified(self) -> None:
        out = aggregate_day(self.day, self.totals)
        up = next(r for r in out["speculation"]["l3"] if r["name"] == UNCLASSIFIED)
        down = next(r for r in out["fade"]["l3"] if r["name"] == UNCLASSIFIED)
        self.assertEqual(up["up_count"], 1)
        self.assertEqual(up["total"], 0)
        self.assertIsNone(up["up_ratio"])
        self.assertEqual(down["down_count"], 1)
        self.assertEqual(down["total"], 0)

    def test_strong_stocks(self) -> None:
        out = aggregate_day(self.day, self.totals)
        up_codes = [r["code"] for r in out["speculation"]["strong"]]
        # board>=2：1(3板)；同 2 板按 first_seal 早者优先 → 9 再 2；首板 3 排除
        self.assertEqual(up_codes, ["1", "9", "2"])
        self.assertEqual(out["strong"], out["speculation"]["strong"])
        self.assertEqual(out["speculation"]["strong"][0]["high_days"], "4天3板")
        self.assertEqual(out["speculation"]["strong"][0]["board_count"], 3)
        # 退潮强势：按成交额 5 > 6 > 4 > 8
        down_codes = [r["code"] for r in out["fade"]["strong"]]
        self.assertEqual(down_codes, ["5", "6", "4", "8"])

    def test_l1_l2_present(self) -> None:
        out = aggregate_day(self.day, self.totals)
        self.assertTrue(out["speculation"]["l1"])
        self.assertTrue(out["speculation"]["l2"])
        self.assertTrue(out["fade"]["l1"])
        self.assertEqual(out["date"], "2026-12-01")
        self.assertEqual(out["limit_up_count"], 4)
        self.assertEqual(out["limit_down_count"], 4)


if __name__ == "__main__":
    unittest.main()
