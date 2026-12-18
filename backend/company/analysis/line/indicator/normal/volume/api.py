"""成交量统计 HTTP 路由。"""

from __future__ import annotations

from fastapi import APIRouter, Query

from core.api import err, ok

from company.analysis.line.indicator.normal.volume.core import (
    DEFAULT_CUM_PERIODS,
    DEFAULT_STAT_PERIODS,
)
from company.analysis.line.indicator.normal.volume.service import analyze_volume

router = APIRouter()


def _parse_periods(raw: str) -> tuple[int, ...] | None:
    text = str(raw or "").strip()
    if not text:
        return None
    parts = [p.strip() for p in text.replace("，", ",").split(",") if p.strip()]
    if not parts:
        return None
    return tuple(int(p) for p in parts)


@router.get("/api/stocks/line-volume")
def stocks_line_volume(
    code: str = Query("", description="股票代码，如 600519"),
    beg: str = Query(..., description="起始日期 YYYY-MM-DD 或 YYYYMMDD"),
    end: str = Query("", description="结束日期，默认今天"),
    cum_periods: str = Query(
        ",".join(str(p) for p in DEFAULT_CUM_PERIODS),
        description="累计成交量周期，逗号分隔，由短到长，默认 3,5,10,20,60",
    ),
    stat_periods: str = Query(
        ",".join(str(p) for p in DEFAULT_STAT_PERIODS),
        description="成交量统计周期，逗号分隔，由短到长，默认 2,5,10,20,60",
    ),
    adjust: str = Query(
        "qfq", description="复权方式：qfq 前复权 / hfq 后复权 / none 不复权"
    ),
):
    """区间日线成交量统计：累计成交量、占自由流通股比例、均值/标准差/超限天数。"""
    if not code:
        return err("缺少参数 code", 400)
    try:
        data = analyze_volume(
            code,
            beg,
            end,
            cum_periods=_parse_periods(cum_periods),
            stat_periods=_parse_periods(stat_periods),
            adjust=adjust,
        )
        return ok(data)
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)
