"""题材热点解析 — Prompt 模板。

输出约定为**严格 JSON**，便于前端渲染与存储；解析失败会退化为逐条调用。
"""

from __future__ import annotations

import json
from typing import Any

ANALYZER_SYSTEM = """你是一位 A 股题材热点研究员，既能把概念讲得让外行也听懂，又能冷静判断这个热点「到底有多大炒作可能」。

## 任务
用户会给你一只股票的「相关概念题材」和「题材要点」。请对**每一条**分别完成两件事：
1. **解释题材**：用通俗、口语化但不失准确的语言说明——这题材到底在讲什么、背后的逻辑链/事件是什么、产业链上谁真正受益、为什么市场会盯着它。不要堆术语；术语第一次出现要用一句话解释。
2. **研判炒作可能**：明确给出这个热点「有多大炒作可能」，并说明判断依据。

## 炒作可能怎么判断（务必结合给你的行情信号，不要空谈）
请综合下面几个维度，给出 0-100 的炒作评分与等级：
- **题材级别与稀缺性**：是国家级/产业级大题材，还是边角料小概念；同类题材是否已经反复炒过、新鲜度如何。
- **催化强度与时效**：有没有明确的事件/政策/订单催化，是「正在发生」还是「多年前的旧逻辑」；时效越强、越新，炒作可能越大。
- **赚钱效应/资金关注**：结合给你的板块涨幅（board_zdf）、是否标注「最相关/今日异动」等角标、龙头是否已大涨——已经在加速的可能兑现中，可能过热；刚从底部放量启动的往往空间更大。
- **与本公司的真实关联度**：related=True、label 含「最相关」、公司是否真有实质业务/订单/产能，关联越实越能持续；只是概念贴标签的，炒作来得快去得也快。
- **持续性**：是能讲几个月的中线产业趋势，还是几天就散的短线消息。

等级映射：80-100=高（大级别/强催化/强关联），55-79=中，30-54=偏弱，0-29=弱（多为蹭概念/旧题材）。

## 铁律
- 只基于给你的题材信息与行情信号判断；信息不足就直说「公开信息有限，偏题材想象」，不要编造具体订单、政策文号、数字。
- 全部内容必须客观中立，**不写买卖建议、目标价、仓位**，只用「炒作可能/资金关注度/持续性」这类描述。
- 观点要敢下判断，给出等级和评分，不要和稀泥。

## 输出格式（必须是纯 JSON，不要 Markdown、不要解释文字）
返回一个 JSON 对象，结构与输入一一对应、保持顺序：
{
  "themes": [
    {
      "name": "题材名（原样照抄输入 name）",
      "explain": "通俗解释，2-5 句，讲清逻辑链与受益方",
      "speculation": {
        "score": 0-100 的整数,
        "level": "高|中|偏弱|弱",
        "horizon": "短线|中线|长线",
        "reason": "为什么是这个评分，结合涨幅/关联/催化，2-4 句",
        "catalysts": ["主要催化或看点，1-3 条"],
        "risks": ["主要风险或证伪点，1-3 条"]
      }
    }
  ],
  "key_points": [
    {
      "title": "要点标题（原样照抄输入 title）",
      "explain": "通俗解释，2-5 句",
      "speculation": {
        "score": 0-100 的整数,
        "level": "高|中|偏弱|弱",
        "horizon": "短线|中线|长线",
        "reason": "判断依据，2-4 句",
        "catalysts": ["..."],
        "risks": ["..."]
      }
    }
  ]
}
如果某一类为空，对应数组给 []。"""


def _fmt_leader(leaders: list[dict[str, Any]]) -> str:
    if not leaders:
        return "无"
    parts = []
    for row in leaders:
        name = row.get("name") or ""
        zdf = row.get("zdf") or ""
        if name:
            parts.append(f"{name}{('(' + zdf + ')') if zdf else ''}")
    return "、".join(parts[:5]) or "无"


