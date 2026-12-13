"""全市场均线减速贴线筛选 / 区间回测。

区间回测只做信号判定 + 事后涨跌（不再算稳定区间综合分）。
点位筛选 ``screen`` / ``analyze`` 仍可带稳定区间打分。
后台任务在 ``service`` / ``range_service``。本包 ``__init__`` 延迟加载。
"""

__all__ = [
    "analyze_ma_stable",
    "analyze_ma_stable_on_bars",
    "classify_ma_decel_touch",
    "is_eligible_stock",
    "range_service",
    "screen_ma_range",
    "screen_ma_stable",
    "service",
    "slim_row",
]


def __getattr__(name: str):
    if name in ("analyze_ma_stable", "analyze_ma_stable_on_bars"):
        from analysis.average_line.analyze import (
            analyze_ma_stable,
            analyze_ma_stable_on_bars,
        )

        return {
            "analyze_ma_stable": analyze_ma_stable,
            "analyze_ma_stable_on_bars": analyze_ma_stable_on_bars,
        }[name]
    if name == "classify_ma_decel_touch":
        from analysis.average_line.signals import classify_ma_decel_touch

        return classify_ma_decel_touch
    if name in ("is_eligible_stock", "screen_ma_stable", "slim_row"):
        from analysis.average_line.screen import (
            is_eligible_stock,
            screen_ma_stable,
            slim_row,
        )

        return {
            "is_eligible_stock": is_eligible_stock,
            "screen_ma_stable": screen_ma_stable,
            "slim_row": slim_row,
        }[name]
    if name == "screen_ma_range":
        from analysis.average_line.range_scan import screen_ma_range

        return screen_ma_range
    if name == "range_service":
        from analysis.average_line.range_service import range_service

        return range_service
    if name == "service":
        from analysis.average_line.service import service

        return service
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
