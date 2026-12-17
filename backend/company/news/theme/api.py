"""概念题材 HTTP 路由。"""

from __future__ import annotations

from fastapi import APIRouter, Query

from company.news.theme.service import get_key_points, get_theme
from core.api import err, ok

router = APIRouter()


@router.get("/api/stocks/theme")
def stocks_theme(
    code: str = Query("", description="股票代码，如 603296"),
    percent: str = Query("1", description="1=附带概念板块涨幅与龙头行情（慢一些）"),
    points: str = Query("0", description="1=同时返回「题材要点」"),
    refresh: str = Query("0", description="1=跳过缓存"),
):
    """同花顺 F10「概念题材 → 相关概念」chips：名称、角标、解析、龙头、板块涨幅。"""
    code = code.strip()
    if not code:
        return err("缺少参数 code", 400)
    try:
        return ok(
            get_theme(
                code,
                with_percent=percent != "0",
                with_points=points == "1",
                force=refresh == "1",
            )
        )
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/api/stocks/theme/key-points")
def stocks_theme_key_points(
    code: str = Query("", description="股票代码，如 600519"),
    market: str = Query("", description="F10 marketId，留空自动抓页面隐藏域"),
    refresh: str = Query("0", description="1=跳过缓存"),
):
    """同花顺桌面 F10「题材要点」：要点 N + 正文 + 更新日期。"""
    code = code.strip()
    if not code:
        return err("缺少参数 code", 400)
    try:
        return ok(
            get_key_points(
                code,
                market=market.strip(),
                force=refresh == "1",
            )
        )
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)
