"""均线三维分析 HTTP 路由。"""

from __future__ import annotations

from fastapi import APIRouter, Query

from core.api import err, ok

from company.analysis.line.indicator.normal.average_line.core import (
    DEFAULT_PERIODS,
    DEFAULT_PRICE_FIELD,
)
from company.analysis.line.indicator.normal.average_line.service import (
    analyze_ma_alignment,
)

router = APIRouter()


def _parse_periods(raw: str) -> tuple[int, ...] | None:
    text = str(raw or "").strip()
    if not text:
        return None
    parts = [p.strip() for p in text.replace("，", ",").split(",") if p.strip()]
    if not parts:
        return None
    return tuple(int(p) for p in parts)


@router.get("/api/stocks/line-average-line")
def stocks_line_average_line(
    code: str = Query("", description="股票代码，如 600519"),
    beg: str = Query(..., description="起始日期 YYYY-MM-DD 或 YYYYMMDD"),
    end: str = Query("", description="结束日期，默认今天"),
    periods: str = Query(
        ",".join(str(p) for p in DEFAULT_PERIODS),
        description="均线周期，逗号分隔，由短到长，默认 5,10,20,60",
    ),
    adjust: str = Query(
        "qfq", description="复权方式：qfq 前复权 / hfq 后复权 / none 不复权"
    ),
    price_field: str = Query(
        DEFAULT_PRICE_FIELD,
        description="均线价格口径：close 收盘价（默认）/ open 开盘价 / high 最高价 / low 最低价",
    ),
):
    """区间日线均线三维：动能序列 / 结构 dir+spread / 价均差值序列。"""
    if not code:
        return err("缺少参数 code", 400)
    try:
        parsed = _parse_periods(periods)
        data = analyze_ma_alignment(
            code,
            beg,
            end,
            periods=parsed,
            adjust=adjust,
            price_field=price_field,
        )
        return ok(data)
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)
