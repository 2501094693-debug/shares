"""全市场 ADX / DMI 交叉 + 稳定区间综合分 / 区间回测。

算法在 ``screen`` / ``analyze`` / ``range_scan``；后台任务在 ``service`` /
``range_service``。本包 ``__init__`` 延迟加载，避免重模块急载。
"""

__all__ = [
    "analyze_adx_stable",
    "analyze_adx_stable_on_bars",
    "classify_adx_signal",
    "is_eligible_stock",
    "range_service",
    "screen_adx_range",
    "screen_adx_stable",
    "service",
    "slim_row",
]


def __getattr__(name: str):
    if name in ("analyze_adx_stable", "analyze_adx_stable_on_bars"):
        from analysis.adx.analyze import (
            analyze_adx_stable,
            analyze_adx_stable_on_bars,
        )

        return {
            "analyze_adx_stable": analyze_adx_stable,
            "analyze_adx_stable_on_bars": analyze_adx_stable_on_bars,
        }[name]
    if name == "classify_adx_signal":
        from analysis.adx.signals import classify_adx_signal

        return classify_adx_signal
    if name in ("is_eligible_stock", "screen_adx_stable", "slim_row"):
        from analysis.adx.screen import is_eligible_stock, screen_adx_stable, slim_row

        return {
            "is_eligible_stock": is_eligible_stock,
            "screen_adx_stable": screen_adx_stable,
            "slim_row": slim_row,
        }[name]
    if name == "screen_adx_range":
        from analysis.adx.range_scan import screen_adx_range

        return screen_adx_range
    if name == "range_service":
        from analysis.adx.range_service import range_service

        return range_service
    if name == "service":
        from analysis.adx.service import service

        return service
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
