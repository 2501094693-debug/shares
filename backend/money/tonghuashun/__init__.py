"""同花顺龙虎榜 / 营业部（游资）接口接入。

两层数据一起接：

- **手机版页面**（``data.hexin.cn``，UTF-8 服务端渲染，免 cookie）
    - :func:`fetch_yyb_profile`    手机版营业部画像（三档统计 + 3 日成功率曲线 + 成交历史）
    - :func:`fetch_yyb_history`    历史上榜明细（ifmarket，~近 2~3 个月）
    - :func:`fetch_stock_lhb`      个股龙虎榜（买卖前五营业部 + orgcode）
    - :func:`list_orgcodes`        个股 → 营业部 orgcode 映射
    - :func:`fetch_yyb_partners`   携手营业部

- **App 增强版 H5**（``eq.10jqka.com.cn/lhbclient/data/method/``，免签名）
    - :func:`fetch_department`           营业部画像（1 年上榜次数 / 经典战绩 / 持仓胜率 / 操作历史 ~600 条）
    - :func:`fetch_stock_departments`    个股龙虎榜营业部（增强，带 orgcode + 净买额）
    - :func:`fetch_department_rank`      营业部（游资）榜
    - :func:`fetch_lhb_home`             龙虎榜首页（全部 / 机构 / 游资）
    - :func:`fetch_amount_chart`         龙虎榜成交额趋势
    - :func:`fetch_lhb_dates`            近一年上榜交易日
    - :func:`fetch_lhb_stocks`           近一年上过榜的股票

- **dataapi JSON**
    - :func:`fetch_limit_up_pool`        涨停池
    - :func:`fetch_continuous_limit_up`  连板梯队
    - :func:`fetch_block_top`            涨停板块
"""

from __future__ import annotations

from money.tonghuashun._common import DESKTOP_BASE, MOBILE_BASE, SOURCE, normalize_orgcode
from money.tonghuashun.enhanced import (
    fetch_amount_chart,
    fetch_department,
    fetch_department_rank,
    fetch_lhb_dates,
    fetch_lhb_home,
    fetch_lhb_stocks,
    fetch_stock_departments,
)
from money.tonghuashun.limitup import (
    fetch_block_top,
    fetch_continuous_limit_up,
    fetch_limit_up_pool,
)
from money.tonghuashun.longhu import fetch_stock_lhb, list_orgcodes
from money.tonghuashun.yyb import (
    fetch_yyb_history,
    fetch_yyb_history_all,
    fetch_yyb_partners,
    fetch_yyb_partners_all,
    fetch_yyb_profile,
)

__all__ = [
    "DESKTOP_BASE",
    "MOBILE_BASE",
    "SOURCE",
    "normalize_orgcode",
    # 手机版页面
    "fetch_yyb_profile",
    "fetch_yyb_history",
    "fetch_yyb_history_all",
    "fetch_yyb_partners",
    "fetch_yyb_partners_all",
    "fetch_stock_lhb",
    "list_orgcodes",
    # App 增强版 H5
    "fetch_department",
    "fetch_stock_departments",
    "fetch_department_rank",
    "fetch_lhb_home",
    "fetch_amount_chart",
    "fetch_lhb_dates",
    "fetch_lhb_stocks",
    # dataapi
    "fetch_limit_up_pool",
    "fetch_continuous_limit_up",
    "fetch_block_top",
]
