"""CMF HTTP 路由。"""

from __future__ import annotations

from fastapi import APIRouter, Query

from core.api import err, ok

from company.analysis.line.indicator.volume.CMF.core import DEFAULT_PERIOD
from company.analysis.line.indicator.volume.CMF.service import analyze_cmf

router = APIRouter()


@router.get("/api/stocks/line-cmf")
def stocks_line_cmf(
    code: str = Query("", description="股票代码，如 600519"),
    beg: str = Query(..., description="起始日期 YYYY-MM-DD 或 YYYYMMDD"),
    end: str = Query("", description="结束日期，默认今天"),
    period: int = Query(
        DEFAULT_PERIOD, ge=1, le=400, description="CMF 周期，默认 20"
    ),
    adjust: str = Query(
        "qfq", description="复权方式：qfq 前复权 / hfq 后复权 / none 不复权"
    ),
):
    """区间日线 CMF：返回每日 CLV、资金流与蔡金资金流量。"""
    if not code:
        return err("缺少参数 code", 400)
    try:
        data = analyze_cmf(
            code,
            beg,
            end,
            period=period,
            adjust=adjust,
        )
        return ok(data)
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)
