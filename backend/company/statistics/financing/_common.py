"""个股股市融资：请求复用与字段解析。

「从股市融资」拆成三块口径：

- 首发（IPO）：东财 F10「公司概况」页 ``CompanySurvey/PageAjax`` 的 ``fxxg``
  （发行相关：``NET_RAISE_FUNDS`` 净募资 / ``TOTAL_FUNDS`` 募资总额 / 发行价 /
  发行数量 / 上市日期）。
- 股权融资（增发 / 配股）：东财 F10「分红融资」页 ``BonusFinancing/PageAjax``,
  ``zfmx``（增发明细，``NET_RAISE_FUNDS`` 净募资）/ ``pgmx``（配股明细，
  ``TOTAL_RAISE_FUNDS`` 募资总额）。均为**自上市以来逐笔**事件。
- 股权现金口径：财报现金流量表「吸收投资收到的现金」``ACCEPT_INVEST_CASH``
  （IPO / 增发 / 配股 / 可转债转股 / 股权激励行权），**仅覆盖约 15 年年报**。
- 债券 / 借款：现金流量表 ``ISSUE_BOND``（发行债券收到现金）/
  ``RECEIVE_LOAN_CASH``（取得借款收到现金，非股市，仅作对照）。

金额统一为**元**。
"""

from __future__ import annotations

import logging
from typing import Any

from core.codes import em_code
from core.fmt import to_float
from core.http import browser_get

logger = logging.getLogger(__name__)

_SURVEY_URL = "https://emweb.securities.eastmoney.com/PC_HSF10/CompanySurvey/PageAjax"
_SURVEY_HEADERS = {"Referer": "https://emweb.securities.eastmoney.com/"}

# 现金流量表：逐期累计（年报即全年）字段
CF_INVEST = "ACCEPT_INVEST_CASH"   # 吸收投资收到的现金（股权融资）
CF_BOND = "ISSUE_BOND"             # 发行债券收到的现金
CF_LOAN = "RECEIVE_LOAN_CASH"      # 取得借款收到的现金


def _date(value: Any) -> str:
    text = str(value or "").strip()
    return text[:10] if len(text) >= 10 else text


def fetch_company_survey(code: str) -> dict[str, Any]:
    """东财 F10「公司概况」原始 JSON（含 ``jbzl`` 基本资料 / ``fxxg`` 发行相关）。"""
    ec = em_code(code)
    if not ec:
        return {}
    try:
        resp = browser_get(_SURVEY_URL, params={"code": ec}, headers=_SURVEY_HEADERS, timeout=25)
        resp.raise_for_status()
        payload = resp.json()
    except Exception as exc:  # noqa: BLE001
        logger.warning("东财公司概况拉取失败 %s: %s", code, exc)
        return {}
    return payload if isinstance(payload, dict) else {}


def parse_ipo(survey: dict[str, Any] | None) -> dict[str, Any] | None:
    """``fxxg`` 单行 → 首发（IPO）募资。优先净募资 ``NET_RAISE_FUNDS``。"""
    row = (survey or {}).get("fxxg")
    if isinstance(row, list):
        row = row[0] if row else None
    if not isinstance(row, dict):
        return None
    net = to_float(row.get("NET_RAISE_FUNDS"))
    gross = to_float(row.get("TOTAL_FUNDS"))
    listing = _date(row.get("LISTING_DATE"))
    if net is None and gross is None and not listing:
        return None
    return {
        "listing_date": listing,
        "issue_date": _date(row.get("ONLINE_ISSUE_DATE")),
        "issue_price": to_float(row.get("ISSUE_PRICE")),
        "issue_num": to_float(row.get("TOTAL_ISSUE_NUM")),
        "net_raise": net,
        "total_funds": gross,
        "issue_fee": to_float(row.get("DEC_SUMISSUEFEE")),
        "way": str(row.get("ISSUE_WAY") or "").strip(),
    }


def parse_seo_row(row: dict[str, Any]) -> dict[str, Any] | None:
    """``zfmx`` 单行 → 一次增发（``NET_RAISE_FUNDS`` 为净募资额）。"""
    if not isinstance(row, dict):
        return None
    notice = _date(row.get("NOTICE_DATE"))
    listing = _date(row.get("LISTING_DATE"))
    if not (notice or listing):
        return None
    return {
        "notice_date": notice,
        "listing_date": listing,
        "issue_num": to_float(row.get("ISSUE_NUM")),
        "raise_funds": to_float(row.get("NET_RAISE_FUNDS")),
        "issue_price": to_float(row.get("ISSUE_PRICE")),
        "way": str(row.get("ISSUE_WAY_EXPLAIN") or "").strip(),
    }


