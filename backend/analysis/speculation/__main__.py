"""命令行：涨跌停行业炒作 / 退潮。

    python -m analysis.speculation
    python -m analysis.speculation --days 8
    python -m analysis.speculation --days 5 --json
    python -m analysis.speculation --date 20261201
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

_BACKEND = Path(__file__).resolve().parents[2]
if str(_BACKEND) not in sys.path:
    sys.path.insert(0, str(_BACKEND))

from analysis.speculation.service import DEFAULT_SPEC_DAYS, service

_LEVEL_LABEL = {"l1": "一级", "l2": "二级", "l3": "三级"}


def _print_side(title: str, levels: dict) -> None:
    print(title)
    empty = True
    for level in ("l3", "l2", "l1"):
        rows = list((levels or {}).get(level) or [])
        if not rows:
            continue
        empty = False
        label = _LEVEL_LABEL[level]
        for row in rows:
            name = str(row.get("name") or "")
            total = int(row.get("total") or 0)
            up = int(row.get("up_count") or 0)
            down = int(row.get("down_count") or 0)
            print(f"  【{label}】{name}  涨停 {up}/{total}  跌停 {down}/{total}")
    if empty:
        print("  无")
    print()


def _print_strong(title: str, rows: list[dict], *, up: bool) -> None:
    print(title)
    if not rows:
        print("  无")
        print()
        return
    for row in rows:
        if up:
            board = str(row.get("high_days") or "").strip()
            if not board:
                board = f"{row.get('board_count') or ''}板"
            tag = board
        else:
            chg = row.get("change_pct")
            tag = f"{chg:.2f}%" if isinstance(chg, (int, float)) else "—"
        sw = " / ".join(
            part
            for part in (
                str(row.get("l1_name") or ""),
                str(row.get("l2_name") or ""),
                str(row.get("l3_name") or ""),
            )
            if part
        )
        print(
            f"  {row.get('code', '')}  {row.get('name', '')}  {tag}"
            + (f"  {sw}" if sw else "")
        )
    print()


def _print_day(day: dict) -> None:
    print(
        f"==== {day.get('date')}  涨停 {day.get('limit_up_count')}  "
        f"跌停 {day.get('limit_down_count')} ===="
    )
    speculation = day.get("speculation") or {}
    fade = day.get("fade") or {}
    _print_side("【炒作】", speculation)
    _print_strong(
        "【强势炒作股】",
        list(speculation.get("strong") or day.get("strong") or []),
        up=True,
    )
    _print_side("【退潮】", fade)
    _print_strong("【强势退潮股】", list(fade.get("strong") or []), up=False)


def main() -> None:
    parser = argparse.ArgumentParser(description="涨跌停行业炒作 / 退潮")
    parser.add_argument("--days", type=int, default=DEFAULT_SPEC_DAYS)
    parser.add_argument("--date", type=str, default="", help="单日 YYYYMMDD / YYYY-MM-DD")
    parser.add_argument("--refresh", action="store_true")
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    if args.date:
        data = service.day(args.date, force=args.refresh)
        if args.json:
            print(json.dumps(data, ensure_ascii=False, indent=2))
            return
        _print_day(data)
        return

    data = service.recent(days=args.days, force=args.refresh)
    if args.json:
        print(json.dumps(data, ensure_ascii=False, indent=2))
        return

    print(
        f"updated={data.get('updated_at')}  days={data.get('count')}  "
        f"涨停合计={data.get('limit_up_total')}  跌停合计={data.get('limit_down_total')}"
    )
    for day in data.get("items") or []:
        print()
        _print_day(day)
    errors = data.get("errors") or []
    if errors:
        print("errors:", "; ".join(errors))


if __name__ == "__main__":
    main()
