"""同花顺手机版「个股龙虎榜」与营业部 orgcode 映射。

页面 ``data.hexin.cn/market/longhustock/code/{code}/``（UTF-8，服务端渲染）：

- 当日上榜理由、买入 / 卖出总计、净买入额
- 买入前五营业部、卖出前五营业部（每行带 ``/market/lhyyb/orgcode/{orgcode}/`` 链接）
- 席位行上的「游资」标签、跟买成功率 / 卖出成交比

这是把个股 → 营业部 ``orgcode`` 打通、再喂给 :mod:`money.tonghuashun.yyb`
做画像的入口。
"""

from __future__ import annotations

import re
from typing import Any

from core.codes import normalize_code, safe_str

from money.tonghuashun._common import (
    MOBILE_BASE,
    SOURCE,
    mobile_text,
    parse_pct,
    parse_wan,
    parse_yuan,
    strip_tags,
)

STOCK_LHB_PATH = "/market/longhustock/code/{code}/"

_SIGN_RE = re.compile(
    r'<div class="sign[^"]*">\s*([^<]*?)\s*</div>\s*<div class="detail">\s*([^<]*?)\s*</div>',
    re.S,
)
_SEAT_ROW_RE = re.compile(
    r'<tr stockhref="/market/lhyyb/orgcode/([0-9a-fA-F]+)/">(.*?)</tr>',
    re.S,
)


def _summary(html: str) -> dict[str, float | None]:
    out: dict[str, float | None] = {}
    for value_text, label in _SIGN_RE.findall(html):
        text = safe_str(label)
        if "买入总计" in text:
            out["buy_total"] = parse_wan(value_text)
        elif "卖出总计" in text:
            out["sell_total"] = parse_wan(value_text)
        elif "净买入额" in text or "净卖出额" in text:
            out["net"] = parse_wan(value_text)
    return out


def _parse_seats(segment: str, *, side: str) -> list[dict[str, Any]]:
    """``side`` 为 buy / sell，映射第三列字段名。"""
    ratio_key = "follow_success_rate" if side == "buy" else "sell_ratio"
    out: list[dict[str, Any]] = []
    for orgcode, row in _SEAT_ROW_RE.findall(segment):
        yyb_cell = re.search(r'<td class="yyb">\s*<div>(.*?)</div>', row, re.S)
        if not yyb_cell:
            continue
        yyb_html = yyb_cell.group(1)
        name = strip_tags(re.sub(r"<span[^>]*>.*?</span>", "", yyb_html, flags=re.S))

        money_match = re.search(
            r'<div class="red[^"]*">\s*([^<]+?)\s*</div>\s*<div class="blue[^"]*">\s*([^<]+?)\s*</div>',
            row,
            re.S,
        )
        buy_amt = parse_yuan(money_match.group(1)) if money_match else None
        sell_amt = parse_yuan(money_match.group(2)) if money_match else None

        cells = re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)
        ratio = parse_pct(strip_tags(cells[2])) if len(cells) > 2 else None

        out.append(
            {
                "orgcode": orgcode.lower(),
                "name": name,
                "buy_amt": buy_amt,
                "sell_amt": sell_amt,
                "net_amt": (
                    round(buy_amt - sell_amt, 2)
                    if buy_amt is not None and sell_amt is not None
                    else None
                ),
                ratio_key: ratio,
            }
        )
    return out


def fetch_stock_lhb(code: str) -> dict[str, Any]:
    """个股龙虎榜（最新上榜日）：买卖前五营业部 + orgcode + 汇总。"""
    stock = normalize_code(code)
    if not stock:
        raise ValueError("无效股票代码")
    path = STOCK_LHB_PATH.format(code=stock)
    html = mobile_text(path)

    date_match = re.search(r'data-date="([\d-]+)"', html)
    reason_match = re.search(r'<p class="ly-desc">\s*([^<]*?)\s*</p>', html, re.S)

    buy_start = html.find("买入前五营业部")
    sell_start = html.find("卖出前五营业部")
    if buy_start >= 0:
        buy_seg = html[buy_start:sell_start] if sell_start > buy_start else html[buy_start:]
    else:
        buy_seg = ""
    sell_seg = html[sell_start:] if sell_start >= 0 else ""

    return {
        "code": stock,
        "date": date_match.group(1) if date_match else "",
        "reason": strip_tags(reason_match.group(1)) if reason_match else "",
        "summary": _summary(html),
        "buyers": _parse_seats(buy_seg, side="buy"),
        "sellers": _parse_seats(sell_seg, side="sell"),
        "source": SOURCE,
        "url": MOBILE_BASE + path,
    }


def list_orgcodes(code: str) -> list[dict[str, Any]]:
    """从个股龙虎榜页抽出营业部 ``名称 → orgcode`` 映射（买卖前五合并去重）。"""
    pack = fetch_stock_lhb(code)
    seen: dict[str, dict[str, Any]] = {}
    for side, rows in (("buy", pack["buyers"]), ("sell", pack["sellers"])):
        for row in rows:
            org = row["orgcode"]
            if not org:
                continue
            item = seen.setdefault(org, {"orgcode": org, "name": row["name"], "sides": []})
            if side not in item["sides"]:
                item["sides"].append(side)
    return list(seen.values())
