"""技术面结论 HTTP 路由。

GET /api/stocks/line-conclusion  六类结论 + 一句话评估

``parts`` 支持分批：``core`` 跳过指数、``compare`` 仅对比类、``all`` 全量。
"""

from __future__ import annotations

from fastapi import APIRouter, Query

from company.analysis.line.conclusion.service import build_conclusion
from core.api import err, ok

router = APIRouter()


@router.get("/api/stocks/line-conclusion")
def stocks_line_conclusion(
    code: str = Query(..., description="股票代码，如 600519"),
    beg: str = Query("", description="起始日 YYYY-MM-DD 或 YYYYMMDD；空=近约400自然日"),
    end: str = Query("", description="结束日；空=最新交易日"),
    adjust: str = Query("qfq", description="qfq/hfq/none，默认前复权"),
    index: str = Query("000300", description="对比指数公开码，默认沪深300"),
    parts: str = Query(
        "all",
        description="返回分片：all=六类全量；core=不含对比类（快）；compare=仅对比类",
    ),
    extrema_layers: int = Query(3, description="局部极值分层，默认 3"),
    div_window: int = Query(20, description="背离检测窗口，默认 20"),
    percentile_window: int = Query(60, description="分位窗口，默认 60"),
    long_percentile_window: int = Query(120, description="长分位窗口，默认 120"),
    bandwidth_window: int = Query(60, description="BOLL 带宽分位窗口，默认 60"),
    adx_threshold: float = Query(25.0, description="ADX 趋势强弱阈值，默认 25"),
):
    try:
        data = build_conclusion(
            code,
            beg,
            end,
            adjust=adjust,
            index=index,
            parts=parts,
            extrema_layers=extrema_layers,
            div_window=div_window,
            percentile_window=percentile_window,
            long_percentile_window=long_percentile_window,
            bandwidth_window=bandwidth_window,
            adx_threshold=adx_threshold,
        )
        return ok(data)
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)
