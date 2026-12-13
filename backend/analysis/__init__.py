"""形态筛选。

- ``api``          FastAPI 路由
- ``rotation``     三级行业轮动日历：每天谁涨过、还有谁没涨
- ``macd``         MACD 金叉/即将金叉 + 稳定区间综合分 / 区间回测
- ``sar``          SAR 翻多/翻空 + 稳定区间综合分 / 区间回测
- ``adx``          ADX / DMI 交叉 + 稳定区间综合分 / 区间回测
- ``average_line`` 均线减速贴线 / 即将减速贴线；区间回测不做稳定区间综合分
- ``speculation``  涨跌停按申万一/二/三级：炒作 / 退潮 + 强势连板

子模块请直接 ``from analysis.macd...`` / ``from analysis.rotation...`` /
``from analysis.speculation...`` 导入，本包 ``__init__`` 刻意不急载重模块，
以免与 ``company.analysis.line.backtesting.MACD`` 循环导入。
"""

__all__ = [
    "screen_adx_range",
    "screen_adx_stable",
    "screen_macd_range",
    "screen_macd_stable",
    "screen_ma_range",
    "screen_ma_stable",
    "screen_rotation",
    "screen_sar_range",
    "screen_sar_stable",
]


def __getattr__(name: str):
    if name == "screen_adx_range":
        from analysis.adx.range_scan import screen_adx_range

        return screen_adx_range
    if name == "screen_adx_stable":
        from analysis.adx.screen import screen_adx_stable

        return screen_adx_stable
    if name == "screen_macd_range":
        from analysis.macd.range_scan import screen_macd_range

        return screen_macd_range
    if name == "screen_macd_stable":
        from analysis.macd.screen import screen_macd_stable

        return screen_macd_stable
    if name == "screen_ma_range":
        from analysis.average_line.range_scan import screen_ma_range

        return screen_ma_range
    if name == "screen_ma_stable":
        from analysis.average_line.screen import screen_ma_stable

        return screen_ma_stable
    if name == "screen_rotation":
        from analysis.rotation.screen import screen_rotation

        return screen_rotation
    if name == "screen_sar_range":
        from analysis.sar.range_scan import screen_sar_range

        return screen_sar_range
    if name == "screen_sar_stable":
        from analysis.sar.screen import screen_sar_stable

        return screen_sar_stable
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
