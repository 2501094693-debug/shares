"""前低/前高贴近：门控（前低/前高真实间隔）→ 三年日线峰谷 → 相对价距硬阈值。

用法::

    from analysis.lowest import analyze_near_extrema, analyze_near_extrema_range
    out = analyze_near_extrema("600519")
    rng = analyze_near_extrema_range("600519", "2026-11-01", "2026-12-01")
    batch = screen_near_extrema(start="2026-11-01", end="2026-12-01")
"""

from __future__ import annotations

__all__ = [
    "analyze_near_extrema",
    "analyze_near_extrema_on_bars",
    "analyze_near_extrema_range",
    "analyze_near_extrema_range_on_bars",
    "assemble_days",
    "best_near_extrema",
    "screen_near_extrema",
    "service",
]


def __getattr__(name: str):
    if name in (
        "analyze_near_extrema",
        "analyze_near_extrema_on_bars",
        "analyze_near_extrema_range",
        "analyze_near_extrema_range_on_bars",
        "best_near_extrema",
    ):
        from analysis.lowest.analyze import (
            analyze_near_extrema,
            analyze_near_extrema_on_bars,
            analyze_near_extrema_range,
            analyze_near_extrema_range_on_bars,
            best_near_extrema,
        )

        return {
            "analyze_near_extrema": analyze_near_extrema,
            "analyze_near_extrema_on_bars": analyze_near_extrema_on_bars,
            "analyze_near_extrema_range": analyze_near_extrema_range,
            "analyze_near_extrema_range_on_bars": analyze_near_extrema_range_on_bars,
            "best_near_extrema": best_near_extrema,
        }[name]
    if name in ("screen_near_extrema", "assemble_days"):
        from analysis.lowest.screen import assemble_days, screen_near_extrema

        return {
            "screen_near_extrema": screen_near_extrema,
            "assemble_days": assemble_days,
        }[name]
    if name == "service":
        from analysis.lowest.service import service

        return service
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
