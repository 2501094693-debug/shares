"""国家队监控 HTTP 路由（FastAPI）。

通过头部宽基 ETF 的份额申赎，推断国家队（汇金 / 证金 / 社保等）借道 ETF 的
动向。份额净申购为按"每日快照差分"的估算，可能混入普通投资者申赎，仅供参考。
"""

from __future__ import annotations

from fastapi import APIRouter, Query

from core.api import err, ok

from money.national_team import etf_implied, holdings, service, universe

router = APIRouter(prefix="/api/money/national-team", tags=["money-national-team"])


@router.get("/universe")
def etf_universe():
    """按板块划分的“最可能被国家队使用”的宽基 ETF 清单。"""
    by_sector = {
        sector: list(metas) for sector, metas in universe.UNIVERSE_BY_SECTOR.items()
    }
    return ok(
        {
            "sectors": by_sector,
            "items": universe.all_metas(),
            "csi300": universe.CSI300_INDEX,
        }
    )


@router.get("/snapshot")
def etf_snapshot(refresh: str = Query("1", description="1=强制实时抓取，0=复用当日已存")):
    """抓取并落盘今日头部宽基 ETF 份额快照。"""
    try:
        return ok(service.collect(refresh=refresh != "0"))
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/etf")
def etf_dashboard(
    refresh: str = Query("1", description="1=强制实时抓取，0=复用当日已存"),
    date: str = Query("", description="指定日期 YYYY-MM-DD，留空取今日"),
):
    """国家队 ETF 监控看板：各 ETF 份额净申购估算 + 汇总 + 护盘信号。"""
    try:
        return ok(service.report(refresh=refresh != "0", date=date.strip() or None))
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/etf/{code}")
def etf_history(
    code: str,
    days: int = Query(60, ge=1, le=500, description="最近快照天数"),
):
    """单只 ETF 的份额 / 净申赎趋势。"""
    try:
        return ok(service.history(code, days=days))
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/etf/{code}/daily")
def etf_daily_history(
    code: str,
    limit: int = Query(320, ge=20, le=1000, description="历史日K根数"),
):
    """单只 ETF 的长历史：成交额（腾讯日K，多年）+ 份额（本地快照累积）。"""
    try:
        return ok(service.daily_history(code, limit=limit))
    except ValueError as exc:
        return err(str(exc), 400)
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/range")
def etf_range(
    start: str = Query("", description="起始日期 YYYY-MM-DD，留空默认最近一个月"),
    end: str = Query("", description="截止日期 YYYY-MM-DD，留空取最近快照日"),
    codes: str = Query("", description="ETF代码，逗号分隔；留空统计全部监控基金"),
):
    """区间统计：各基金份额变化、区间净申购、累计成交额（用于柱状图对比）。"""
    try:
        code_list = [c.strip() for c in (codes or "").split(",") if c.strip()] or None
        return ok(
            service.range_stats(
                start=start.strip() or None,
                end=end.strip() or None,
                codes=code_list,
            )
        )
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/holdings")
def national_holdings(
    codes: str = Query(..., description="股票代码，逗号分隔，如 601398,600036,601318"),
    scope: str = Query("free", description="free 十大流通股东 | holders 十大股东"),
    refresh: str = Query("0", description="1=绕过缓存强制重取"),
):
    """国家队季报持仓穿透：扫描股票池十大股东，统计累计持仓（按报告期/实体聚合）。

    注意：只能看到前十大股东里的国家队，且为季度快照，非日频。
    """
    code_list = [c.strip() for c in (codes or "").split(",") if c.strip()]
    if not code_list:
        return err("缺少参数 codes", 400)
    if len(code_list) > 800:
        return err("一次最多扫描 800 只（串行拉取较慢），请分批", 400)
    try:
        return ok(holdings.scan_pool(code_list, scope=scope, force=refresh == "1"))
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/signals")
def etf_signals(
    refresh: str = Query("1"),
    date: str = Query(""),
):
    """仅返回当日护盘信号。"""
    try:
        data = service.report(refresh=refresh != "0", date=date.strip() or None)
        return ok(
            {
                "date": data["date"],
                "prev_date": data["prev_date"],
                "index_pct": data["index_pct"],
                "signals": data["signals"],
            }
        )
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)


@router.get("/implied")
def etf_implied_positions(
    codes: str = Query("", description="ETF代码，逗号分隔，如 510300,510050；留空监控全部"),
    date: str = Query("", description="日期 YYYY-MM-DD，留空取今日"),
):
    """国家队借道ETF的基金层面持仓推算（各ETF今日净变化 + 累计推算持仓）。"""
    try:
        code_list = [c.strip() for c in (codes or "").split(",") if c.strip()] or None
        return ok(etf_implied.fund_positions(date=date.strip() or None, codes=code_list))
    except Exception as exc:  # noqa: BLE001
        return err(str(exc), 500)
