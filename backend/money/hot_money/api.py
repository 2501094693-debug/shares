"""游资动向 HTTP 路由（基于东财龙虎榜席位统计）。

- /rankings   近 N 日游资三榜：成交额最大 / 胜率最高 / 胜率最低
- /volume     成交额最大榜单（附胜率）
- /win-top    胜率最高榜单
- /win-bottom 胜率最低榜单
- /seat/{dept} 某营业部近日席位明细
- /scan / /backfill 回补落盘
"""

from __future__ import annotations

from fastapi import APIRouter, Query

from core.api import err, ok

from money.hot_money import service

router = APIRouter(prefix="/api/money/hot-money", tags=["money-hot-money"])


@router.get("/rankings")
def hot_money_rankings(
    days: int = Query(10, ge=1, le=120, description="近 N 个交易日"),
    top: int = Query(20, ge=1, le=100, description="每榜返回条数"),
    horizon: str = Query("d1", description="胜率期限 d1/d2/d5/d10，默认次日"),
    min_samples: int = Query(5, ge=1, description="胜率榜最小上榜样本"),
    refresh: str = Query("0", description="1=强制重抓并落盘"),
):
    try:
        return ok(
            service.rankings(
                days=days,
                top=top,
                horizon=horizon,
                min_samples=min_samples,
                refresh=refresh == "1",
            )
        )
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/volume")
def hot_money_volume(
    days: int = Query(10, ge=1, le=120),
    top: int = Query(30, ge=1, le=100),
    horizon: str = Query("d1"),
    min_samples: int = Query(5, ge=1),
    refresh: str = Query("0"),
):
    """成交额最大的游资榜单，每条附带胜率。"""
    try:
        data = service.rankings(
            days=days, top=top, horizon=horizon, min_samples=min_samples,
            refresh=refresh == "1",
        )
        return ok(
            {
                "days": data["days"],
                "dates": data["dates"],
                "horizon": data["horizon"],
                "horizon_label": data["horizon_label"],
                "rows": data["volume_top"],
            }
        )
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/win-top")
def hot_money_win_top(
    days: int = Query(10, ge=1, le=120),
    top: int = Query(20, ge=1, le=100),
    horizon: str = Query("d1"),
    min_samples: int = Query(5, ge=1),
    refresh: str = Query("0"),
):
    """胜率最高的游资榜单（样本 >= min_samples）。"""
    try:
        data = service.rankings(
            days=days, top=top, horizon=horizon, min_samples=min_samples,
            refresh=refresh == "1",
        )
        return ok(
            {
                "days": data["days"],
                "dates": data["dates"],
                "horizon": data["horizon"],
                "horizon_label": data["horizon_label"],
                "rows": data["win_top"],
            }
        )
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/win-bottom")
def hot_money_win_bottom(
    days: int = Query(10, ge=1, le=120),
    top: int = Query(20, ge=1, le=100),
    horizon: str = Query("d1"),
    min_samples: int = Query(5, ge=1),
    refresh: str = Query("0"),
):
    """胜率最低的游资榜单（样本 >= min_samples）。"""
    try:
        data = service.rankings(
            days=days, top=top, horizon=horizon, min_samples=min_samples,
            refresh=refresh == "1",
        )
        return ok(
            {
                "days": data["days"],
                "dates": data["dates"],
                "horizon": data["horizon"],
                "horizon_label": data["horizon_label"],
                "rows": data["win_bottom"],
            }
        )
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/seat/{dept}")
def hot_money_seat(
    dept: str,
    days: int = Query(30, ge=1, le=365, description="近 N 日明细"),
    horizon: str = Query("d1", description="胜率期限 d1/d2/d5/d10"),
):
    """某营业部近日席位明细 + 其汇总胜率。"""
    try:
        return ok(service.seat_detail(dept=dept, days=days, horizon=horizon))
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/scan")
def hot_money_scan(
    days: int = Query(1, ge=1, le=120, description="扫描最近 N 个交易日"),
    force: str = Query("0", description="1=强制重抓"),
):
    """把最近 N 个交易日的东财龙虎榜游资席位抓取并落盘。"""
    try:
        return ok(service.backfill(days=days, force=force == "1"))
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)