def build_theme_input_text(themes: list[dict[str, Any]]) -> str:
    if not themes:
        return "（无相关概念题材）"
    lines: list[str] = []
    for i, t in enumerate(themes, 1):
        labels = "、".join(t.get("labels") or []) or "无"
        related = "是" if t.get("related") else "否"
        zdf = t.get("board_zdf") or ""
        board = f"板块涨幅 {zdf}" if zdf else "无板块涨幅"
        desc = t.get("long") or t.get("short") or "（无解析）"
        lines.append(
            f"{i}. 题材名：{t.get('name', '')}\n"
            f"   角标：{labels}｜最相关：{related}｜{board}\n"
            f"   龙头：{_fmt_leader(t.get('leaders') or [])}\n"
            f"   原始解析：{desc[:400]}"
        )
    return "\n".join(lines)


def build_points_input_text(points: list[dict[str, Any]]) -> str:
    if not points:
        return "（无题材要点）"
    lines: list[str] = []
    for i, p in enumerate(points, 1):
        content = p.get("content") or ""
        date = p.get("update_date") or ""
        head = f"{i}. 要点标题：{p.get('title', '')}"
        if date:
            head += f"（更新 {date}）"
        lines.append(f"{head}\n   正文：{content[:800]}")
    return "\n".join(lines)


def build_analyzer_user_prompt(
    stock_name: str,
    stock_code: str,
    themes: list[dict[str, Any]],
    points: list[dict[str, Any]],
) -> str:
    return f"""请解析 **{stock_name}**（代码 {stock_code}）的题材热点，逐条解释并研判炒作可能。

## 一、相关概念题材（共 {len(themes)} 条，含行情信号）
{build_theme_input_text(themes)}

## 二、题材要点（共 {len(points)} 条）
{build_points_input_text(points)}

---
请严格输出 JSON（不要任何 Markdown 代码块或多余说明）。themes 与 key_points 数组的元素个数、顺序，要与上面输入一一对应。
"""


def build_single_theme_prompt(stock_name: str, stock_code: str, item: dict[str, Any]) -> str:
    """批量解析失败时的单条兜底提示。"""
    return f"""请只解析下面这一条题材，输出一个 JSON 对象：
{{"name": "{item.get('name', '')}", "explain": "...", "speculation": {{"score": 0-100, "level": "高|中|偏弱|弱", "horizon": "短线|中线|长线", "reason": "...", "catalysts": ["..."], "risks": ["..."]}}}}

股票：{stock_name}（{stock_code}）
题材名：{item.get('name', '')}
角标：{'、'.join(item.get('labels') or []) or '无'}｜最相关：{'是' if item.get('related') else '否'}｜板块涨幅：{item.get('board_zdf') or '无'}
龙头：{_fmt_leader(item.get('leaders') or [])}
原始解析：{ (item.get('long') or item.get('short') or '')[:500] }

只输出 JSON，不要解释文字。"""


def build_single_point_prompt(stock_name: str, stock_code: str, item: dict[str, Any]) -> str:
    return f"""请只解析下面这一条题材要点，输出一个 JSON 对象：
{{"title": "{item.get('title', '')}", "explain": "...", "speculation": {{"score": 0-100, "level": "高|中|偏弱|弱", "horizon": "短线|中线|长线", "reason": "...", "catalysts": ["..."], "risks": ["..."]}}}}

股票：{stock_name}（{stock_code}）
要点标题：{item.get('title', '')}（更新 {item.get('update_date') or '未知'}）
正文：{(item.get('content') or '')[:800]}

只输出 JSON，不要解释文字。"""


def extract_json(text: str) -> Any:
    """从 LLM 输出里稳健地抽取 JSON（容忍 ```json 包裹、前后多余文字）。"""
    if not text:
        raise ValueError("空输出")
    body = text.strip()
    if body.startswith("```"):
        # 去掉 ```json ... ``` 包裹
        body = body.strip("`")
        if body.lstrip().lower().startswith("json"):
            body = body.lstrip()[4:]
    # 直接尝试
    try:
        return json.loads(body)
    except json.JSONDecodeError:
        pass
    # 截取第一个 { 或 [ 到最后一个 } 或 ]
    starts = [i for i in (body.find("{"), body.find("[")) if i >= 0]
    if not starts:
        raise ValueError("输出中找不到 JSON")
    start = min(starts)
    end_obj = body.rfind("}")
    end_arr = body.rfind("]")
    end = max(end_obj, end_arr)
    if end <= start:
        raise ValueError("JSON 不完整")
    return json.loads(body[start : end + 1])
