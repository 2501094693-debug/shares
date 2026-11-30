"""成交量异常：均值/标准差 z 分数；命中日附涨跌幅 / 峰谷 / 价格排名。

用法::

    from analysis.ratio import analyze_volume_z, screen_volume_z
    out = analyze_volume_z("600519", "2024-01-01", "2024-06-30")
    batch = screen_volume_z(beg="2024-01-01", end="2024-01-31")
"""

from __future__ import annotations

__all__ = [
    "analyze_volume_z",
    "enrich_hit_on_bars",
    "screen_volume_z",
    "service",
    "volume_z_series",
    "z_score",
]


def __getattr__(name: str):
    if name in ("analyze_volume_z", "enrich_hit_on_bars"):
        from analysis.ratio.analyze import analyze_volume_z, enrich_hit_on_bars

        return {
            "analyze_volume_z": analyze_volume_z,
            "enrich_hit_on_bars": enrich_hit_on_bars,
        }[name]
    if name == "screen_volume_z":
        from analysis.ratio.screen import screen_volume_z

        return screen_volume_z
    if name == "service":
        from analysis.ratio.service import service

        return service
    if name in ("volume_z_series", "z_score"):
        from analysis.ratio.anomaly import volume_z_series, z_score

        return {"volume_z_series": volume_z_series, "z_score": z_score}[name]
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
