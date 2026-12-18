"""conclusion 主流程单测（无网络，注入合成日线）。"""

from __future__ import annotations

import math
import unittest
from datetime import date, timedelta
from unittest.mock import patch

from company.analysis.line.conclusion import core as c
from company.analysis.line.conclusion import service


def _make_bars(n: int = 900, base: float = 100.0) -> list[dict]:
    bars: list[dict] = []
    d0 = date(2020, 1, 2)
    price = base
    for i in range(n):
        d = d0 + timedelta(days=i)
        drift = 0.5 * math.sin(i / 11.0) + 0.12
        o = price
        close = max(1.0, price + drift)
        high = max(o, close) + 0.8
        low = min(o, close) - 0.8
        vol = 1_000_000 + (i % 7) * 120_000
        bars.append({
            "time": d.isoformat(),
            "open": round(o, 2), "high": round(high, 2),
            "low": round(low, 2), "close": round(close, 2),
            "volume": vol,
        })
        price = close
    return bars


class CoreUtilsTests(unittest.TestCase):
    def test_scan_threshold_events(self) -> None:
        items = [
            {"date": "2024-01-01", "x": 1},
            {"date": "2024-01-02", "x": 3},
            {"date": "2024-01-03", "x": 5},
            {"date": "2024-01-04", "x": 2},
        ]
        ev = c.scan_threshold_events(items, "x", 4.0, "上穿", "下穿")
        self.assertIsNotNone(ev)
        self.assertEqual(ev["signal"], "下穿")
        self.assertEqual(ev["date"], "2024-01-04")
        self.assertEqual(ev["days"], 1)

    def test_scan_threshold_events_callable_threshold(self) -> None:
        items = [
            {"date": "2024-01-01", "fast": 1, "slow": 2},
            {"date": "2024-01-02", "fast": 3, "slow": 2},
        ]
        ev = c.scan_threshold_events(items, "fast", lambda r: r["slow"], "金叉", "死叉")
        self.assertEqual(ev["signal"], "金叉")
        self.assertEqual(ev["days"], 1)

    def test_macd_cross_zone_locked_at_cross_day(self) -> None:
        # 11-27 金叉时 DEA 仍在 0 轴下方 → 水下金叉；之后 DEA 上穿 0 轴不改称谓
        rows = [
            {"date": "2026-11-25", "dif": -0.60, "dea": -0.58},
            {"date": "2026-11-26", "dif": -0.62, "dea": -0.60},
            {"date": "2026-11-27", "dif": -0.30, "dea": -0.32},
            {"date": "2026-12-01", "dif": 0.05, "dea": -0.10},
            {"date": "2026-12-09", "dif": 0.20, "dea": 0.05},
            {"date": "2026-12-16", "dif": 0.23, "dea": 0.18},
        ]
        out = c.macd_conclusion({"items": rows, "latest": rows[-1]})
        self.assertEqual(out["signal"], "水下金叉")
        self.assertEqual(out["date"], "2026-11-27")
        self.assertEqual(out["days"], 4)
        self.assertTrue(out["underwater"])
        self.assertEqual(out["zone_now"], "水上")

    def test_percentile_and_slope(self) -> None:
        series = [1, 2, 3, 4, 5]
        self.assertEqual(c.percentile_of(series, 5, 5), 1.0)
        self.assertEqual(c.percentile_of(series, 1, 5), 0.2)
        s = c.slope_of(series, 5)
        self.assertEqual(s["direction"], "上行")
        self.assertGreater(s["slope"], 0)

    def test_detect_divergence(self) -> None:
        prices = [10, 11, 12, 13, 14]
        ind_up = [50, 55, 60, 65, 70]
        ind_flat = [60, 60, 60, 60, 60]
        self.assertEqual(c.detect_divergence(prices, ind_up, 5)["type"], "none")
        self.assertEqual(c.detect_divergence(prices, ind_flat, 5)["type"], "顶背离")

    def test_volume_conclusion(self) -> None:
        result = {
            "cum_periods": [3, 5],
            "stat_periods": [5, 20],
            "latest": {
                "volume": 30,
                "mean_20": 10,
                "std_20": 5,
                "cum_vol_3": 60,
                "cum_vol_ratio_3": 0.012,
                "gt2_20": 1,
            },
        }
        out = c.volume_conclusion(result)
        self.assertEqual(out["state"], "异常放量")
        self.assertAlmostEqual(out["z_score"], 4.0)
        self.assertIn("3日累计量占自由流通股 1.20%", out["signal"])
        self.assertIn(">2σ 1 日", out["signal"])


