"""综合分：复用 MACD 稳定区间的前低均分 + 股指反向日占比分。"""

from __future__ import annotations

from analysis.macd.score import composite_score

__all__ = ["composite_score"]
