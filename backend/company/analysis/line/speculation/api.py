"""投机盘口 HTTP 路由：区间涨停 / 炸板。"""

from __future__ import annotations

from fastapi import APIRouter, Query

from core.api import err, ok

from company.analysis.line.speculation.service import analyze_boards

router = APIRouter()


@router.get("/api/stocks/line-speculation")
def stocks_line_speculation(
    code: str = Query("", description="股票代码，如 000001"),
    beg: str = Query(..., description="起始日期 YYYY-MM-DD 或 YYYYMMDD"),
    end: str = Query("", description="结束日期，默认今天"),
    adjust: str = Query("none", description="复权方式：none / qfq / hfq，默认不复权"),
    history: bool = Query(False, description="是否返回每日判定明细"),
):
    """统计区间内收盘涨停次数与炸板（盘中触及未封住）次数。"""
    if not code:
        return err("缺少参数 code", 400)
    try:
        data = analyze_boards(
            code, beg, end, adjust=adjust, return_history=history
        )
        return ok(data)
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)
