"""python -m company.news.theme

    python -m company.news.theme 603296
    python -m company.news.theme 603296 --no-percent
    python -m company.news.theme 603296 --json
    python -m company.news.theme 603296 --points
    python -m company.news.theme 600519 --key-points
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

_BACKEND = Path(__file__).resolve().parents[3]
if str(_BACKEND) not in sys.path:
    sys.path.insert(0, str(_BACKEND))

from core.codes import safe_str

from company.news.theme.service import get_key_points, get_theme


def _cli_print(text: str) -> None:
    try:
        print(text)
    except UnicodeEncodeError:
        enc = getattr(sys.stdout, "encoding", None) or "utf-8"
        print(text.encode(enc, errors="replace").decode(enc, errors="replace"))


def _print_theme(pack: dict[str, Any], limit: int) -> None:
    items = pack.get("items") or []
    shown = items if limit <= 0 else items[:limit]
    _cli_print(
        f"{pack.get('code')} {pack.get('name') or ''} market={pack.get('market') or ''} "
        f"concepts={pack.get('count')}"
    )
    for i, row in enumerate(shown, 1):
        label = ",".join(row.get("labels") or [])
        label_bit = f" [{label}]" if label else ""
        zdf = row.get("zdf") or "--"
        _cli_print(f"  [{i}] {row.get('name')}{label_bit}  {zdf}%  cid={row.get('cid')}")
        leaders = row.get("leaders") or []
        for leader in leaders[:6]:
            _cli_print(
                f"       {leader.get('group') or ''} {leader.get('code')} "
                f"{leader.get('name')} {leader.get('zdf') or '--'}%"
            )


def _print_key_points(pack: dict[str, Any], limit: int) -> None:
    items = pack.get("items") or []
    shown = items if limit <= 0 else items[:limit]
    _cli_print(
        f"{pack.get('code')} {pack.get('name') or ''} market={pack.get('market')} "
        f"points={len(items)} status={pack.get('status_code')}"
    )
    for i, row in enumerate(shown, 1):
        _cli_print(f"  [{i}] {row.get('title')}（{row.get('update_date')}）")
        _cli_print(f"       {row.get('content')}")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="同花顺 F10 概念题材：相关概念 / 题材要点")
    parser.add_argument("code", help="股票代码，如 603296")
    parser.add_argument("--no-percent", action="store_true", help="跳过板块涨幅/龙头行情")
    parser.add_argument("--points", action="store_true", help="同时带「题材要点」")
    parser.add_argument("--key-points", action="store_true", help="只查桌面 F10 题材要点")
    parser.add_argument("--limit", type=int, default=20, help="打印条数，0=全部")
    parser.add_argument("--json", action="store_true", help="JSON 输出")
    parser.add_argument("--refresh", action="store_true", help="跳过缓存")
    args = parser.parse_args(argv)

    if args.key_points:
        pack = get_key_points(args.code, force=args.refresh)
        if args.json:
            payload = dict(pack)
            if args.limit > 0:
                payload["items"] = (pack.get("items") or [])[: args.limit]
            _cli_print(json.dumps(payload, ensure_ascii=False, indent=2))
        else:
            _print_key_points(pack, args.limit)
        return 0 if pack.get("status_code") in (0, "0") else 1

    pack = get_theme(
        args.code,
        with_percent=not args.no_percent,
        with_points=args.points,
        force=args.refresh,
    )
    if args.json:
        payload = dict(pack)
        if args.limit > 0:
            payload["items"] = (pack.get("items") or [])[: args.limit]
        _cli_print(json.dumps(payload, ensure_ascii=False, indent=2))
    else:
        _print_theme(pack, args.limit)
        if args.points:
            _cli_print("")
            _print_key_points(
                {
                    "code": pack.get("code"),
                    "name": pack.get("name"),
                    "market": pack.get("market"),
                    "items": pack.get("key_points") or [],
                    "status_code": None,
                },
                args.limit,
            )
    return 0 if safe_str(pack.get("count")) != "0" else 1


if __name__ == "__main__":
    raise SystemExit(main())
