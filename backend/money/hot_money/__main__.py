"""CLI 入口。

用法::

    python -m money.hot_money                      # 近 10 日游资三榜
    python -m money.hot_money rankings 20          # 近 20 日三榜
    python -m money.hot_money volume 20            # 成交额最大榜单
    python -m money.hot_money win-top 20           # 胜率最高榜单
    python -m money.hot_money win-bottom 20        # 胜率最低榜单
    python -m money.hot_money seat 某营业部 30     # 某游资席位明细
    python -m money.hot_money backfill 10          # 回补近 10 日席位
"""

from __future__ import annotations

import sys
from typing import Optional, Sequence

from money.hot_money import service


def _pct(value: Optional[float]) -> str:
    return "-" if value is None else f"{value:.2f}%"


def _yi(value: Optional[float]) -> str:
    if value is None:
        return "-"
    return f"{value:+.4f}亿"


def _print_rank(title: str, rows: list[dict]) -> None:
    print(f"\n==== {title} ====")
    if not rows:
        print("  （无数据，可能尚未回补，请先运行 backfill）")
        return
    for idx, s in enumerate(rows, start=1):
        print(
            f"  {idx:>2}. {s['dept']}\n"
            f"      成交额 {s['amount_yi']:.4f}亿 | 上榜 {s['appear']} 次 / {s['stock_count']} 只"
            f" | 净额 {_yi(s['net_yi'])}"
            f" | 胜率 {_pct(s['win_rate'])}（样本 {s['sample']}，{s['horizon_label']}）"
        )


def main(argv: Optional[Sequence[str]] = None) -> None:
    args = list(sys.argv[1:] if argv is None else argv)
    cmd = args[0] if args else "rankings"

    if cmd == "backfill":
        days = int(args[1]) if len(args) > 1 else 5
        out = service.backfill(days=days, force=True)
        print(f"回补交易日 {out['dates']}，游资席位记录 {out['matched']} 条")
        return

    if cmd == "seat":
        if len(args) < 2:
            print("用法: python -m money.hot_money seat <营业部名称> [days]")
            return
        dept = args[1]
        days = int(args[2]) if len(args) > 2 else 30
        data = service.seat_detail(dept=dept, days=days)
        stat = data.get("stat") or {}
        print(f"游资席位: {data['dept']}  近 {data['days']} 日记录 {data['record_count']} 条")
        if stat:
            print(
                f"  成交额 {stat['amount_yi']:.4f}亿 | 上榜 {stat['appear']} 次"
                f" | 胜率 {_pct(stat['win_rate'])}（样本 {stat['sample']}）"
            )
        for r in data.get("rows") or []:
            print(
                f"  {r['date']} {r['code']} {r.get('stock_name') or ''}"
                f" | 买={r['buy']} 卖={r['sell']} 净={r['net']}"
                f" | d1={r.get('d1')} d5={r.get('d5')}"
                f" | {r.get('reason') or ''}"
            )
        return

    days = int(args[1]) if len(args) > 1 else 10
    top = int(args[2]) if len(args) > 2 else 20
    data = service.rankings(days=days, top=top)

    print(
        f"游资动向（东财龙虎榜席位口径）：近 {data['days']} 交易日 {data['dates']}，"
        f"胜率期限={data['horizon_label']}"
    )

    if cmd == "volume":
        _print_rank("成交额最大的游资（附胜率）", data["volume_top"])
    elif cmd == "win-top":
        _print_rank("胜率最高的游资", data["win_top"])
    elif cmd == "win-bottom":
        _print_rank("胜率最低的游资", data["win_bottom"])
    else:
        _print_rank("成交额最大的游资（附胜率）", data["volume_top"])
        _print_rank("胜率最高的游资", data["win_top"])
        _print_rank("胜率最低的游资", data["win_bottom"])


if __name__ == "__main__":
    main()
