"""technical_analysis 主流程单测（无网络，注入合成日线）。"""

from __future__ import annotations

import math
import unittest
from datetime import date, timedelta
from unittest.mock import patch

from company.analysis.technical_analysis import service


def _make_bars(n: int = 180, base: float = 100.0) -> list[dict]:
    bars: list[dict] = []
    d0 = date(2023, 1, 2)
    price = base
    for i in range(n):
        d = d0 + timedelta(days=i)
        drift = 0.4 * math.sin(i / 7.0) + 0.15
        o = price
        c = max(1.0, price + drift)
        h = max(o, c) + 0.6
        lo = min(o, c) - 0.6
        v = 1_000_000 + (i % 5) * 150_000
        bars.append(
            {
                "time": d.isoformat(),
                "open": round(o, 2),
                "high": round(h, 2),
                "low": round(lo, 2),
                "close": round(c, 2),
                "volume": v,
            }
        )
        price = c
    return bars


class TechnicalAnalysisTests(unittest.TestCase):
    def test_report_order_and_structure(self) -> None:
        bars = _make_bars()
        hist = {"code": "600519", "name": "测试股份", "source": "unit", "items": bars}
        with patch.object(service, "_fetch_hist", return_value=hist):
            report = service.build_technical_analysis(
                "600519",
                beg=bars[0]["time"],
                end=bars[-1]["time"],
                daily_limit=0,
            )

        # ① 日线数据
        self.assertIn("meta", report)
        self.assertTrue(report["daily"])
        self.assertIn("date", report["daily"][-1])

        # ② 五类指标计算结果（顺序固定）
        self.assertEqual(
            list(report["categories"].keys()),
            ["基础类", "趋势类", "动量类", "量能类", "波动类"],
        )
        for cat, indicators in report["categories"].items():
            for name, wrapped in indicators.items():
                self.assertTrue(
                    wrapped["ok"], f"{cat}/{name} 计算失败: {wrapped.get('error')}"
                )

        # ③ 简要评估
        self.assertEqual(len(report["evaluation"]), 12)
        for text in report["evaluation"].values():
            self.assertIsInstance(text, str)
            self.assertTrue(text)

        # ④ 画图 series
        series = report["series"]
        self.assertIn("ma", series)
        self.assertIn("macd", series)
        self.assertIn("boll", series)
        self.assertTrue(series["ma"])
        for key in ("ma3", "ma60", "slope_3", "accel_3", "diff_3", "slope_5", "accel_5", "diff_5", "dir", "spread"):
            self.assertIn(key, series["ma"][-1])
        self.assertIn("time", report["daily"][-1])
        self.assertEqual(report["meta"].get("view_size_hint"), 90)

    def test_invalid_code(self) -> None:
        with self.assertRaises(ValueError):
            service.build_technical_analysis("abc", beg="2024-01-02")


if __name__ == "__main__":
    unittest.main()
