/** 智能分析模块配置 */
window.AI_MODES = {
  business: {
    id: "business",
    label: "业务简述",
    pageTitle: "ORBIT · 智能分析",
    heading: "业务简述",
    subtitle: "主线：交易所 / 巨潮 / 七网 / 公告 PDF 正文 · 段永平视角",
    startBtn: "生成简述",
    historyHead: "历史报告",
    reportTitle: "业务简述",
    reportMetaDefault: "选择历史报告或生成新的",
    historyMeta: "历史报告",
    emptyReports: "暂无历史报告",
    resumeFail: "恢复业务简述任务失败",
    apiRoot: "/api/ai/business-brief",
    reportsApi: "/api/ai/reports",
    jobStoreKey: "orbit.brief.activeJob",
    reportNameRe: /业务简述|近一年业务|业务解读/,
    agentDefs: [
      { id: "be_init", name: "解析公司", subtitle: "识别代码与名称" },
      { id: "be_fetch", name: "采集资料", subtitle: "交易所 / 巨潮 / 七网 / PDF正文" },
      { id: "be_explain", name: "生成简述", subtitle: "商业模式 · 护城河 · 段永平视角" },
      { id: "be_save", name: "保存报告", subtitle: "写入 Markdown" },
    ],
    emptyStateHtml: `
      <div class="ai-empty-state">
        <div class="ai-empty-icon" aria-hidden="true">◉</div>
        <h3>先看生意，再听段永平</h3>
        <p>以交易所、巨潮、七网披露为主线，下载年报等公告 PDF 抽取经营正文，逐段标注来源，最后用段永平的标准评价这是不是一门好生意。</p>
        <ul class="ai-empty-tips">
          <li>商业模式、收入结构、飞轮</li>
          <li>护城河五项逐一验证</li>
          <li>用户价值与业务协同</li>
          <li>每一段注明来源 · 段永平收尾</li>
        </ul>
      </div>`,
    resultTitle(result) {
      return `${result.stock_name || ""} 业务简述`.trim();
    },
    resultMeta(result) {
      return [
        result.stock_code ? `代码 ${result.stock_code}` : "",
        result.report_path ? "已保存" : "",
      ].filter(Boolean).join(" · ");
    },
    runningTitle(company) {
      return `${company} · 业务简述`;
    },
  },

  "core-factors": {
    id: "core-factors",
    label: "影响因素",
    pageTitle: "ORBIT · 智能分析",
    heading: "影响因素 · 全面分析",
    subtitle: "读取业务简述报告 · 全维度提炼因素 → 覆盖度复查补充遗漏 → 完整结构化分析（不打分、不排序）",
    startBtn: "全面分析因素",
    historyHead: "历史影响因素报告",
    reportTitle: "影响因素分析",
    reportMetaDefault: "选择历史影响因素报告或基于最新业务简述生成",
    historyMeta: "历史报告",
    emptyReports: "暂无历史影响因素报告",
    resumeFail: "恢复影响因素分析任务失败",
    apiRoot: "/api/ai/core-factors",
    reportsApi: "/api/ai/reports",
    jobStoreKey: "orbit.coreFactors.activeJob",
    reportNameRe: /影响因素|影响公司|核心因素|核心驱动/,
    agentDefs: [
      { id: "cf_load", name: "读取报告", subtitle: "定位并解析业务简述" },
      { id: "cf_extract", name: "提炼因素", subtitle: "逐维度全面提炼影响因素" },
      { id: "cf_audit", name: "覆盖度复查", subtitle: "复查遗漏并按维度补充" },
      { id: "cf_write", name: "撰写分析", subtitle: "机制 · 证据 · 相互影响 · 情景" },
      { id: "cf_save", name: "保存报告", subtitle: "写入 Markdown" },
    ],
    emptyStateHtml: `
      <div class="ai-empty-state">
        <div class="ai-empty-icon" aria-hidden="true">◎</div>
        <h3>先读懂生意，再找影响因素</h3>
        <p>读取最新一份业务简述报告，逐维度提炼所有能在报告中找到依据的影响因素，再通过覆盖度复查补充遗漏，完整输出总览、机制、证据、相互作用、情景与跟踪清单。</p>
        <ul class="ai-empty-tips">
          <li>输入：业务简述智能体的报告</li>
          <li>覆盖需求、商业模式、护城河、增长、成本、政策、技术、治理、财务、风险十个维度</li>
          <li>本轮不打分、不排序、不筛除，任何有依据的因素都会保留</li>
          <li>先有业务简述报告，再点击生成</li>
        </ul>
      </div>`,
    resultTitle(result) {
      return `${result.stock_name || ""} 影响因素分析`.trim();
    },
    resultMeta(result) {
      return [
        result.stock_code ? `代码 ${result.stock_code}` : "",
        result.source_report ? `基于 ${result.source_report}` : "",
        result.report_path ? "已保存" : "",
      ].filter(Boolean).join(" · ");
    },
    runningTitle(company) {
      return `${company} · 影响因素分析`;
    },
  },

  "news-collector": {
    id: "news-collector",
    label: "相关新闻",
    pageTitle: "ORBIT · 智能分析",
    heading: "相关新闻 · 基于影响因素",
    subtitle: "读取影响因素报告 · 规划检索词 → 多引擎收集新闻 → 筛选归类 → 生成新闻收集报告",
    startBtn: "收集相关新闻",
    historyHead: "历史新闻收集报告",
    reportTitle: "相关新闻收集",
    reportMetaDefault: "选择历史新闻收集报告或基于最新影响因素报告生成",
    historyMeta: "历史报告",
    emptyReports: "暂无历史新闻收集报告",
    resumeFail: "恢复新闻收集任务失败",
    apiRoot: "/api/ai/news-collector",
    reportsApi: "/api/ai/reports",
    jobStoreKey: "orbit.newsCollector.activeJob",
    reportNameRe: /相关新闻|新闻收集/,
    agentDefs: [
      { id: "nc_load", name: "读取因素报告", subtitle: "定位并解析影响因素报告" },
      { id: "nc_plan", name: "规划检索词", subtitle: "围绕公司和影响因素生成检索词" },
      { id: "nc_collect", name: "收集新闻", subtitle: "多引擎检索并跨查询去重" },
      { id: "nc_classify", name: "筛选归类", subtitle: "剔除无关内容并关联因素" },
      { id: "nc_save", name: "生成报告", subtitle: "整理并保存新闻收集报告" },
    ],
    emptyStateHtml: `
      <div class="ai-empty-state">
        <div class="ai-empty-icon" aria-hidden="true">◈</div>
        <h3>围绕影响因素，收集最新相关新闻</h3>
        <p>读取最新一份影响因素报告，依据报告中的公司和影响因素规划检索词，调用全部可用搜索引擎收集新闻，筛选出真正相关的内容并关联回影响因素。</p>
        <ul class="ai-empty-tips">
          <li>输入：影响因素分析报告</li>
          <li>检索：Tavily / 必应国内版 / DuckDuckGo 全部尝试并聚合去重</li>
          <li>输出：新闻总览、按因素分组、影响方向、原文链接与检索记录</li>
          <li>先有影响因素报告，再点击生成</li>
        </ul>
      </div>`,
    resultTitle(result) {
      return `${result.stock_name || ""} 相关新闻收集`.trim();
    },
    resultMeta(result) {
      return [
        result.stock_code ? `代码 ${result.stock_code}` : "",
        result.source_report ? `基于 ${result.source_report}` : "",
        result.news_count ? `新闻 ${result.news_count} 条` : "",
        result.report_path ? "已保存" : "",
      ].filter(Boolean).join(" · ");
    },
    runningTitle(company) {
      return `${company} · 相关新闻收集`;
    },
  },

  bizprofile: {
    id: "bizprofile",
    kind: "engine",
    label: "业务概述",
    pageTitle: "ORBIT · 智能分析",
    heading: "业务概述",
    subtitle: "主营构成三维度（按产品/按行业/按地区）+ 收入结构变化 + 盈利结构 · 确定性规则，不经过大模型",
    startBtn: "重新计算",
    historyHead: "业务概述结果",
    reportTitle: "业务概述",
    reportMetaDefault: "同花顺 F10 经营分析：主营构成、收入结构迁移与盈利结构",
    historyMeta: "规则结果",
    emptyReports: "暂无结果",
    resumeFail: "业务概述计算失败",
    apiRoot: "/api/stocks/biz-profile",
    jobStoreKey: "orbit.bizprofile.pack",
    reportNameRe: /$^/,
    agentDefs: [],
    emptyStateHtml: `
      <div class="ai-empty-state">
        <div class="ai-empty-icon" aria-hidden="true">◫</div>
        <h3>这家公司的生意由哪几块构成</h3>
        <p>取同花顺 F10「经营分析」的主营构成，按产品 / 按行业 / 按地区三个维度分别列示，并给出收入结构迁移与盈利结构。</p>
        <ul class="ai-empty-tips">
          <li>三个维度一次请求取全，不重复抓取</li>
          <li>整体毛利率由分部毛利 ÷ 分部收入派生，不直接采信源字段</li>
          <li>维度期数与最新期不同，横向比较前请留意各维度的报告期</li>
        </ul>
      </div>`,
    resultTitle(result) {
      const name = result.name || result.code || "";
      return `${name} 业务概述`.trim();
    },
    resultMeta(result) {
      const dims = result.dim_latest || {};
      const latest = dims[result.primary] || "";
      return [
        "业务概述",
        result.source_label || "",
        latest ? `报告期 ${latest}` : "",
      ].filter(Boolean).join(" · ");
    },
    runningTitle(company) {
      return `${company} · 业务概述`;
    },
  },

  peers: {
    id: "peers",
    kind: "engine",
    label: "竞争分析",
    pageTitle: "ORBIT · 智能分析",
    heading: "竞争分析",
    subtitle: "同申万三级行业横截面对比：八看逐项算分、行业名次与中位数基准 · 不经过大模型",
    startBtn: "重新计算",
    historyHead: "规则结果",
    reportTitle: "竞争分析",
    reportMetaDefault: "选取目标公司所在申万三级行业，与同行按同一报告口径横截面对比八看指标",
    historyMeta: "规则结果",
    emptyReports: "暂无结果",
    resumeFail: "竞争分析计算失败",
    apiRoot: "/api/stocks/industry-compare",
    jobStoreKey: "orbit.peers.pack",
    reportNameRe: /$^/,
    agentDefs: [],
    emptyStateHtml: `
      <div class="ai-empty-state">
        <div class="ai-empty-icon" aria-hidden="true">⊞</div>
        <h3>先圈行业，再排座次</h3>
        <p>把目标公司放进它所属的申万三级行业，与全部（或市值靠前的）可比公司按同一报告期口径，逐项计算张新民「八看」指标，给出行业内名次与中位数基准。</p>
        <ul class="ai-empty-tips">
          <li>报告口径：年报 / 半年报 / 一季报 / 三季报（同口径对齐）</li>
          <li>八看指标：战略 · 竞争力 · 效益 · 价值 · 成本 · 质量 · 风险 · 前景</li>
          <li>方向性指标排名，中性指标只展示偏离</li>
          <li>自动剔除 ST / 退市 / 无同期数据样本</li>
        </ul>
      </div>`,
    resultTitle(result) {
      const name = result.target?.name || result.target?.code || "";
      return `${name} 竞争分析`.trim();
    },
    resultMeta(result) {
      const used = result.universe?.used;
      return [
        result.industry?.l3_name || result.industry?.l3_code || "",
        result.latest_period || result.report_type_label || "",
        Number.isFinite(Number(used)) ? `可比 ${used} 家` : "",
      ].filter(Boolean).join(" · ");
    },
    runningTitle(company) {
      return `${company} · 竞争分析`;
    },
  },

  risk: {
    id: "risk",
    kind: "engine",
    label: "风险评估",
    pageTitle: "ORBIT · 智能分析",
    heading: "风险评估",
    subtitle: "巨潮非定期公告七维排查：检索方式表 + 按子查询分组的检索结果 · 不经过大模型",
    startBtn: "重新扫描",
    historyHead: "规则结果",
    reportTitle: "风险评估",
    reportMetaDefault: "按七维从巨潮检索；结果按 Q1/Q2/… 分组展示",
    historyMeta: "规则结果",
    emptyReports: "暂无结果",
    resumeFail: "风险评估扫描失败",
    apiRoot: "/api/stocks/risk-assessment",
    jobStoreKey: "orbit.risk.pack",
    reportNameRe: /$^/,
    agentDefs: [],
    emptyStateHtml: `
      <div class="ai-empty-state">
        <div class="ai-empty-icon" aria-hidden="true">⚠</div>
        <h3>按七维扫巨潮公告</h3>
        <p>每个维度用统一公式描述检索：Qi := 源 ∧ 语料 ∧ 通道 ∧ 分类 ∧ 标题关键词 ∧ 窗口。前端按维阅读：检索方式 → 按子查询分组的检索结果。</p>
        <ul class="ai-empty-tips">
          <li>监管与合规 · 治理与内控 · 股本与控制权</li>
          <li>资本运作与债务 · 披露质量 · 存续性 · 经营与沟通</li>
          <li>同一维度内按 Q1 / Q2 / … 分组列出命中公告</li>
          <li>数据源：巨潮资讯（非定期公告）</li>
        </ul>
      </div>`,
    resultTitle(result) {
      const name = result.name || result.code || "";
      return `${name} 风险评估`.trim();
    },
    resultMeta(result) {
      const s = result.summary || {};
      const source = String(result.source_label || result.source || "")
        .replace(/\s*·\s*仅用\s*fetch_announcements/gi, "")
        .trim();
      return [
        source,
        Number.isFinite(Number(s.hit_dimensions))
          ? `命中维 ${s.hit_dimensions}/${s.dimension_count || 7}`
          : "",
        Number.isFinite(Number(s.total_items)) ? `去重 ${s.total_items}` : "",
      ].filter(Boolean).join(" · ");
    },
    runningTitle(company) {
      return `${company} · 风险评估`;
    },
  },

  valuation: {
    id: "valuation",
    kind: "engine",
    label: "估值分析",
    pageTitle: "ORBIT · 智能分析",
    heading: "估值分析",
    subtitle: "DCF 绝对估值内在价值 + 相对估值（历史分位与同业对比）+ 安全边际 · 不经过大模型",
    startBtn: "重新计算",
    historyHead: "规则结果",
    reportTitle: "估值分析",
    reportMetaDefault: "估值分析报告",
    historyMeta: "规则结果",
    emptyReports: "暂无结果",
    resumeFail: "估值分析计算失败",
    apiRoot: "/api/stocks/valuation",
    jobStoreKey: "orbit.valuation.pack",
    reportNameRe: /$^/,
    agentDefs: [],
    emptyStateHtml: `
      <div class="ai-empty-state">
        <div class="ai-empty-icon" aria-hidden="true">💰</div>
        <h3>估值分析：内在价值与安全边际</h3>
        <p>以东财 F10 财报为基础，运行 DCF 现金流折现得出每股内在价值；再对照历史 PE/PB/PS 分位与同业倍数，给出估值定性；最后以（内在价值 − 当前价）/ 内在价值计算安全边际。</p>
        <ul class="ai-empty-tips">
          <li>绝对估值：DCF 现金流折现，可自定义折现率、永续增长率、预测期与安全发令</li>
          <li>相对估值：当前 PE/PB/PS 与自身历史（近 3~5 年）及同业中位数对比</li>
          <li>安全边际：内在价值与当前股价的折价幅度，作为买入缓冲</li>
        </ul>
      </div>`,
    resultTitle(result) {
      const name = result.name || result.code || "";
      return `${name} 估值分析`.trim();
    },
    resultMeta() {
      return "";
    },
    runningTitle(company) {
      return `${company} · 估值分析`;
    },
  },

  "zhang-views": {
    id: "zhang-views",
    kind: "engine",
    label: "张新民视角",
    pageTitle: "ORBIT · 智能分析",
    heading: "张新民视角",
    subtitle: "可选年报/半年报/一季报/三季报口径 · 八看逐项计算 + 综合汇总 · 不经过大模型",
    startBtn: "重新计算",
    historyHead: "规则结果",
    reportTitle: "张新民视角",
    reportMetaDefault: "按所选报告口径运行八看规则方法，不调用大模型",
    historyMeta: "规则结果",
    emptyReports: "暂无结果",
    resumeFail: "张新民视角计算失败",
    apiRoot: "/api/stocks/financial-views",
    jobStoreKey: "orbit.zhangViews.pack",
    reportNameRe: /$^/,
    agentDefs: [],
    emptyStateHtml: `
      <div class="ai-empty-state">
        <div class="ai-empty-icon" aria-hidden="true">∑</div>
        <h3>先选口径，再算八看</h3>
        <p>张新民视角按「一看～八看」逐项列出原始数据、计算公式、计算结果与结论，再汇总成综合诊断；可切换年报 / 半年报 / 一季报 / 三季报口径，全程不调用大模型。</p>
        <ul class="ai-empty-tips">
          <li>报告口径：年报 / 半年报 / 一季报 / 三季报（同口径同比）</li>
          <li>一看战略 · 二看竞争力 · 三看效益 · 四看价值</li>
          <li>五看成本 · 六看质量 · 七看风险 · 八看前景</li>
          <li>八看汇总：五维评级 + 综合诊断</li>
        </ul>
      </div>`,
    resultTitle(result) {
      const st = result.strategy_type && result.strategy_type !== "未知" ? ` · ${result.strategy_type}` : "";
      return `${result.name || result.stock_name || ""} 张新民视角${st}`.trim();
    },
    resultMeta(result) {
      return [
        result.code ? `代码 ${result.code}` : "",
        result.report_type_label || "",
        result.latest_period || "",
        result.coverage || "",
        result.data_available ? "已计算" : "无定期报告",
      ].filter(Boolean).join(" · ");
    },
    runningTitle(company) {
      return `${company} · 张新民视角`;
    },
  },

};