def parse_rights_row(row: dict[str, Any]) -> dict[str, Any] | None:
    """``pgmx`` 单行 → 一次配股（``TOTAL_RAISE_FUNDS`` 为募资总额）。"""
    if not isinstance(row, dict):
        return None
    notice = _date(row.get("NOTICE_DATE"))
    if not notice:
        return None
    return {
        "notice_date": notice,
        "issue_num": to_float(row.get("ISSUE_NUM")),
        "raise_funds": to_float(row.get("TOTAL_RAISE_FUNDS")),
        "issue_price": to_float(row.get("ISSUE_PRICE")),
        "ratio": str(row.get("EVENT_EXPLAIN") or "").strip(),
        "equity_record_date": _date(row.get("EQUITY_RECORD_DATE")),
        "ex_dividend_date": _date(row.get("EX_DIVIDEND_DATEE")),
    }


def parse_seo(rows: list[dict[str, Any]] | None) -> list[dict[str, Any]]:
    items = [parsed for row in (rows or []) if (parsed := parse_seo_row(row))]
    items.sort(key=lambda d: str(d.get("listing_date") or d.get("notice_date") or ""), reverse=True)
    return items


def parse_rights(rows: list[dict[str, Any]] | None) -> list[dict[str, Any]]:
    items = [parsed for row in (rows or []) if (parsed := parse_rights_row(row))]
    items.sort(key=lambda d: str(d.get("notice_date") or ""), reverse=True)
    return items


def annual_cashflow(cf_rows: list[dict[str, Any]] | None) -> dict[str, Any]:
    """对年报（REPORT_DATE 月份=12）行提取股权/债券/借款融资现金。

    季度 / 半年报是「年内累计数」，多期相加会重复放大，故只取年报行；
    ``series`` 一并返回供前端画年度柱状。
    """
    annual = [
        r
        for r in (cf_rows or [])
        if isinstance(r, dict) and str(r.get("REPORT_DATE") or "")[5:7] == "12"
    ]
    annual.sort(key=lambda r: str(r.get("REPORT_DATE") or ""))

    def _sum(key: str) -> float | None:
        total = 0.0
        found = False
        for row in annual:
            val = to_float(row.get(key))
            if val is not None:
                total += val
                found = True
        return total if found else None

    dates = [_date(r.get("REPORT_DATE")) for r in annual if r.get("REPORT_DATE")]
    series = [
        {
            "date": _date(row.get("REPORT_DATE")),
            "year": _date(row.get("REPORT_DATE"))[:4],
            "invest_cash": to_float(row.get(CF_INVEST)),
            "bond_cash": to_float(row.get(CF_BOND)),
            "loan_cash": to_float(row.get(CF_LOAN)),
        }
        for row in annual
    ]
    return {
        "years": len(annual),
        "start": dates[0] if dates else "",
        "end": dates[-1] if dates else "",
        "invest_cash": _sum(CF_INVEST),
        "bond_cash": _sum(CF_BOND),
        "loan_cash": _sum(CF_LOAN),
        "series": series,
    }


def dividend_total(lnfhrz_rows: list[dict[str, Any]] | None) -> float | None:
    """``lnfhrz`` 历年现金分红总额逐项相加 → 累计现金分红。"""
    total = 0.0
    found = False
    for row in lnfhrz_rows or []:
        if not isinstance(row, dict):
            continue
        val = to_float(row.get("TOTAL_DIVIDEND"))
        if val is not None:
            total += val
            found = True
    return total if found else None


def meta_name(pack: dict[str, Any]) -> str:
    """从 F10 pack 任一分块取公司简称。"""
    for key in ("zfmx", "pgmx", "fhyx", "lnfhrz"):
        rows = pack.get(key) if isinstance(pack, dict) else None
        for row in rows or []:
            if isinstance(row, dict):
                name = str(row.get("SECURITY_NAME_ABBR") or "").strip()
                if name:
                    return name
    return ""
