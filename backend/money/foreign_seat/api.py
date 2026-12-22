"""外资券商席位（高盛/摩根大通/瑞银）龙虎榜监控 HTTP 路由。

口径：龙虎榜营业部席位近似追踪「高盛(中国)证券 / 摩根大通证券(中国) / 瑞银证券」
的通道活跃，非机构本体持仓，仅供参考。
"""

from __future__ import annotations

from fastapi import APIRouter, Query

from core.api import err, ok

from money.foreign_seat import service

router = APIRouter(prefix="/api/money/foreign-seat", tags=["money-foreign-seat"])


@router.get("/entities")
def foreign_seat_entities():
    """实体列表 + 已登记的营业部 orgcode 映射。"""
    return ok(service.entities_info())


@router.get("/daily")
def foreign_seat_daily(
    date: str = Query("", description="交易日 YYYY-MM-DD，空为最新"),
    entity: str = Query("", description="gs/jpm/ubs 或中文标签，空为全部"),
    refresh: str = Query("0", description="1=强制重抓东财龙虎榜"),
):
    """某交易日命中三家外资席位明细 + 聚合。"""
    try:
        return ok(service.daily(date.strip(), entity.strip() or None, refresh=refresh == "1"))
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/summary")
def foreign_seat_summary(
    days: int = Query(20, ge=1, le=60, description="近 N 个交易日"),
    entity: str = Query("", description="gs/jpm/ubs 或中文标签，空为全部"),
    refresh: str = Query("0", description="1=先重抓当日"),
):
    """近 N 日按实体汇总（命中只数/净买额/上榜后 5 日均涨幅）。"""
    try:
        return ok(
            service.summary(days=days, entity=entity.strip() or None, refresh=refresh == "1")
        )
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/movers")
def foreign_seat_movers(
    days: int = Query(5, ge=1, le=60, description="近 N 个交易日"),
    entity: str = Query("", description="gs/jpm/ubs 或中文标签，空为全部"),
    limit: int = Query(30, ge=1, le=100, description="每类明细截断条数"),
):
    """近 N 日龙虎榜三分（基本上纯买/纯卖/买卖都有）+ 次日买入胜率。"""
    try:
        return ok(
            service.movers(days=days, entity=entity.strip() or None, limit=limit)
        )
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/stock/{code}")
def foreign_seat_stock(code: str, refresh: str = Query("0")):
    """某只股票历史上被这三家席位买卖的记录。"""
    try:
        return ok(service.stock(code, refresh=refresh == "1"))
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/profile/{entity}")
def foreign_seat_profile(
    entity: str,
    history_limit: int = Query(60, ge=0, le=600, description="操作历史截断条数"),
):
    """某实体对应营业部的同花顺画像（1 年上榜次数 / 胜率 / 操作历史）。"""
    try:
        return ok(service.profile(entity, history_limit=history_limit))
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/overview")
def foreign_seat_overview(
    entity: str = Query("", description="gs/jpm/ubs 或中文标签，空为全部"),
    refresh: str = Query("0"),
):
    """一屏总览：当日命中 + 营业部画像。"""
    try:
        return ok(service.overview(entity.strip() or None, refresh=refresh == "1"))
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/backfill")
def foreign_seat_backfill(
    days: int = Query(5, ge=1, le=30, description="回补最近 N 个上榜交易日"),
):
    """回补历史命中并落盘（逐日抓东财，可能较慢）。"""
    try:
        return ok(service.backfill(days=days, force=True))
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)
