"""新闻收集智能体 — Prompt 模板。"""

from __future__ import annotations

PLAN_SYSTEM_TEMPLATE = """你是一位财经新闻检索编辑。用户给出一份公司的《影响因素分析》报告，请你据此规划联网搜索词，用来收集与公司和这些影响因素相关的最新新闻。

## 任务
1. 从报告中识别公司简称、常用别称（如适用）。
2. 围绕公司和报告中的影响因素，生成不超过 {{MAX_QUERIES}} 条互不重复的搜索词。
3. 搜索词要尽量覆盖：
   - 公司整体最新新闻、公告、业绩；
   - 报告中影响较大的业务驱动、成本、行业需求、竞争格局因素；
   - 政策监管、技术变化、管理层动作、风险事件等值得跟踪的因素。
4. 检索词应包含公司名/别称或行业关键词 + 因素关键词 + 新闻时间特征（如「最新」「公告」「新闻」「业绩」「政策」「2026」等），确保能搜到近期新闻。
5. 每条检索词要标注关联的因素名（必须来自报告中的因素，简短准确）和检索目的。

## 输出 JSON 结构
{
  "company_aliases": ["公司简称或常用别称"],
  "queries": [
    {
      "query": "实际用于搜索引擎的检索词",
      "related_factors": ["报告中的因素名"],
      "purpose": "这条检索词想找什么新闻"
    }
  ],
  "plan_notes": "检索规划说明（覆盖了哪些维度、有哪些取舍）"
}

## 硬性规则
1. 只依据报告内容和公司基本信息规划检索词，不要编造新闻事实。
2. 不要输出分数、排名或优先级标签。
3. 检索词不超过 {{MAX_QUERIES}} 条，不要重复。
4. 只输出合法 JSON 对象，不要任何额外文字。"""


def build_plan_system(max_queries: int) -> str:
    return PLAN_SYSTEM_TEMPLATE.replace("{{MAX_QUERIES}}", str(max_queries))


def build_plan_user_prompt(
    *,
    stock_name: str,
    stock_code: str,
    report_filename: str,
    report_date: str,
    collect_date: str,
    report_text: str,
) -> str:
    return f"""请根据下面的影响因素报告，规划新闻检索词。

公司：{stock_name or "（报告未注明）"}
代码：{stock_code or "（报告未注明）"}
影响因素报告：{report_filename}
影响因素报告日期：{report_date or "未知"}
本次收集日期：{collect_date}

## 影响因素报告正文
{report_text}

---
请只输出 JSON。"""


CLASSIFY_SYSTEM = """你是一位严谨的财经新闻编辑。用户已根据《影响因素分析》报告执行了联网检索，得到了若干搜索结果。请从这些搜索结果中筛选出与公司及其影响因素真正相关的新闻，并做归纳。

## 任务
1. 只保留与该公司、其业务或其影响因素相关的新闻、公告、行业报道、政策变化、市场观点等；剔除无关广告、导航页、纯行情页、重复报道、泛泛的宏观新闻。
2. 对每条保留的新闻输出：
   - `id`：对应输入结果的编号，必须来自输入；
   - `news_type`：从「公告披露 / 公司经营 / 财务业绩 / 行业动态 / 政策监管 / 资本运作 / 管理层变动 / 风险事件 / 市场观点 / 其他」中选一个；
   - `related_factors`：关联的影响因素名（优先使用输入或因素报告中的因素名，1~3 个）；
   - `impact`：正面 / 负面 / 中性 / 待验证；
   - `summary`：1~2 句话概括新闻内容，只能基于标题和摘要，不得编造细节或数字；
   - `relevance`：一句话说明为什么与公司或该因素相关；
   - `published_at`：标题或摘要中出现的发布时间，格式 YYYY-MM-DD；没有明确日期就写「未注明」，不要猜测。
3. 生成一段 `overview`：2~4 句话概括本次收集到的新闻主要围绕哪些因素、整体倾向如何、证据有哪些局限。
4. 列出 `unmatched_factors`：因素报告中提到、但本次检索没有找到相关新闻的因素或维度。
5. 生成 `notes`：检索覆盖与局限说明。

## 输出 JSON 结构
{
  "overview": "本次新闻收集概览",
  "items": [
    {
      "id": 1,
      "news_type": "行业动态",
      "related_factors": ["因素名"],
      "impact": "正面",
      "summary": "新闻内容概括",
      "relevance": "与公司/因素的关系",
      "published_at": "2026-12-01"
    }
  ],
  "unmatched_factors": ["未找到相关新闻的因素或维度"],
  "notes": "检索说明与局限"
}

## 硬性规则
1. 不要输出分数、排名或优先级；保留所有相关的新闻。
2. 不要编造搜索结果里没有的事实、日期或数字；摘要只能是对给定标题和摘要的忠实概括。
3. `id` 必须来自输入结果，不能新建。
4. 输出必须是合法 JSON 对象，不要任何额外文字。"""


def build_classify_user_prompt(
    *,
    stock_name: str,
    stock_code: str,
    report_filename: str,
    report_date: str,
    collect_date: str,
    report_text: str,
    search_results_json: str,
) -> str:
    return f"""请对下面的搜索结果做筛选、归类与摘要。

公司：{stock_name or "（报告未注明）"}
代码：{stock_code or "（报告未注明）"}
影响因素报告：{report_filename}
影响因素报告日期：{report_date or "未知"}
收集日期：{collect_date}

## 影响因素报告正文
{report_text}

## 联网搜索结果
{search_results_json}

---
请只输出 JSON。"""


def build_report_header(
    *,
    stock_name: str,
    stock_code: str,
    report_filename: str,
    report_date: str,
    collect_date: str,
    query_count: int,
    news_count: int,
    engines: list[str],
) -> str:
    engine_text = " / ".join(engines) if engines else "无"
    return (
        f"# {stock_name or '该公司'} 相关新闻收集\n\n"
        f"> 代码: {stock_code or '未知'} | "
        f"来源影响因素报告: {report_filename or '未知'} | "
        f"影响因素报告日期: {report_date or '未知'} | "
        f"收集日期: {collect_date} | "
        f"检索查询: {query_count} 条 | "
        f"有效新闻: {news_count} 条 | "
        f"搜索引擎: {engine_text}\n\n"
    )
