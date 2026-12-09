"""单股行情线（K 线派生）分析。

- ``prior_low`` 四价前低回溯（某交易日开/收/高/低各自最近更低日，前复权）
- ``speculation`` 区间涨停次数与炸板次数（不复权日线）
- ``indicator`` 技术指标
    - ``compare``     个股日线 vs 宽基指数四项对比
    - ``trend``       趋势类：MACD / ADX / SAR / local_extrema
    - ``momentum``    动量类：RSI / KDJ
    - ``volatility``  波动类：BOLL / NATR / undulate / section
- ``backtesting`` 回测
    - ``MACD``  股性：区间内 MACD 金叉/即将金叉 + 后续 DIF≥DEA 段最大收盘涨/跌幅
- ``evaluate``  最新交易日起的最大 ±9% 波动区间 + 区间最低价日评分 + 股/指 σ 坐标
- ``chip``      筹码分布
"""
