"""同花顺手机版「营业部 / 游资」画像与历史上榜。

三件事：

1. 营业部画像（手机版独有，``data.hexin.cn`` 服务端渲染）::

       GET /market/lhyyb/orgcode/{orgcode}/

   给出近三月 / 近半年 / 近一年三档「主买次数、跟买成功率、动用资金」，
   3 日跟买成功率曲线（隐藏域 ``#time`` / ``#amount``），以及最近成交历史
   （最近 ~9 条、最新一日）。

2. 历史上榜明细（``ifmarket`` 片段，桌面域 ``data.10jqka.com.cn``，GBK）::

       GET /ifmarket/lhbhistory/orgcode/{orgcode}/field/ENDDATE/order/desc/page/{n}/

   10 条/页；正序倒序都只能翻到 ~70 页（约近 2~3 个月），再往后是空表。

3. 携手营业部（同上）::

       GET /ifmarket/xtyyb/orgcode/{orgcode}/field/{field}/sort/desc/page/{n}/

   ``field``：``zmgp`` 携手操作次数 / ``sbcs`` 携手成功率 / ``cygp`` 携手金额。

金额统一以「元」返回；页面原文单位同时保留在 ``*_wan`` / ``*_yi`` 里。
"""

from __future__ import annotations

import re
from typing import Any

from core.codes import safe_str
from core.fmt import to_float

from money.tonghuashun._common import (
    MOBILE_BASE,
    SOURCE,
    desktop_text,
    mobile_text,
    normalize_orgcode,
    parse_pct,
    parse_wan,
    parse_yuan,
    strip_tags,
)

PROFILE_PATH = "/market/lhyyb/orgcode/{orgcode}/"
HISTORY_PATH = "/ifmarket/lhbhistory/orgcode/{orgcode}/field/ENDDATE/order/desc/page/{page}/"
PARTNER_PATH = "/ifmarket/xtyyb/orgcode/{orgcode}/field/{field}/sort/desc/page/{page}/"

# 画像页三档 tab 的顺序（与 HTML 中 top_tab_content 的先后一致）
PERIOD_KEYS = ("3m", "6m", "1y")
PERIOD_LABELS = {"3m": "近三月", "6m": "近半年", "1y": "近一年"}

PARTNER_FIELDS = {
    "zmgp": "携手操作次数",
    "sbcs": "携手成功率",
    "cygp": "携手金额",
}

_SIGN_RE = re.compile(
    r'<div class="sign[^"]*">\s*([^<]*?)\s*</div>\s*<div class="detail">\s*([^<]*?)\s*</div>',
    re.S,
)


def _period_field(label: str) -> str:
    text = safe_str(label)
    if "主买次数" in text:
        return "main_buy_count"
    if "跟买成功率" in text:
        return "follow_success_rate"
    if "动用资金" in text:
        return "capital_yi"
    return ""


def _parse_stat_pairs(fragment: str) -> dict[str, float | int | None]:
    out: dict[str, float | int | None] = {}
    for value_text, label in _SIGN_RE.findall(fragment):
        field = _period_field(label)
        if not field:
            continue
        if field == "main_buy_count":
            number = to_float(value_text)
            out[field] = int(number) if number is not None else None
        else:
            out[field] = to_float(value_text)
    return out


def _hidden_input(html: str, input_id: str) -> str:
    match = re.search(
        rf'id=["\']{re.escape(input_id)}["\'][^>]*value=["\']([^"\']*)["\']',
        html,
    )
    return safe_str(match.group(1)) if match else ""


def _parse_curve(html: str) -> dict[str, list[Any]]:
    amounts = [
        number
        for number in (to_float(part) for part in _hidden_input(html, "amount").split(","))
        if number is not None
    ]
    dates = [part for part in _hidden_input(html, "time").split(",") if part]
    return {"dates": dates, "values": amounts}


