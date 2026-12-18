"""题材热点解析 — 数据采集。

从后端 ``company.news.theme.service`` 取「相关概念题材」与「题材要点」，
整理成供 LLM 研判的结构化数据（并附带可用于判断炒作强度的行情信号：
板块涨幅、相关性、角标、龙头等）。
"""

from __future__ import annotations

import logging
import sys
from typing import Any

from agent.config import BACKEND_ROOT

logger = logging.getLogger(__name__)

if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))


def _import_backend():
    from company.news.theme.service import get_key_points, get_theme

    return {"get_theme": get_theme, "get_key_points": get_key_points}


def _clean_leaders(leaders: list[dict[str, Any]]) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for row in leaders or []:
        if not isinstance(row, dict):
            continue
        name = str(row.get("name") or "").strip()
        if not name:
            continue
        out.append(
            {
                "name": name,
                "group": str(row.get("group") or "").strip(),
                "zdf": str(row.get("zdf") or "").strip(),
            }
        )
    return out[:6]


def normalize_theme_item(row: dict[str, Any]) -> dict[str, Any]:
    """把 get_theme 的单个 chip 规范成研判输入。"""
    return {
        "name": str(row.get("name") or "").strip(),
        "labels": [str(x) for x in (row.get("labels") or []) if str(x).strip()],
        "related": bool(row.get("related")),
        "short": str(row.get("short") or "").strip(),
        "long": str(row.get("long") or "").strip(),
        "board_change": row.get("change"),
        "board_zdf": str(row.get("zdf") or "").strip(),
        "leaders": _clean_leaders(row.get("leaders") or []),
    }


def normalize_point_item(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "title": str(row.get("title") or "").strip(),
        "content": str(row.get("content") or "").strip(),
        "update_date": str(row.get("update_date") or "").strip(),
    }


def fetch_theme_data(
    code: str,
    *,
    with_percent: bool = True,
    force: bool = False,
) -> dict[str, Any]:
    """采集一只股票的相关题材 + 题材要点。

    返回::

        {
          code, name, market, source,
          themes: [...], key_points: [...],
          data_available: bool,
        }
    """
    api = _import_backend()
    pack = api["get_theme"](
        code,
        with_percent=with_percent,
        with_points=True,
        force=force,
    )

    raw_items = pack.get("items") or []
    themes = [normalize_theme_item(row) for row in raw_items if isinstance(row, dict)]
    themes = [t for t in themes if t["name"]]

    raw_points = pack.get("key_points") or []
    key_points = [
        normalize_point_item(row) for row in raw_points if isinstance(row, dict)
    ]
    key_points = [p for p in key_points if p["title"] or p["content"]]

    return {
        "code": pack.get("code") or code,
        "name": str(pack.get("name") or "").strip(),
        "market": str(pack.get("market") or "").strip(),
        "source": str(pack.get("source") or "tonghuashun"),
        "themes": themes,
        "key_points": key_points,
        "data_available": bool(themes or key_points),
    }
