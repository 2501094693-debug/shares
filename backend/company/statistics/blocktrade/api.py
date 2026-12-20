"""大宗交易 HTTP 路由。"""

from __future__ import annotations

from fastapi import APIRouter, Query

from company.statistics.blocktrade.history import fetch_block_trade
from core.api import err, ok

router = APIRouter()


@router.get("/api/stocks/block-trade")
def stocks_block_trade(
    code: str = Query("", description="股票代码，如 600519"),
    limit: int = Query(500, ge=1, le=5000, description="最近成交记录条数"),
    refresh: str = Query("0"),
):
    """个股大宗交易：成交价 / 折溢价 / 量额 / 买卖营业部，含笔数与总额汇总。"""
    code = code.strip()
    if not code:
        return err("缺少参数 code", 400)
    try:
        data = fetch_block_trade(code, limit=limit, force=refresh == "1")
        return ok(data)
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)