def _parse_trade_history(html: str, *, limit: int = 0) -> list[dict[str, Any]]:
    """营业部画像页的「成交历史」（最近 ~9 条、最新一日）。"""
    anchor = html.find("成交历史")
    segment = html[anchor:] if anchor >= 0 else html
    rows = re.findall(r'<tr stockhref="([^"]+)">(.*?)</tr>', segment, re.S)
    out: list[dict[str, Any]] = []
    for _href, row in rows:
        date_match = re.search(r'<td class="time">\s*<p>\s*([^<]+?)\s*</p>', row, re.S)
        name_match = re.search(r'<p class="title">\s*([^<]+?)\s*</p>', row, re.S)
        code_match = re.search(r'<p class="numble">\s*([^<]+?)\s*</p>', row, re.S)
        money_match = re.search(
            r'<div class="red[^"]*">\s*([^<]+?)\s*</div>\s*<div class="blue[^"]*">\s*([^<]+?)\s*</div>',
            row,
            re.S,
        )
        pct_match = re.search(r'<p class="right\s+(?:blue|red)[^"]*">\s*([^<]+?)\s*</p>', row, re.S)
        if not (date_match and name_match and code_match):
            continue
        buy_raw = money_match.group(1) if money_match else ""
        sell_raw = money_match.group(2) if money_match else ""
        buy_amt = parse_yuan(buy_raw)
        sell_amt = parse_yuan(sell_raw)
        out.append(
            {
                "date": safe_str(date_match.group(1)),
                "code": safe_str(code_match.group(1)),
                "name": safe_str(name_match.group(1)),
                "buy_amt": buy_amt,
                "sell_amt": sell_amt,
                "net_amt": (
                    round(buy_amt - sell_amt, 2)
                    if buy_amt is not None and sell_amt is not None
                    else None
                ),
                "buy_text": safe_str(buy_raw),
                "sell_text": safe_str(sell_raw),
                "change_pct": parse_pct(pct_match.group(1)) if pct_match else None,
            }
        )
        if limit and len(out) >= limit:
            break
    return out


def fetch_yyb_profile(orgcode: str, *, history_limit: int = 0) -> dict[str, Any]:
    """营业部画像：三档统计 + 3 日跟买成功率曲线 + 成交历史。

    ``orgcode`` 可传 hex 段，也可直接传详情页 URL。
    ``history_limit`` > 0 时截断成交历史条数（默认全要，约 9 条）。
    """
    org = normalize_orgcode(orgcode)
    if not org:
        raise ValueError("无效的营业部 orgcode")
    path = PROFILE_PATH.format(orgcode=org)
    html = mobile_text(path)

    title = re.search(r"<title>\s*([^<]+?)\s*</title>", html, re.S)
    name = strip_tags(title.group(1)) if title else ""

    blocks = re.findall(
        r'<div class="top_tab_content[^"]*"[^>]*>(.*?)(?=<div class="top_tab_content|<div class="desc")',
        html,
        re.S,
    )
    periods: dict[str, dict[str, Any]] = {}
    for key, block in zip(PERIOD_KEYS, blocks):
        stat = _parse_stat_pairs(block)
        stat["label"] = PERIOD_LABELS[key]
        periods[key] = stat

    return {
        "orgcode": org,
        "name": name,
        "periods": periods,
        "follow_success_curve": _parse_curve(html),
        "history": _parse_trade_history(html, limit=history_limit),
        "source": SOURCE,
        "url": MOBILE_BASE + path,
    }


def _parse_lhb_history(html: str) -> list[dict[str, Any]]:
    body = re.search(r"<tbody[^>]*>(.*?)</tbody>", html, re.S)
    if not body:
        return []
    out: list[dict[str, Any]] = []
    for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", body.group(1), re.S):
        cells = re.findall(r"<td[^>]*>(.*?)</td>", tr, re.S)
        if len(cells) < 7:
            continue
        link = re.search(
            r'href="/market/lhbgg/code/(\d{6})/date/([\d-]+)/rid/(\d+)/"[^>]*>([^<]+)</a>',
            cells[1],
        )
        code = link.group(1) if link else ""
        name = link.group(4) if link else strip_tags(cells[1])
        rid = link.group(3) if link else ""
        date = strip_tags(cells[0])[:10]
        buy_amt = parse_wan(cells[4])
        sell_amt = parse_wan(cells[5])
        net_amt = parse_wan(cells[6])
        out.append(
            {
                "date": date,
                "code": code,
                "name": name,
                "rid": rid,
                "reason": strip_tags(cells[2]),
                "change_pct": parse_pct(cells[3]),
                "buy_amt": buy_amt,
                "sell_amt": sell_amt,
                "net_amt": net_amt,
                "buy_wan": round(buy_amt / 1e4, 2) if buy_amt is not None else None,
                "sell_wan": round(sell_amt / 1e4, 2) if sell_amt is not None else None,
                "net_wan": round(net_amt / 1e4, 2) if net_amt is not None else None,
                "sector": strip_tags(cells[7]) if len(cells) > 7 else "",
            }
        )
    return out


