"""技术面总览 HTTP 路由。

    GET /api/stocks/technical-analysis  日线 + series 画图序列 + 五类指标 + 简要评估
"""

from __future__ import annotations

from fastapi import APIRouter, Query

from company.analysis.technical_analysis.service import build_technical_analysis
from core.api import err, ok

router = APIRouter()


@router.get("/api/stocks/technical-analysis")
def stocks_technical_analysis(
    code: str = Query(..., description="股票代码，如 600519"),
    beg: str = Query("", description="起始日 YYYY-MM-DD 或 YYYYMMDD；空=近约120交易日"),
    end: str = Query("", description="结束日；空=最新交易日"),
    adjust: str = Query("qfq", description="qfq/hfq/none，默认前复权"),
    daily_limit: int = Query(0, description="日线数据展示根数，0=区间全量（画图用）"),
    extrema_layers: int = Query(3, description="局部极值分层，默认 3"),
):
    """日线数据 → 五类指标计算结果 → 简要评估。"""
    try:
        data = build_technical_analysis(
            code,
            beg,
            end,
            adjust=adjust,
            daily_limit=daily_limit,
            extrema_layers=extrema_layers,
        )
        return ok(data)
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)
