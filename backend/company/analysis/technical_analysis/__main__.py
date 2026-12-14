"""CLI：单股技术面总览（日线数据 → 五类指标计算结果 → 简要评估）。

示例::

    python -m company.analysis.technical_analysis 600519
    python -m company.analysis.technical_analysis 600519 --beg 2024-01-02 --end 2024-06-28
    python -m company.analysis.technical_analysis 600519 --beg 20240102 --json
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

from company.analysis.technical_analysis.service import build_technical_analysis


def _compact(name: str, wrapped: dict[str, Any]) -> dict[str, Any]:
    """把某指标的计算结果压成便于展示的小块。"""
    if not wrapped.get("ok"):
        return {"ok": False, "error": wrapped.get("error")}
    result = wrapped.get("result") or {}
    if name == "局部极值":
        extrema = result.get("extrema") or []
        return {
            "ok": True,
            "extrema_count": result.get("extrema_count"),
            "peak_count": result.get("peak_count"),
            "trough_count": result.get("trough_count"),
            "last": extrema[-1] if extrema else None,
        }
    return {"ok": True, **({"latest": result.get("latest")} if result.get("latest") else {})}


def _print_text(report: dict[str, Any]) -> None:
    meta = report.get("meta") or {}
    print(
        f"{meta.get('code')} {meta.get('name') or ''}  "
        f"[{meta.get('beg')} → {meta.get('end')}]  "
        f"共 {meta.get('trading_days')} 个交易日  "
        f"收盘={meta.get('close')}  "
        f"（{'前复权' if meta.get('adjust') == 'qfq' else meta.get('adjust')}）"
    )

    # ① 日线数据
    print("\n① 日线数据")
    print("  date        open     high     low      close    volume")
    for row in report.get("daily") or []:
        print(
            f"  {row.get('date')}  "
            f"{row.get('open')!s:>8} {row.get('high')!s:>8} "
            f"{row.get('low')!s:>8} {row.get('close')!s:>8} "
            f"{row.get('volume')!s:>12}"
        )

    # ② 五类指标计算结果
    print("\n② 五类指标计算结果")
    for category, indicators in (report.get("categories") or {}).items():
        print(f"  [{category}]")
        for name, wrapped in indicators.items():
            print(f"    {name}: {json.dumps(_compact(name, wrapped), ensure_ascii=False)}")

    # ③ 简要评估
    print("\n③ 简要评估")
    for name, comment in (report.get("evaluation") or {}).items():
        print(f"  · {name}: {comment}")


def main(argv: list[str] | None = None) -> int:
    # Windows 控制台默认非 UTF-8，显式切到 UTF-8 避免中文乱码。
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8")  # type: ignore[union-attr]
        except Exception:  # noqa: BLE001
            pass

    p = argparse.ArgumentParser(description="单股技术面总览：日线数据 → 五类指标 → 简要评估")
    p.add_argument("code", nargs="?", help="股票代码，如 600519")
    p.add_argument("--beg", default="", help="起始日 YYYY-MM-DD 或 YYYYMMDD；空=近约120交易日")
    p.add_argument("--end", default="", help="结束日，默认最新交易日")
    p.add_argument("--adjust", default="qfq", help="qfq/hfq/none，默认前复权")
    p.add_argument("--daily-limit", type=int, default=60, help="日线展示根数，0=全量")
    p.add_argument("--extrema-layers", type=int, default=3, help="局部极值分层，默认 3")
    p.add_argument("--json", action="store_true", help="输出完整 JSON")
    args = p.parse_args(argv)

    if not args.code:
        p.error("须提供 code")

    try:
        report = build_technical_analysis(
            args.code,
            args.beg,
            args.end,
            adjust=args.adjust,
            daily_limit=args.daily_limit,
            extrema_layers=args.extrema_layers,
        )
    except Exception as exc:  # noqa: BLE001
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2, default=str))
    else:
        _print_text(report)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