class ConclusionBuildTests(unittest.TestCase):
    def _report(self):
        bars = _make_bars()
        idx_bars = _make_bars(n=900, base=3000.0)
        hist = {"code": "600519", "name": "测试股份", "source": "unit", "items": bars}
        idx_hist = {"code": "000300", "name": "沪深300", "source": "unit", "items": idx_bars}
        with patch.object(service, "_fetch_hist", return_value=hist), \
             patch.object(service, "_fetch_index_hist", return_value=idx_hist), \
             patch.object(service, "_fetch_free_float", return_value=1_000_000):
            return service.build_conclusion(
                "600519", beg=bars[400]["time"], end=bars[-1]["time"],
                div_window=20, percentile_window=60,
            )

    def test_structure_and_order(self) -> None:
        report = self._report()
        self.assertEqual(
            list(report["categories"].keys()),
            ["基础类", "趋势类", "动量类", "量能类", "波动类", "对比类"],
        )
        for cat, indicators in report["categories"].items():
            for name, wrapped in indicators.items():
                self.assertTrue(wrapped["ok"], f"{cat}/{name} 计算失败: {wrapped.get('error')}")
                self.assertIn("signal", wrapped.get("result") or {})
        self.assertEqual(len(report["evaluation"]), 16)
        for text in report["evaluation"].values():
            self.assertIsInstance(text, str)
            self.assertTrue(text)

    def test_specific_conclusion_fields(self) -> None:
        report = self._report()
        cats = report["categories"]
        # 基础类
        ma = cats["基础类"]["均线"]["result"]
        self.assertIn("slope", ma)
        self.assertIn("diff", ma)
        ma_low = cats["基础类"]["均线(最低)"]["result"]
        self.assertIn("slope", ma_low)
        self.assertIn("diff", ma_low)
        ma_high = cats["基础类"]["均线(最高)"]["result"]
        self.assertIn("slope", ma_high)
        self.assertIn("diff", ma_high)
        vol = cats["基础类"]["成交量"]["result"]
        self.assertIn("cum_vol", vol)
        self.assertIn("stats", vol)
        self.assertIn("5", vol["cum_vol"])
        pp = cats["基础类"]["价格前低"]["result"]
        self.assertIn("near", pp)
        self.assertIn("rank", pp)
        self.assertIn("720", pp["rank"])
        # 趋势类
        macd = cats["趋势类"]["MACD"]["result"]
        self.assertIn(macd["signal"], ["水上金叉", "水上死叉", "水下金叉", "水下死叉"])
        self.assertGreaterEqual(macd["days"], 1)
        # 动量类
        kdj = cats["动量类"]["KDJ"]["result"]
        self.assertIn("cross", kdj)
        self.assertIn("zone", kdj)
        rsi = cats["动量类"]["RSI"]["result"]
        self.assertIn("divergence", rsi)
        self.assertIn("percentile_60", rsi)
        # 波动类
        boll = cats["波动类"]["BOLL"]["result"]
        self.assertIn("bandwidth_trend", boll)
        natr = cats["波动类"]["NATR"]["result"]
        self.assertIn("ratio_5_20", natr)
        # 量能类
        adl = cats["量能类"]["ADL"]["result"]
        self.assertIn("divergence", adl)
        cmf = cats["量能类"]["CMF"]["result"]
        self.assertIn("zero_cross", cmf)
        # 对比类
        cmp = cats["对比类"]["股指对比"]["result"]
        self.assertIn("edge", cmp)
        self.assertIn("60", cmp["edge"])

    def test_index_failure_degrades(self) -> None:
        bars = _make_bars()
        hist = {"code": "600519", "name": "测试股份", "source": "unit", "items": bars}
        empty_idx = {"code": "000300", "name": "", "source": "", "items": []}
        with patch.object(service, "_fetch_hist", return_value=hist), \
             patch.object(service, "_fetch_index_hist", return_value=empty_idx), \
             patch.object(service, "_fetch_free_float", return_value=1_000_000):
            report = service.build_conclusion("600519", beg=bars[400]["time"])
        cmp = report["categories"]["对比类"]["股指对比"]
        self.assertFalse(cmp["ok"])
        self.assertTrue(report["categories"]["动量类"]["RSI"]["ok"])

    def test_parts_core_skips_index(self) -> None:
        bars = _make_bars()
        hist = {"code": "600519", "name": "测试股份", "source": "unit", "items": bars}
        with patch.object(service, "_fetch_hist", return_value=hist) as fetch_hist, \
             patch.object(service, "_fetch_index_hist") as fetch_idx, \
             patch.object(service, "_fetch_free_float", return_value=1_000_000):
            report = service.build_conclusion(
                "600519", beg=bars[400]["time"], end=bars[-1]["time"], parts="core",
            )
        fetch_hist.assert_called_once()
        fetch_idx.assert_not_called()
        self.assertEqual(report["meta"]["parts"], "core")
        self.assertNotIn("对比类", report["categories"])
        self.assertIn("动量类", report["categories"])
        self.assertTrue(report["categories"]["动量类"]["RSI"]["ok"])

    def test_parts_compare_only(self) -> None:
        bars = _make_bars()
        idx_bars = _make_bars(n=900, base=3000.0)
        hist = {"code": "600519", "name": "测试股份", "source": "unit", "items": bars}
        idx_hist = {"code": "000300", "name": "沪深300", "source": "unit", "items": idx_bars}
        with patch.object(service, "_fetch_hist", return_value=hist), \
             patch.object(service, "_fetch_index_hist", return_value=idx_hist):
            report = service.build_conclusion(
                "600519", beg=bars[400]["time"], end=bars[-1]["time"], parts="compare",
            )
        self.assertEqual(report["meta"]["parts"], "compare")
        self.assertEqual(list(report["categories"].keys()), ["对比类"])
        self.assertTrue(report["categories"]["对比类"]["股指对比"]["ok"])
        self.assertEqual(report["meta"]["index_name"], "沪深300")

    def test_invalid_code(self) -> None:
        with self.assertRaises(ValueError):
            service.build_conclusion("abc", beg="2024-01-02")


if __name__ == "__main__":
    unittest.main()
