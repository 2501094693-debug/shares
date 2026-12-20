"""同花顺龙虎榜 / 营业部 CLI。

    python -m money.tonghuashun --orgcode ff5f15dad72400af              # 增强版营业部画像
    python -m money.tonghuashun --orgcode ff5f15dad72400af --min-net 5000000
    python -m money.tonghuashun --orgcode ff5f15dad72400af --mobile-profile   # 手机版页面画像
    python -m money.tonghuashun --orgcode ff5f15dad72400af --history --page 1
    python -m money.tonghuashun --orgcode ff5f15dad72400af --partners
    python -m money.tonghuashun --stock 600658                          # 手机版个股龙虎榜
    python -m money.tonghuashun --stock-dept 600658                     # 增强版个股营业部
    python -m money.tonghuashun --rank                                  # 营业部（游资）榜
    python -m money.tonghuashun --home                                  # 龙虎榜首页
    python -m money.tonghuashun --amount                                # 成交额趋势
    python -m money.tonghuashun --limitup --date 2026-12-18
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

_BACKEND = Path(__file__).resolve().parents[2]
if str(_BACKEND) not in sys.path:
    sys.path.insert(0, str(_BACKEND))

from money.tonghuashun import (
    fetch_amount_chart,
    fetch_department,
    fetch_department_rank,
    fetch_lhb_dates,
    fetch_lhb_home,
    fetch_limit_up_pool,
    fetch_stock_departments,
    fetch_stock_lhb,
    fetch_yyb_history,
    fetch_yyb_history_all,
    fetch_yyb_partners,
    fetch_yyb_profile,
)


def _dump(payload) -> None:
    print(json.dumps(payload, ensure_ascii=False, indent=2))


def main() -> None:
    parser = argparse.ArgumentParser(description="同花顺龙虎榜 / 营业部接口")
    parser.add_argument("--orgcode", default="", help="营业部 orgcode（hex 或详情页 URL）")
    parser.add_argument("--stock", default="", help="个股代码 → 手机版个股龙虎榜")
    parser.add_argument("--stock-dept", default="", help="个股代码 → 增强版个股营业部")
    parser.add_argument("--history", action="store_true", help="历史上榜明细（ifmarket）")
    parser.add_argument("--partners", action="store_true", help="携手营业部（ifmarket）")
    parser.add_argument("--mobile-profile", action="store_true", help="手机版页面画像（非增强）")
    parser.add_argument("--rank", action="store_true", help="营业部（游资）榜 sentList")
    parser.add_argument("--home", action="store_true", help="龙虎榜首页 indexData")
    parser.add_argument("--amount", action="store_true", help="成交额趋势 amountChart")
    parser.add_argument("--dates", action="store_true", help="近一年上榜交易日")
    parser.add_argument("--limitup", action="store_true", help="涨停池（dataapi）")
    parser.add_argument("--date", default="", help="涨停池日期 YYYY-MM-DD")
    parser.add_argument("--field", default="zmgp", help="携手排序字段 zmgp/sbcs/cygp")
    parser.add_argument("--page", type=int, default=1, help="页码")
    parser.add_argument("--max-pages", type=int, default=1, help="多页合并时翻几页")
    parser.add_argument("--history-limit", type=int, default=0, help="操作历史截断条数")
    parser.add_argument("--min-net", type=float, default=None, help="只看 |净买额|≥该值（元）")
    args = parser.parse_args()

    if args.limitup:
        _dump(fetch_limit_up_pool(date=args.date or None, page=max(1, args.page)))
        return
    if args.stock:
        _dump(fetch_stock_lhb(args.stock))
        return
    if args.stock_dept:
        _dump(fetch_stock_departments(args.stock_dept))
        return
    if args.rank:
        _dump(fetch_department_rank())
        return
    if args.home:
        _dump(fetch_lhb_home())
        return
    if args.amount:
        _dump(fetch_amount_chart())
        return
    if args.dates:
        _dump(fetch_lhb_dates())
        return

    if not args.orgcode:
        parser.error("需要 --orgcode / --stock / --stock-dept / --rank / --home / --amount / --dates / --limitup 之一")

    if args.history:
        if args.max_pages > 1:
            _dump(fetch_yyb_history_all(args.orgcode, max_pages=args.max_pages, page=args.page))
        else:
            _dump(fetch_yyb_history(args.orgcode, page=max(1, args.page)))
        return
    if args.partners:
        _dump(fetch_yyb_partners(args.orgcode, field=args.field, page=max(1, args.page)))
        return
    if args.mobile_profile:
        _dump(fetch_yyb_profile(args.orgcode, history_limit=args.history_limit))
        return

    _dump(
        fetch_department(
            args.orgcode,
            history_limit=args.history_limit,
            min_net=args.min_net,
        )
    )


if __name__ == "__main__":
    main()
