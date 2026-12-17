#!/usr/bin/env python3
"""影响因素分析 CLI。

用法:
    python -m agent.core_factors 贵州茅台
    python -m agent.core_factors --report 贵州茅台业务简述_20261217.md
    python -m agent.core_factors agent/reports/贵州茅台业务简述_20261217.md --stream
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

_REPO_ROOT = Path(__file__).resolve().parents[2]
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

from agent.config import OPENAI_API_KEY, REPORTS_DIR
from agent.core_factors.graph import compile_app
from agent.core_factors.report_source import resolve_report


def _resolve_input(args: argparse.Namespace) -> dict[str, str]:
    if args.report:
        path = Path(args.report)
        if path.exists() and path.is_file():
            return resolve_report(report_path=str(path))
        return resolve_report(filename=args.report)
    if args.company:
        return resolve_report(company=args.company)
    target = (args.target or "").strip()
    if not target:
        raise ValueError("请提供公司名称/代码，或业务简述报告路径（--report）")
    path = Path(target)
    if path.exists() and path.is_file():
        return resolve_report(report_path=str(path))
    if target.lower().endswith(".md"):
        return resolve_report(filename=target)
    return resolve_report(company=target)


def main() -> int:
    parser = argparse.ArgumentParser(description="影响因素分析智能体（读取业务简述报告，全面不打分）")
    parser.add_argument("target", nargs="?", default="", help="公司名称/代码，或业务简述报告文件路径")
    parser.add_argument("--report", default="", help="业务简述报告文件名或路径")
    parser.add_argument("--company", default="", help="公司名称或代码（自动选取最新业务简述报告）")
    parser.add_argument("--stream", action="store_true", help="流式输出进度")
    args = parser.parse_args()

    if not OPENAI_API_KEY:
        print("错误: 请设置环境变量 OPENAI_API_KEY", file=sys.stderr)
        return 1

    try:
        info = _resolve_input(args)
    except (FileNotFoundError, ValueError) as exc:
        print(f"错误: {exc}", file=sys.stderr)
        return 1

    print(
        f"  业务简述: {info['filename']} | "
        f"公司: {info.get('stock_name') or '未知'} ({info.get('stock_code') or '未知'}) | "
        f"数据截止: {info.get('data_cutoff_date') or '未知'}\n"
    )

    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    app = compile_app()
    initial_state = {
        "company": args.company or args.target or info.get("stock_name", ""),
        "report_filename": info["filename"],
        "report_path": info.get("path", ""),
        "report_text": info["text"],
        "stock_code": info.get("stock_code", ""),
        "stock_name": info.get("stock_name", ""),
        "data_cutoff_date": info.get("data_cutoff_date", ""),
    }

    print("启动影响因素分析...\n")
    result: dict = {}
    if args.stream:
        labels = {
            "load": "读取业务简述",
            "extract": "全维度提炼因素",
            "audit": "覆盖度复查与补充",
            "write": "撰写分析",
            "save": "保存报告",
        }
        for event in app.stream(initial_state, stream_mode="updates"):
            for node, update in event.items():
                result.update(update)
                print(f"  ✓ {labels.get(node, node)} 完成")
    else:
        result = app.invoke(initial_state)

    print("\n" + "=" * 60)
    print("影响因素分析完成")
    print(f"报告路径: {result.get('output_path', 'N/A')}")
    print("=" * 60)

    factors = result.get("factors") or []
    if factors:
        print(f"\n【影响因素清单】共 {len(factors)} 个")
        current_dim = ""
        for factor in factors:
            dim = factor.get("dimension", "")
            if dim != current_dim:
                current_dim = dim
                print(f"\n  [{dim}]")
            print(
                f"    - {factor.get('name', '')} "
                f"（{factor.get('direction', '')} · {factor.get('time_scale', '')}）"
            )

    analysis = result.get("analysis", "")
    if analysis:
        print("\n【分析摘要（前 800 字）】")
        print(analysis[:800])
        if len(analysis) > 800:
            print("\n…（完整内容见报告文件）")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
