#!/usr/bin/env python3
"""新闻收集 CLI。

用法:
    python -m agent.news_collector 贵州茅台
    python -m agent.news_collector --report 贵州茅台影响因素_20261217.md
    python -m agent.news_collector agent/reports/贵州茅台影响因素_20261217.md --stream
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

_REPO_ROOT = Path(__file__).resolve().parents[2]
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

from agent.config import OPENAI_API_KEY, REPORTS_DIR
from agent.news_collector.graph import compile_app
from agent.news_collector.report_source import resolve_factor_report


def _resolve_input(args: argparse.Namespace) -> dict[str, object]:
    if args.report:
        path = Path(args.report)
        if path.exists() and path.is_file():
            return resolve_factor_report(report_path=str(path))
        return resolve_factor_report(filename=args.report)
    if args.company:
        return resolve_factor_report(company=args.company)
    target = (args.target or "").strip()
    if not target:
        raise ValueError("请提供公司名称/代码，或影响因素报告路径（--report）")
    path = Path(target)
    if path.exists() and path.is_file():
        return resolve_factor_report(report_path=str(path))
    if target.lower().endswith(".md"):
        return resolve_factor_report(filename=target)
    return resolve_factor_report(company=target)


def main() -> int:
    parser = argparse.ArgumentParser(description="新闻收集智能体（读取影响因素报告，检索相关新闻）")
    parser.add_argument("target", nargs="?", default="", help="公司名称/代码，或影响因素报告文件路径")
    parser.add_argument("--report", default="", help="影响因素报告文件名或路径")
    parser.add_argument("--company", default="", help="公司名称或代码（自动选取最新影响因素报告）")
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
        f"  影响因素报告: {info['filename']} | "
        f"公司: {info.get('stock_name') or '未知'} ({info.get('stock_code') or '未知'}) | "
        f"报告日期: {info.get('report_date') or '未知'}\n"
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
        "report_date": info.get("report_date", ""),
        "source_brief": info.get("source_brief", ""),
    }

    print("启动新闻收集...\n")
    result: dict = {}
    if args.stream:
        labels = {
            "load": "读取影响因素报告",
            "plan": "规划检索词",
            "collect": "收集新闻",
            "classify": "筛选归类",
            "save": "生成报告",
        }
        for event in app.stream(initial_state, stream_mode="updates"):
            for node, update in event.items():
                result.update(update)
                print(f"  ✓ {labels.get(node, node)} 完成")
    else:
        result = app.invoke(initial_state)

    print("\n" + "=" * 60)
    print("新闻收集完成")
    print(f"报告路径: {result.get('output_path', 'N/A')}")
    print("=" * 60)

    queries = result.get("queries") or []
    news_items = result.get("news_items") or []
    print(f"\n检索查询 {len(queries)} 条，有效新闻 {len(news_items)} 条")
    if news_items:
        print("\n【新闻列表】")
        for idx, item in enumerate(news_items, 1):
            factors = "、".join(item.get("related_factors") or []) or "未明确"
            print(f"  {idx}. {item.get('title', '')}（{item.get('impact', '')}｜{factors}）")
            print(f"     {item.get('url', '')}")

    analysis = result.get("analysis", "")
    if analysis:
        print("\n【报告摘要（前 600 字）】")
        print(analysis[:600])
        if len(analysis) > 600:
            print("\n…（完整内容见报告文件）")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
