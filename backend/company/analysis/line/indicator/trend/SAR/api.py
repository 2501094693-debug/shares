"""SAR HTTP 路由。"""

from __future__ import annotations

from fastapi import APIRouter, Query

from core.api import err, ok

from company.analysis.line.indicator.trend.SAR.core import DEFAULT_ACCELERATION, DEFAULT_MAXIMUM
from company.analysis.line.indicator.trend.SAR.service import analyze_sar

router = APIRouter()


@router.get("/api/stocks/line-sar")
def stocks_line_sar(
    code: str = Query("", description="股票代码，如 600519"),
    beg: str = Query(..., description="起始日期 YYYY-MM-DD 或 YYYYMMDD"),
    end: str = Query("", description="结束日期，默认今天"),
    acceleration: float = Query(
        DEFAULT_ACCELERATION,
        gt=0,
        le=1,
        description="加速因子初值，也是每次创新高/新低的增量，默认 0.02",
    ),
    maximum: float = Query(
        DEFAULT_MAXIMUM,
        gt=0,
        le=1,
        description="加速因子上限，默认 0.20",
    ),
    adjust: str = Query(
        "qfq", description="复权方式：qfq 前复权 / hfq 后复权 / none 不复权"
    ),
):
    """区间日线 SAR：返回每日 SAR、趋势（1 多 / -1 空）、加速因子与极点。"""
    if not code:
        return err("缺少参数 code", 400)
    try:
        data = analyze_sar(
            code,
            beg,
            end,
            acceleration=acceleration,
            maximum=maximum,
            adjust=adjust,
        )
        return ok(data)
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)
