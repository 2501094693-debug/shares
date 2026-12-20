"""同花顺龙虎榜 / 营业部接口（FastAPI）。"""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query

from money.tonghuashun import (
    fetch_amount_chart,
    fetch_department,
    fetch_department_rank,
    fetch_lhb_dates,
    fetch_lhb_home,
    fetch_lhb_stocks,
    fetch_limit_up_pool,
    fetch_stock_departments,
    fetch_stock_lhb,
    fetch_yyb_history,
    fetch_yyb_history_all,
    fetch_yyb_partners,
    fetch_yyb_partners_all,
    fetch_yyb_profile,
)
from money.tonghuashun.limitup import fetch_block_top, fetch_continuous_limit_up

router = APIRouter(prefix="/api/money/tonghuashun", tags=["money-tonghuashun"])


def _bad_request(exc: ValueError) -> HTTPException:
    return HTTPException(status_code=400, detail=str(exc))


# ---------- 手机版页面（data.hexin.cn） ----------

@router.get("/yyb/{orgcode}")
def yyb_profile(
    orgcode: str,
    history_limit: int = Query(0, ge=0, description="成交历史截断条数，0=全部"),
):
    """手机版营业部画像（三档统计 + 3 日跟买成功率曲线 + 成交历史）。"""
    try:
        return fetch_yyb_profile(orgcode, history_limit=history_limit)
    except ValueError as exc:
        raise _bad_request(exc) from exc


@router.get("/yyb/{orgcode}/history")
def yyb_history(
    orgcode: str,
    page: int = Query(1, ge=1, description="起始页（10 条/页）"),
    max_pages: int = Query(1, ge=1, le=200, description="翻几页，>1 时逐页合并"),
):
    """历史上榜明细（ifmarket，上限 ~70 页 ≈ 近 2~3 个月）。"""
    try:
        if max_pages <= 1:
            return fetch_yyb_history(orgcode, page=page)
        return fetch_yyb_history_all(orgcode, max_pages=max_pages, page=page)
    except ValueError as exc:
        raise _bad_request(exc) from exc


@router.get("/yyb/{orgcode}/partners")
def yyb_partners(
    orgcode: str,
    field: str = Query("zmgp", description="zmgp 操作次数 / sbcs 成功率 / cygp 金额"),
    page: int = Query(1, ge=1),
    max_pages: int = Query(1, ge=1, le=200),
):
    """携手营业部。"""
    try:
        if max_pages <= 1:
            return fetch_yyb_partners(orgcode, field=field, page=page)
        return fetch_yyb_partners_all(orgcode, field=field, max_pages=max_pages)
    except ValueError as exc:
        raise _bad_request(exc) from exc


@router.get("/longhu/{code}")
def longhu_stock(code: str):
    """个股龙虎榜（手机版页面：买卖前五营业部 + orgcode）。"""
    try:
        return fetch_stock_lhb(code)
    except ValueError as exc:
        raise _bad_request(exc) from exc


# ---------- App 增强版 H5（eq.10jqka.com.cn/lhbclient） ----------

@router.get("/department/{orgcode}")
def department(
    orgcode: str,
    history_limit: int = Query(0, ge=0, description="操作历史截断条数，0=全部"),
    min_net: float | None = Query(None, ge=0, description="只看 |净买额|≥该值（元），对齐 500万/3000万... 门槛"),
):
    """营业部画像（增强版：1 年上榜次数 / 经典战绩 / 持仓胜率 / 操作历史）。"""
    try:
        return fetch_department(orgcode, history_limit=history_limit, min_net=min_net)
    except ValueError as exc:
        raise _bad_request(exc) from exc


@router.get("/department-rank")
def department_rank():
    """营业部（游资）榜。"""
    return fetch_department_rank()


@router.get("/stock-departments/{code}")
def stock_departments(code: str):
    """个股龙虎榜营业部（增强版，带 orgcode + 净买额）。"""
    try:
        return fetch_stock_departments(code)
    except ValueError as exc:
        raise _bad_request(exc) from exc


@router.get("/home")
def lhb_home():
    """龙虎榜首页（全部 / 机构 / 游资）。"""
    return fetch_lhb_home()


@router.get("/amount-chart")
def amount_chart():
    """龙虎榜成交额趋势。"""
    return fetch_amount_chart()


@router.get("/dates")
def lhb_dates():
    """近一年上榜交易日。"""
    return {"dates": fetch_lhb_dates()}


@router.get("/stocks")
def lhb_stocks():
    """近一年上过榜的股票。"""
    return {"stocks": fetch_lhb_stocks()}


# ---------- dataapi JSON ----------

@router.get("/limitup/pool")
def limitup_pool(
    date: str = Query("", description="YYYYMMDD / YYYY-MM-DD，空为最近交易日"),
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=200),
):
    """涨停池（dataapi 原始结构）。"""
    return {"date": date, "data": fetch_limit_up_pool(date=date or None, page=page, limit=limit)}


@router.get("/limitup/continuous")
def limitup_continuous():
    """连板梯队（dataapi 原始结构）。"""
    return {"data": fetch_continuous_limit_up()}


@router.get("/limitup/block")
def limitup_block():
    """涨停板块（dataapi 原始结构）。"""
    return {"data": fetch_block_top()}
