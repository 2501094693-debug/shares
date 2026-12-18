"""个股股市融资：带缓存的统一入口 ``get_financing``。

汇总三个口径：

- ``seo`` / ``rights``：东财 F10 逐笔增发 / 配股（自上市以来，含真实募资额）；
- ``summary.cashflow_*``：现金流量表年报累计（股权 / 债券 / 借款，仅约 15 年）；
- ``summary.dividend_total``：历年累计现金分红（用于算净融资）。
"""

from __future__ import annotations

import logging
import time
from typing import Any

from core.cache import TtlCache
from core.codes import normalize_code

from company.statistics.dividend._common import fetch_f10_pack
from company.statistics.financing._common import (
    annual_cashflow,
    dividend_total,
    fetch_company_survey,
    meta_name,
    parse_ipo,
    parse_rights,
    parse_seo,
)

FINANCING_TTL = 6 * 3600
_cache = TtlCache(FINANCING_TTL)
logger = logging.getLogger(__name__)

_NOTE = (
    "口径说明：ipo 为首发募资（东财公司概况 fxxg，净募资/募资总额）；"
    "seo/rights 为自上市以来逐笔增发/配股（真实募资额，含配股募资总额、增发净募资）；"
    "total_raise = IPO + 增发 + 配股（全部股权融资逐笔合计）；"
    "cashflow_* 取自现金流量表年报累计，仅覆盖约 15 年，含 IPO/增发/配股/可转债转股/股权激励，"
    "与逐笔事件口径不同不可简单相加；券商/银行/保险等金融机构现金流量表模板不同，cashflow_* 可能不准，以逐笔事件为准；"
    "dividend_total 为历年累计现金分红；net_from_market = 股权融资合计 − 累计现金分红，为「从股市净拿钱」近似。"
)


def _empty(code: str) -> dict[str, Any]:
    return {
        "code": code,
        "name": "",
        "source": "",
        "summary": {
            "ipo_net_raise": None,
            "ipo_date": "",
            "ipo_price": None,
            "ipo_issue_num": None,
            "seo_total": None,
            "seo_count": 0,
            "rights_total": None,
            "rights_count": 0,
            "stock_raise_total": None,
            "total_raise": None,
            "cashflow_invest_total": None,
            "cashflow_bond_total": None,
            "cashflow_loan_total": None,
            "cashflow_coverage": "",
            "dividend_total": None,
            "net_from_market": None,
        },
        "ipo": None,
        "seo": [],
        "rights": [],
        "cashflow_series": [],
        "note": _NOTE,
    }


def _sum_funds(items: list[dict[str, Any]]) -> float | None:
    total = 0.0
    found = False
    for item in items:
        val = item.get("raise_funds")
        if isinstance(val, (int, float)):
            total += val
            found = True
    return total if found else None


def _full_dividend_total(code: str, pack: dict[str, Any]) -> float | None:
    """累计现金分红优先用分红模块全历史 ``cash_by_year``，回退 F10 ``lnfhrz``。

    ``lnfhrz`` 只覆盖最近约 6 年；南航(600029)等公司在该窗口内恰好都是 0 派现，
    直接用 lnfhrz 会错误显示为 0 累计，故改用与分红明细同源的全历史。
    """
    try:
        from company.statistics.dividend.fetcher import get_dividends

        dv = get_dividends(code, scope="all")
        cash = dv.get("cash_by_year") or []
        total = 0.0
        found = False
        for row in cash:
            val = row.get("cash_dividend")
            if isinstance(val, (int, float)):
                total += val
                found = True
        if found:
            return total
    except Exception as exc:  # noqa: BLE001
        logger.warning("分红全历史拉取失败 %s，回退 lnfhrz: %s", code, exc)
    return dividend_total(pack.get("lnfhrz"))