def fetch_yyb_history(orgcode: str, *, page: int = 1) -> dict[str, Any]:
    """历史上榜明细单页（10 条/页，倒数第 ``page`` 页）。"""
    org = normalize_orgcode(orgcode)
    if not org:
        raise ValueError("无效的营业部 orgcode")
    page_no = max(1, int(page))
    html = desktop_text(HISTORY_PATH.format(orgcode=org, page=page_no))
    items = _parse_lhb_history(html)
    return {
        "orgcode": org,
        "page": page_no,
        "count": len(items),
        "is_last": len(items) < 10,
        "items": items,
        "source": SOURCE,
    }


def fetch_yyb_history_all(
    orgcode: str,
    *,
    max_pages: int = 70,
    page: int = 1,
) -> dict[str, Any]:
    """翻完全部历史上榜（默认最多 70 页 ≈ 近 2~3 个月，实测上限）。"""
    org = normalize_orgcode(orgcode)
    if not org:
        raise ValueError("无效的营业部 orgcode")
    start = max(1, int(page))
    limit = max(1, int(max_pages))
    collected: list[dict[str, Any]] = []
    last = start - 1
    for page_no in range(start, start + limit):
        pack = fetch_yyb_history(org, page=page_no)
        last = page_no
        collected.extend(pack["items"])
        if pack["is_last"]:
            break
    return {
        "orgcode": org,
        "pages": last - start + 1,
        "count": len(collected),
        "items": collected,
        "source": SOURCE,
    }


def _parse_partners(html: str) -> list[dict[str, Any]]:
    body = re.search(r"<tbody[^>]*>(.*?)</tbody>", html, re.S)
    if not body:
        return []
    out: list[dict[str, Any]] = []
    for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", body.group(1), re.S):
        cells = re.findall(r"<td[^>]*>(.*?)</td>", tr, re.S)
        if len(cells) < 4:
            continue
        head = re.search(
            r'href="/market/lhbyyb/orgcode/([0-9a-fA-F]+)/"[^>]*>([^<]+)</a>',
            cells[0],
        )
        if not head:
            continue
        stocks = [
            {"code": code, "name": safe_str(name)}
            for code, name in re.findall(
                r'href="/market/lhbgg/code/(\d{6})/"[^>]*>([^<]+)</a>', cells[4]
            )
        ] if len(cells) > 4 else []
        count = to_float(strip_tags(cells[1]))
        out.append(
            {
                "orgcode": head.group(1).lower(),
                "name": strip_tags(head.group(2)),
                "coop_count": int(count) if count is not None else None,
                "success_rate": parse_pct(cells[2]),
                "amount_yi": to_float(strip_tags(cells[3])),
                "stocks": stocks,
            }
        )
    return out


def fetch_yyb_partners(
    orgcode: str,
    *,
    field: str = "zmgp",
    page: int = 1,
) -> dict[str, Any]:
    """携手营业部单页。``field``: zmgp / sbcs / cygp。"""
    org = normalize_orgcode(orgcode)
    if not org:
        raise ValueError("无效的营业部 orgcode")
    key = safe_str(field).lower() or "zmgp"
    if key not in PARTNER_FIELDS:
        raise ValueError("field 须为 zmgp / sbcs / cygp")
    page_no = max(1, int(page))
    html = desktop_text(PARTNER_PATH.format(orgcode=org, field=key, page=page_no))
    items = _parse_partners(html)
    return {
        "orgcode": org,
        "field": key,
        "field_label": PARTNER_FIELDS[key],
        "page": page_no,
        "count": len(items),
        "is_last": len(items) < 10,
        "items": items,
        "source": SOURCE,
    }


def fetch_yyb_partners_all(
    orgcode: str,
    *,
    field: str = "zmgp",
    max_pages: int = 20,
) -> dict[str, Any]:
    """翻完全部携手营业部（默认最多 20 页）。"""
    org = normalize_orgcode(orgcode)
    if not org:
        raise ValueError("无效的营业部 orgcode")
    collected: list[dict[str, Any]] = []
    pages = 0
    for page_no in range(1, max(1, int(max_pages)) + 1):
        pack = fetch_yyb_partners(org, field=field, page=page_no)
        pages = page_no
        collected.extend(pack["items"])
        if pack["is_last"]:
            break
    return {
        "orgcode": org,
        "field": safe_str(field).lower() or "zmgp",
        "pages": pages,
        "count": len(collected),
        "items": collected,
        "source": SOURCE,
    }
