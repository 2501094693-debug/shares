"""python -m company.statistics.financing 600519"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

_BACKEND = Path(__file__).resolve().parents[3]
if str(_BACKEND) not in sys.path:
    sys.path.insert(0, str(_BACKEND))

from company.statistics.financing.fetcher import get_financing


def main() -> None:
    parser = argparse.ArgumentParser(description="个股股市融资（增发/配股 + 现金流 + 分红）")
    parser.add_argument("code", help="股票代码，如 600519")
    parser.add_argument("--limit", type=int, default=60, help="现金流量表报告期上限")
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args()

    data = get_financing(args.code, limit=args.limit, force=args.refresh)
    print(json.dumps(data, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
