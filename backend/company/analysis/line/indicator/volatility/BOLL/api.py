"""BOLL HTTP 路由。"""

from __future__ import annotations

from fastapi import APIRouter, Query

from core.api import err, ok

from company.analysis.line.indicator.volatility.BOLL.core import DEFAULT_K, DEFAULT_PERIOD
from company.analysis.line.indicator.volatility.BOLL.service import analyze_boll

router = APIRouter()


@router.get("/api/stocks/line-boll")
def stocks_line_boll(
    code: str = Query("", description="股票代码，如 600519"),
    beg: str = Query(..., description="起始日期 YYYY-MM-DD 或 YYYYMMDD"),
    end: str = Query("", description="结束日期，默认今天"),
    period: int = Query(
        DEFAULT_PERIOD, ge=1, le=400, description="中轨均线周期，默认 20"
    ),
    k: float = Query(
        DEFAULT_K, ge=0, le=10, description="标准差倍数，默认 2"
    ),
    adjust: str = Query(
        "qfq", description="复权方式：qfq 前复权 / hfq 后复权 / none 不复权"
    ),
):
    """区间日线布林带：返回每日中轨 / 上轨 / 下轨 / 标准差 / 带宽 / %B。"""
    if not code:
        return err("缺少参数 code", 400)
    try:
        data = analyze_boll(
            code,
            beg,
            end,
            period=period,
            k=k,
            adjust=adjust,
        )
        return ok(data)
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)
