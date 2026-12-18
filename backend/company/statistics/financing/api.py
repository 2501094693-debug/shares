"""股市融资 HTTP 路由。"""

from __future__ import annotations

from fastapi import APIRouter, Query

from company.statistics.financing.fetcher import get_financing
from core.api import err, ok

router = APIRouter()


@router.get("/api/stocks/financing")
def stocks_financing(
    code: str = Query("", description="股票代码，如 600519"),
    limit: int = Query(60, ge=1, le=60, description="现金流量表拉取的报告期上限"),
    refresh: str = Query("0", description="1=强制刷新（绕过缓存）"),
):
    """个股股市融资：逐笔增发/配股 + 股权/债券/借款现金流累计 + 累计分红与净融资。"""
    code = code.strip()
    if not code:
        return err("缺少参数 code", 400)
    try:
        data = get_financing(code, limit=limit, force=refresh == "1")
        return ok(data)
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)