window.AI_MODE_ORDER = ["business", "bizprofile", "core-factors", "news-collector", "zhang-views", "peers", "risk", "valuation"];

window.AI_MODE_ALIASES = {
  business: "business",
  brief: "business",
  ai: "business",
  "ai视角": "business",
  "业务简述": "business",
  "智能视角": "business",
  "core-factors": "core-factors",
  core_factors: "core-factors",
  corefactors: "core-factors",
  "影响因素": "core-factors",
  "影响因素分析": "core-factors",
  "因素分析": "core-factors",
  "影响公司发展": "core-factors",
  "核心因素": "core-factors",
  "核心因素分析": "core-factors",
  "核心驱动": "core-factors",
  "news-collector": "news-collector",
  news_collector: "news-collector",
  news: "news-collector",
  "相关新闻": "news-collector",
  "新闻收集": "news-collector",
  "新闻": "news-collector",
  bizprofile: "bizprofile",
  "biz-profile": "bizprofile",
  "业务概述": "bizprofile",
  "规则视角": "bizprofile",
  "规则": "bizprofile",
  "主营构成": "bizprofile",
  earnings: "zhang-views",
  "财报简述": "zhang-views",
  peers: "peers",
  "竞争分析": "peers",
  "同业对比": "peers",
  "industry-compare": "peers",
  risk: "risk",
  "risk-assessment": "risk",
  "风险评估": "risk",
  "风险排查": "risk",
  "风险": "risk",
  valuation: "valuation",
  "估值分析": "valuation",
  "估值": "valuation",
  "张新民视角": "zhang-views",
  "zhang-views": "zhang-views",
};
