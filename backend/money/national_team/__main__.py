"""国家队监控 CLI。

    python -m money.national_team --report                         # 今日份额差分 + 护盘信号
    python -m money.national_team --snapshot                       # 只抓今日快照落盘
    python -m money.national_team --sync-shares                    # 回填交易所每日份额（默认 800 交易日）
    python -m money.national_team --history 510300                 # 单只 ETF 份额趋势（最近 60 天）
    python -m money.national_team --holdings 601398,600036,601318  # 国家队季报累计持仓
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

_BACKEND = Path(__file__).resolve().parents[2]
if str(_BACKEND) not in sys.path:
    sys.path.insert(0, str(_BACKEND))

from money.national_team.etf_daily import etf_implied, exchange, service, universe
from money.national_team.quarterly import holdings


def _dump(payload) -> None:
    print(json.dumps(payload, ensure_ascii=False, indent=2))


def main() -> None:
    parser = argparse.ArgumentParser(description="国家队 ETF 份额申赎 + 季报持仓监控")
    parser.add_argument("--report", action="store_true", help="今日份额差分 + 护盘信号")
    parser.add_argument("--snapshot", action="store_true", help="只抓取今日快照并落盘")
    parser.add_argument(
        "--sync-shares",
        nargs="?",
        const=800,
        type=int,
        default=None,
        help="回填沪深交易所每日份额历史（可选交易日天数，默认 800）",
    )
    parser.add_argument("--history", default="", help="单只 ETF 份额/净申赎趋势（代码，如 510300）")
    parser.add_argument("--days", type=int, default=60, help="--history 的最近天数")
    parser.add_argument("--holdings", default="", help="季报累计持仓：股票代码逗号分隔，如 601398,600036")
    parser.add_argument("--scope", default="free", help="--holdings 口径：free 十大流通 | holders 十大股东")
    parser.add_argument("--implied", action="store_true", help="推算借道ETF的个股持仓变动（需先有今日与昨日快照）")
    parser.add_argument("--refresh", action="store_true", help="强制实时抓取，不复用缓存")
    args = parser.parse_args()

    if args.snapshot:
        _dump(service.collect(refresh=args.refresh))
        return
    if args.sync_shares is not None:
        _dump(exchange.sync_all(days=args.sync_shares))
        return
    if args.report:
        _dump(service.report(refresh=args.refresh))
        return
    if args.history:
        _dump(service.history(args.history, days=args.days))
        return
    if args.holdings:
        codes = [c.strip() for c in args.holdings.split(",") if c.strip()]
        _dump(holdings.scan_pool(codes, scope=args.scope, force=args.refresh))
        return
    if args.implied:
        _dump(etf_implied.fund_positions())
        return

    print("按板块划分的国家队 ETF 监控清单：")
    for sector, metas in universe.UNIVERSE_BY_SECTOR.items():
        print(f"\n[{sector}]")
        for m in metas:
            print(f"  {m['code']:6}  {m['name']:10} ({m['issuer']})  P{m['priority']}")
    print("\n示例：python -m money.national_team --report")
    print("     python -m money.national_team --holdings 601398,600036,601318")


if __name__ == "__main__":
    main()
