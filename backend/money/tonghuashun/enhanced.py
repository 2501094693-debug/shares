"""同花顺「龙虎榜增强版」App H5 接口（``eq.10jqka.com.cn/lhbclient/data/method/``）。

入口来源：手机版页面（``data.hexin.cn/market/...``）会把 App UA 302 到
``eq.10jqka.com.cn/lhbEnhanced/public/{department,stock,capital,index}.html``，
那套 H5 再调这里的 JSON 接口。实测**免登录、免签名**，只要 App UA + 对应 Referer。

接口路径规律是 ``{base}/{method}/{key}/{value}/.../``，常用方法：

- ``department/id/{orgcode}/``            营业部画像（1 年上榜次数 / 经典战绩 / 持仓胜率 / 操作历史）
- ``stockDepartment/stockCode/{code}/``   个股龙虎榜营业部（增强，带 orgcode）
- ``sentList/``                           营业部（游资）榜
- ``indexData/``                          龙虎榜首页（全部 / 机构 / 游资）
- ``amountChart/``                        龙虎榜成交额趋势
- ``lhbDateList/``                        近一年上榜交易日
- ``lhbStocks/``                          近一年上过榜的股票

注意 ``department.stockList`` 与页面文案「最多只显示 600 条」一致，是**近端截断**
（实测 ~650 条、约 1 个多月），不是整 1 年逐条；1 年口径以 ``chartsCount`` /
``greatExample`` / 持仓胜率这些汇总为准。
"""

from __future__ import annotations

from typing import Any

from core.codes import normalize_code, safe_str
from core.fmt import to_float
from core.http import get_json

from money.tonghuashun._common import normalize_orgcode

BASE = "https://eq.10jqka.com.cn/lhbclient/data/method/"
_H5_BASE = "https://eq.10jqka.com.cn/lhbEnhanced/public/"

# 手机 App 内置 WebView 的 UA；普通浏览器 UA 会被当成 H5 降级页。
_UA_APP = (
    "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 "
    "Hexin_Gphone/11.60.0"
)


def _call(path: str, *, referer: str | None = None, timeout: float = 20.0) -> Any:
    url = BASE + path.lstrip("/")
    headers = {
        "User-Agent": _UA_APP,
        "Referer": referer or (_H5_BASE + "index.html"),
        "Accept": "application/json, text/plain, */*",
    }
    payload = get_json(url, headers=headers, timeout=timeout)
    if not isinstance(payload, dict):
        raise RuntimeError("同花顺增强接口返回非 JSON 对象")
    status = payload.get("status_code")
    if status not in (0, "0", None):
        raise RuntimeError(
            f"同花顺增强接口 status_code={status}: {payload.get('status_msg')}"
        )
    return payload.get("data")


def _as_float(value: Any) -> float | None:
    return to_float(safe_str(value).replace(",", ""))


def _norm_operation(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "date": safe_str(row.get("date")),
        "code": safe_str(row.get("stockCode")),
        "name": safe_str(row.get("stockName")),
        "change_pct": _as_float(row.get("rise")),
        "net_amt": _as_float(row.get("money")),
        "is_three": int(_as_float(row.get("isThree")) or 0),
        "market_id": safe_str(row.get("marketId")),
    }


def _norm_classic(raw: Any) -> dict[str, Any] | None:
    if not isinstance(raw, dict) or not raw:
        return None
    return {
        "text": safe_str(raw.get("text")),
        "code": safe_str(raw.get("stockCode")),
        "name": safe_str(raw.get("stockName")),
        "date": safe_str(raw.get("date")),
        "market_id": safe_str(raw.get("marketId")),
    }


def fetch_department(
    orgcode: str,
    *,
    history_limit: int = 0,
    min_net: float | None = None,
) -> dict[str, Any]:
    """营业部画像（增强版，App H5 那套）。

    - ``chartsCount`` → 近一年上榜次数
    - ``greatExample`` → 经典战绩
    - 持仓 1~5 日上涨概率（``date``/``data`` 一一对应）
    - ``stockList`` → 操作历史（近端截断 ~600+ 条）

    ``history_limit`` > 0 截断条数；``min_net``（元）按 ``|净买入额|`` 过滤，
    对齐 App 里的 500 万 / 3000 万 / 5000 万 / 1 亿门槛。
    """
    org = normalize_orgcode(orgcode)
    if not org:
        raise ValueError("无效的营业部 orgcode")
    data = _call(
        f"department/id/{org}/",
        referer=_H5_BASE + f"department.html?id={org}",
    )
    data = data if isinstance(data, dict) else {}

    charts = data.get("charts") if isinstance(data.get("charts"), dict) else {}
    hold_days = charts.get("date") if isinstance(charts.get("date"), list) else []
    hold_rates = charts.get("data") if isinstance(charts.get("data"), list) else []
    hold_win_rate = [
        {"days": int(_as_float(day) or 0), "rate": _as_float(rate)}
        for day, rate in zip(hold_days, hold_rates)
    ]

    rows = data.get("stockList") if isinstance(data.get("stockList"), list) else []
    history = [_norm_operation(row) for row in rows if isinstance(row, dict)]
    if min_net is not None:
        threshold = abs(float(min_net))
        history = [
            row for row in history
            if row["net_amt"] is not None and abs(row["net_amt"]) >= threshold
        ]
    if history_limit and history_limit > 0:
        history = history[: int(history_limit)]

    dates = [row["date"] for row in history if row["date"]]
    net_values = [row["net_amt"] for row in history if row["net_amt"] is not None]
    summary = {
        "count": len(history),
        "date_start": min(dates) if dates else "",
        "date_end": max(dates) if dates else "",
        "net_buy_count": sum(1 for value in net_values if value > 0),
        "net_sell_count": sum(1 for value in net_values if value < 0),
        "total_net_amt": round(sum(net_values), 2) if net_values else None,
    }

    return {
        "orgcode": org,
        "name": safe_str(data.get("name")),
        "year_list_count": int(_as_float(charts.get("chartsCount")) or 0),
        "best_hold_days": int(_as_float(charts.get("greatHolding")) or 0) or None,
        "hold_win_rate": hold_win_rate,
        "classic": _norm_classic(charts.get("greatExample")),
        "summary": summary,
        "history": history,
        "source": "tonghuashun_enhanced",
        "url": _H5_BASE + f"department.html?id={org}",
    }


