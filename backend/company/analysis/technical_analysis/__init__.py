"""单股技术面总览：日线数据 → 五类指标计算结果 → 简要评估。

五类指标（均直接调用 ``company.analysis.line.indicator`` 下模块）：

- 基础类：均线、局部极值
- 趋势类：MACD、ADX、SAR
- 动量类：RSI、KDJ、CCI
- 量能类：ADL、CMF
- 波动类：BOLL、NATR
"""

from company.analysis.technical_analysis.service import build_technical_analysis

__all__ = ["build_technical_analysis"]
