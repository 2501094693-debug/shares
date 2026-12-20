"""国家队监控：护盘信号评估。

所有信号都带 ``confidence``（0~1），因为"份额增量"无法 100% 归因国家队——普通
投资者也会申赎 ETF。用"宽基 + 大额 + 逆势"的组合可显著提高归因准确率，其中
"逆势护盘"（大盘下跌却净申购）是最强信号。
"""

from __future__ import annotations

from typing import Any

# 单只份额单日变动阈值（%）
SINGLE_PCT_THRESHOLD = 2.0
# 全宽基合计净申购"大额"阈值（元）
BIG_INFLOW = 50 * 1e8
# 核心通道合计净申购"大额"阈值（元）
CORE_BIG_INFLOW = 30 * 1e8
# 逆势护盘：指数跌幅（%）超过此值仍净申购
REVERSAL_INDEX_DROP = -1.0


def evaluate(items: list[dict[str, Any]], index_pct: float | None = None) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []

    total_inflow = sum((it.get("est_net_buy") or 0) for it in items if (it.get("est_net_buy") or 0) > 0)
    core_inflow = sum(
        (it.get("est_net_buy") or 0)
        for it in items
        if it.get("priority") == 0 and (it.get("est_net_buy") or 0) > 0
    )

    # 1) 单只 ETF 份额突变
    for it in items:
        pct = it.get("shares_pct_chg")
        if pct is not None and abs(pct) >= SINGLE_PCT_THRESHOLD:
            direction = "净申购" if pct > 0 else "净赎回"
            out.append(
                {
                    "type": "share_jump",
                    "level": "medium",
                    "code": it["code"],
                    "name": it.get("name", ""),
                    "confidence": 0.8,
                    "message": f"{it.get('sector','')}ETF({it['code']})份额单日{direction} {pct:+.2f}%",
                    "amount_yi": it.get("est_net_buy_yi"),
                }
            )

    # 2) 全宽基合计大额净申购
    if total_inflow >= BIG_INFLOW:
        out.append(
            {
                "type": "big_inflow",
                "level": "high",
                "confidence": 0.85,
                "message": f"头部宽基 ETF 合计净申购约 {total_inflow / 1e8:.1f} 亿元，疑似国家队入场",
                "amount_yi": round(total_inflow / 1e8, 2),
            }
        )

    # 3) 核心通道大额净申购
    if core_inflow >= CORE_BIG_INFLOW and total_inflow < BIG_INFLOW:
        out.append(
            {
                "type": "core_inflow",
                "level": "medium",
                "confidence": 0.8,
                "message": f"核心护盘通道（沪深300/上证50/中证500）净申购约 {core_inflow / 1e8:.1f} 亿元",
                "amount_yi": round(core_inflow / 1e8, 2),
            }
        )

    # 4) 逆势护盘（最强信号）：指数下跌仍净申购
    if (
        index_pct is not None
        and index_pct <= REVERSAL_INDEX_DROP
        and total_inflow > 0
    ):
        out.append(
            {
                "type": "reversal_defend",
                "level": "high",
                "confidence": 0.9,
                "message": (
                    f"沪深300 当日 {index_pct:+.2f}% 下跌，但宽基 ETF 仍净申购 "
                    f"{total_inflow / 1e8:.1f} 亿元，呈逆势护盘特征"
                ),
                "amount_yi": round(total_inflow / 1e8, 2),
            }
        )

    # 高优先级在前
    out.sort(key=lambda s: (s["level"] != "high", s["type"]))
    return out
