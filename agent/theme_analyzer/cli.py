#!/usr/bin/env python3
"""题材热点解析 CLI。

用法:
    python -m agent.theme_analyzer 600519
    python -m agent.theme_analyzer.cli 贵州茅台 --stream
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

_REPO_ROOT = Path(__file__).resolve().parents[2]
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

from agent.config import OPENAI_API_KEY, REPORTS_DIR
from agent.theme_analyzer.graph import compile_app


def main() -> int:
    parser = argparse.ArgumentParser(description="题材热点解析智能体")
    parser.add_argument("code", help="目标股票代码，如 600519")
    parser.add_argument("--stream", action="store_true", help="流式输出进度")
    args = parser.parse_args()

    if not OPENAI_API_KEY:
        print("错误: 请设置环境变量 OPENAI_API_KEY", file=sys.stderr)
        return 1

    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    app = compile_app()
    initial_state = {"code": args.code, "stock_code": args.code}

    print(f"启动 {args.code} 题材热点解析...\n")

    result: dict = {}
    labels = {"init": "初始化", "fetch": "采集题材", "analyze": "研判热点", "save": "保存报告"}
    if args.stream:
        for event in app.stream(initial_state, stream_mode="updates"):
            for node, update in event.items():
                if isinstance(update, dict):
                    result.update(update)
                print(f"  ✓ {labels.get(node, node)} 完成")
    else:
        result = app.invoke(initial_state)

    print("\n" + "=" * 60)
    print("题材热点解析完成")
    print(f"报告路径: {result.get('report_path', 'N/A')}")
    print("=" * 60)

    report = result.get("report_markdown") or ""
    if report:
        print("\n【解析摘要（前 800 字）】")
        print(report[:800])
        if len(report) > 800:
            print("\n…（完整内容见报告文件）")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