def _norm_department_row(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "orgcode": safe_str(row.get("id")).lower(),
        "name": safe_str(row.get("name")),
        "up_count": int(_as_float(row.get("upCount")) or 0),
        "net_amt": _as_float(row.get("inflow")),
        "buy_amt": _as_float(row.get("buy")),
        "sell_amt": _as_float(row.get("sale")),
        "department_icon": row.get("departmentIcon") or [],
        "capital_icon": row.get("capitalIcon") or [],
    }


def fetch_stock_departments(code: str) -> dict[str, Any]:
    """个股龙虎榜营业部（增强版，带 orgcode、净买额）。

    返回一段上榜区间（``start``~``end``）里各营业部的汇总结算。
    """
    stock = normalize_code(code)
    if not stock:
        raise ValueError("无效股票代码")
    data = _call(
        f"stockDepartment/stockCode/{stock}/",
        referer=_H5_BASE + f"stock.html?stockCode={stock}",
    )
    data = data if isinstance(data, dict) else {}
    rows = data.get("list") if isinstance(data.get("list"), list) else []
    items = [_norm_department_row(row) for row in rows if isinstance(row, dict)]
    return {
        "code": stock,
        "start": safe_str(data.get("start")),
        "end": safe_str(data.get("end")),
        "count": len(items),
        "items": items,
        "source": "tonghuashun_enhanced",
    }


def fetch_department_rank() -> dict[str, Any]:
    """营业部（游资）榜（``sentList/``），按净买额降序。"""
    data = _call("sentList/", referer=_H5_BASE + "index.html")
    rows = (data or {}).get("list") if isinstance(data, dict) else []
    items = []
    for row in rows or []:
        if not isinstance(row, dict):
            continue
        items.append(
            {
                "orgcode": safe_str(row.get("id")).lower(),
                "name": safe_str(row.get("name")),
                "buy_amt": _as_float(row.get("buy")),
                "sell_amt": _as_float(row.get("sale")),
                "net_amt": _as_float(row.get("net_amount")),
                "win_rate": _as_float(row.get("winningPro")),
            }
        )
    return {"count": len(items), "items": items, "source": "tonghuashun_enhanced"}


def _norm_home_item(row: dict[str, Any]) -> dict[str, Any]:
    item = {
        "code": safe_str(row.get("stockCode")),
        "name": safe_str(row.get("stockName")),
        "change_pct": _as_float(row.get("rise")),
        "market_id": safe_str(row.get("marketId")),
        "inflow": _as_float(row.get("inflow")),
        "reason": safe_str(row.get("reasonList")),
        "is_three": int(_as_float(row.get("isThree")) or 0),
        "capital_icon": row.get("capitalIcon") or [],
        "department_icon": row.get("departmentIcon") or [],
    }
    if "count" in row:
        item["count"] = int(_as_float(row.get("count")) or 0)
    return item


def fetch_lhb_home() -> dict[str, Any]:
    """龙虎榜首页三栏：``all`` 全部 / ``org`` 机构 / ``capital`` 游资。"""
    data = _call("indexData/", referer=_H5_BASE + "index.html")
    data = data if isinstance(data, dict) else {}
    out: dict[str, Any] = {"source": "tonghuashun_enhanced"}
    for key in ("all", "org", "capital"):
        block = data.get(key) if isinstance(data.get(key), dict) else {}
        rows = block.get("list") if isinstance(block.get("list"), list) else []
        out[key] = {
            "date": safe_str(block.get("date")),
            "items": [_norm_home_item(row) for row in rows if isinstance(row, dict)],
        }
    return out


def fetch_amount_chart() -> dict[str, Any]:
    """龙虎榜成交额趋势（``amountChart/``）。"""
    data = _call("amountChart/", referer=_H5_BASE + "index.html")
    charts = (data or {}).get("charts") if isinstance(data, dict) else {}
    charts = charts if isinstance(charts, dict) else {}
    return {
        "dates": charts.get("date") or [],
        "buy": charts.get("buy") or [],
        "sell": charts.get("sale") or [],
        "inflow": charts.get("inflow") or [],
        "source": "tonghuashun_enhanced",
    }


def fetch_lhb_dates() -> list[str]:
    """近一年上榜交易日（``lhbDateList/``）。"""
    data = _call("lhbDateList/", referer=_H5_BASE + "index.html")
    return [safe_str(day) for day in data] if isinstance(data, list) else []


def fetch_lhb_stocks() -> list[dict[str, str]]:
    """近一年上过榜的股票（``lhbStocks/``）。"""
    data = _call("lhbStocks/", referer=_H5_BASE + "index.html")
    rows = data if isinstance(data, list) else []
    return [
        {"code": safe_str(row.get("stockCode")), "market_id": safe_str(row.get("marketId"))}
        for row in rows
        if isinstance(row, dict)
    ]
