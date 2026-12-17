"""同花顺 F10「概念题材」：相关概念 chips / 题材要点。

数据源全部是同花顺官网前端 XHR（未公开文档）：

  source   conceptdetail / theme_key_points / 板块映射 / 批量行情
  service  get_theme（相关概念 chips）/ get_key_points（题材要点）
  api      GET /api/stocks/theme、/api/stocks/theme/key-points

    python -m company.news.theme 603296
    python -m company.news.theme 603296 --no-percent --json
    python -m company.news.theme 600519 --key-points
"""

from company.news.theme.service import get_key_points, get_theme
from company.news.theme.source import (
    SOURCE,
    board_of,
    boards_quote,
    leaders_quote,
    query_concepts,
    query_key_points,
    query_page_meta,
)

__all__ = [
    "SOURCE",
    "board_of",
    "boards_quote",
    "get_key_points",
    "get_theme",
    "leaders_quote",
    "query_concepts",
    "query_key_points",
    "query_page_meta",
]
