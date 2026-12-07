"""KDJ HTTP 路由。"""

from __future__ import annotations

from fastapi import APIRouter, Query

from core.api import err, ok

from company.analysis.line.indicator.momentum.KDJ.core import DEFAULT_M1, DEFAULT_M2, DEFAULT_N
from company.analysis.line.indicator.momentum.KDJ.service import analyze_kdj

router = APIRouter()


@router.get("/api/stocks/line-kdj")
def stocks_line_kdj(
    code: str = Query("", description="股票代码，如 600519"),
    beg: str = Query(..., description="起始日期 YYYY-MM-DD 或 YYYYMMDD"),
    end: str = Query("", description="结束日期，默认今天"),
    n: int = Query(DEFAULT_N, ge=1, le=400, description="RSV 周期，默认 9"),
    m1: int = Query(DEFAULT_M1, ge=1, le=200, description="K 值平滑周期，默认 3"),
    m2: int = Query(DEFAULT_M2, ge=1, le=200, description="D 值平滑周期，默认 3"),
    adjust: str = Query(
        "qfq", description="复权方式：qfq 前复权 / hfq 后复权 / none 不复权"
    ),
):
    """区间日线 KDJ：返回每日 RSV、K、D、J。"""
    if not code:
        return err("缺少参数 code", 400)
    try:
        data = analyze_kdj(
            code,
            beg,
            end,
            n=n,
            m1=m1,
            m2=m2,
            adjust=adjust,
        )
        return ok(data)
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)