def _build(code: str, limit: int) -> dict[str, Any]:
    norm = normalize_code(code)
    out = _empty(norm)

    pack = fetch_f10_pack(norm)
    seo = parse_seo(pack.get("zfmx"))
    rights = parse_rights(pack.get("pgmx"))
    name = meta_name(pack)

    survey = fetch_company_survey(norm)
    ipo = parse_ipo(survey)
    if not name:
        jbzl = survey.get("jbzl") if isinstance(survey, dict) else None
        if isinstance(jbzl, list) and jbzl:
            jbzl = jbzl[0]
        if isinstance(jbzl, dict):
            name = str(jbzl.get("SECURITY_NAME_ABBR") or "").strip()

    cf_series: list[dict[str, Any]] = []
    cash: dict[str, Any] = {}
    try:
        from company.news.financialreport.statements import fetch_all_statements

        statements = fetch_all_statements(norm, page_size=limit)
        cf_rows = (statements.get("statements") or {}).get("cashflow") or []
        cash = annual_cashflow(cf_rows)
        cf_series = cash.get("series") or []
    except Exception:  # noqa: BLE001 — 报表失败不拖垮逐笔事件
        cash = {}

    seo_total = _sum_funds(seo)
    rights_total = _sum_funds(rights)
    stock_raise_total = None
    if pack:
        # 成功拿到 F10 分块：无事件即视为 0（区别于「无数据」）
        seo_total = seo_total if seo_total is not None else 0.0
        rights_total = rights_total if rights_total is not None else 0.0
        stock_raise_total = seo_total + rights_total

    ipo_net = None
    if ipo:
        ipo_net = ipo.get("net_raise")
        if ipo_net is None:
            ipo_net = ipo.get("total_funds")

    # 股权融资合计 = IPO + 增发 + 配股（逐笔）
    total_raise = None
    if stock_raise_total is not None or ipo_net is not None:
        total_raise = (stock_raise_total or 0.0) + (ipo_net or 0.0)

    div_total = _full_dividend_total(norm, pack)

    net_from_market = None
    if total_raise is not None and div_total is not None:
        net_from_market = total_raise - div_total

    coverage = ""
    if cash.get("years"):
        coverage = f"{cash['start']} ~ {cash['end']}（{cash['years']}期年报）"

    out.update(
        {
            "name": name,
            "ipo": ipo,
            "seo": seo,
            "rights": rights,
            "cashflow_series": cf_series,
            "summary": {
                "ipo_net_raise": ipo_net,
                "ipo_date": (ipo or {}).get("listing_date", ""),
                "ipo_price": (ipo or {}).get("issue_price"),
                "ipo_issue_num": (ipo or {}).get("issue_num"),
                "seo_total": seo_total,
                "seo_count": len(seo),
                "rights_total": rights_total,
                "rights_count": len(rights),
                "stock_raise_total": stock_raise_total,
                "total_raise": total_raise,
                "cashflow_invest_total": cash.get("invest_cash"),
                "cashflow_bond_total": cash.get("bond_cash"),
                "cashflow_loan_total": cash.get("loan_cash"),
                "cashflow_coverage": coverage,
                "dividend_total": div_total,
                "net_from_market": net_from_market,
            },
        }
    )
    has_data = bool(ipo or seo or rights) or cash.get("invest_cash") is not None
    out["source"] = "eastmoney" if has_data else ""
    return out


def _has_payload(data: dict[str, Any]) -> bool:
    return bool(data) and bool(data.get("source"))


def get_financing(
    code: str,
    *,
    limit: int = 60,
    force: bool = False,
) -> dict[str, Any]:
    """个股股市融资汇总。``limit`` 为现金流量表拉取的报告期上限。"""
    norm = normalize_code(code)
    if not norm:
        raise ValueError("无效股票代码")

    cap = max(1, min(int(limit or 60), 60))
    cache_key = f"financing:{norm}:{cap}"
    now = time.time()
    if not force:
        hit = _cache.get(cache_key)
        if hit is not None:
            return hit

    data = _build(norm, cap)
    if _has_payload(data):
        _cache.put(cache_key, data, cached_at=now)
    return data
