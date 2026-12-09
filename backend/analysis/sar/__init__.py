"""全市场 SAR 翻多/翻空 + 稳定区间综合分 / 区间回测。

算法在 ``screen`` / ``analyze`` / ``range_scan``；后台任务在 ``service`` /
``range_service``。本包 ``__init__`` 延迟加载，避免重模块急载。
"""

__all__ = [
    "analyze_sar_stable",
    "analyze_sar_stable_on_bars",
    "classify_sar_signal",
    "is_eligible_stock",
    "range_service",
    "screen_sar_range",
    "screen_sar_stable",
    "service",
    "slim_row",
]


def __getattr__(name: str):
    if name in ("analyze_sar_stable", "analyze_sar_stable_on_bars"):
        from analysis.sar.analyze import (
            analyze_sar_stable,
            analyze_sar_stable_on_bars,
        )

        return {
            "analyze_sar_stable": analyze_sar_stable,
            "analyze_sar_stable_on_bars": analyze_sar_stable_on_bars,
        }[name]
    if name == "classify_sar_signal":
        from analysis.sar.signals import classify_sar_signal

        return classify_sar_signal
    if name in ("is_eligible_stock", "screen_sar_stable", "slim_row"):
        from analysis.sar.screen import is_eligible_stock, screen_sar_stable, slim_row

        return {
            "is_eligible_stock": is_eligible_stock,
            "screen_sar_stable": screen_sar_stable,
            "slim_row": slim_row,
        }[name]
    if name == "screen_sar_range":
        from analysis.sar.range_scan import screen_sar_range

        return screen_sar_range
    if name == "range_service":
        from analysis.sar.range_service import range_service

        return range_service
    if name == "service":
        from analysis.sar.service import service

        return service
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
