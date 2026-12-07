"""单股行情线（K 线派生）分析。

- ``compare``   个股日线 vs 宽基指数四项对比
- ``prior_low`` 四价前低回溯（某交易日开/收/高/低各自最近更低日，前复权）
- ``local_extrema`` 日线局部极值点（峰 / 谷）检测；最新收盘/最低价最近最低回溯
- ``undulate``  个股相对基准收盘的四价涨跌幅（波动范围 / 均值 / 标准差，前复权）
- ``speculation`` 区间涨停次数与炸板次数（不复权日线）
- ``indicator`` 技术指标
    - ``trend``       趋势类：MACD / ADX / SAR
    - ``momentum``    动量类：RSI / KDJ
    - ``volatility``  波动类：BOLL / NATR
- ``gene``      股性：区间内 MACD 金叉/即将金叉 + 后续 DIF≥DEA 段最大收盘涨/跌幅
- ``evaluate``  最新交易日起的最大 ±9% 波动区间 + 区间最低价日评分 + 股/指 σ 坐标
- ``chip``      筹码分布
- ``section``   区间切片分析
"""
