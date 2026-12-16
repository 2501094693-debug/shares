"""单股技术面结论：一次取数 → 六类结构化结论 → 一句话评估。

- 基础类：均线、价格前低
- 趋势类：MACD、ADX、SAR
- 动量类：KDJ、RSI、CCI
- 量能类：ADL、CMF
- 波动类：BOLL、NATR
- 对比类：股指对比
"""

from company.analysis.line.conclusion.service import build_conclusion

__all__ = ["build_conclusion"]
