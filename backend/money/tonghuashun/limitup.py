"""同花顺 ``dataapi`` 涨停复盘接口（JSON）。

只封装实测可用的三个路径（``data.10jqka.com.cn/dataapi/limit_up/...``）：

- ``limit_up_pool``        涨停池（分页）
- ``continuous_limit_up``  连板梯队
- ``block_top``            涨停板块

返回的是 ``dataapi`` 原始结构（字段名是数字代码，如 ``330324``），
本模块不做语义重命名，避免字段码变化时误映射；调用方按需取值即可。
"""

from __future__ import annotations

from typing import Any

from money.tonghuashun._common import DESKTOP_BASE, desktop_json

LIMIT_UP_POOL = "/dataapi/limit_up/limit_up_pool"
CONTINUOUS_LIMIT_UP = "/dataapi/limit_up/continuous_limit_up"
BLOCK_TOP = "/dataapi/limit_up/block_top"

# 涨停池常用展示字段（与同花顺涨停复盘 H5 默认一致），可按需覆盖。
DEFAULT_POOL_FIELDS = (
    "199112,10,9001,330323,330324,330325,9002,330329,"
    "133971,133970,1968584,3475914,9003,9004"
)


def _data(payload: Any) -> Any:
    if not isinstance(payload, dict):
        raise RuntimeError("同花顺 dataapi 返回非 JSON 对象")
    status = payload.get("status_code")
    if status not in (0, "0", None):
        raise RuntimeError(
            f"同花顺 dataapi status_code={status}: {payload.get('status_msg')}"
        )
    return payload.get("data")


def fetch_limit_up_pool(
    *,
    date: str | None = None,
    page: int = 1,
    limit: int = 50,
    filter: str = "HS,GEM2STAR",
    order_field: str = "330324",
    order_type: int = 0,
    field: str | None = None,
) -> Any:
    """涨停池（分页）。``date`` 取 ``YYYYMMDD`` 或 ``YYYY-MM-DD``，空为最近交易日。"""
    params: dict[str, Any] = {
        "page": max(1, int(page)),
        "limit": max(1, int(limit)),
        "filter": filter,
        "order_field": order_field,
        "order_type": int(order_type),
        "field": field or DEFAULT_POOL_FIELDS,
    }
    if date:
        params["date"] = str(date).replace("-", "")
    return _data(desktop_json(LIMIT_UP_POOL, params=params))


def fetch_continuous_limit_up(**params: Any) -> Any:
    """连板梯队。"""
    return _data(desktop_json(CONTINUOUS_LIMIT_UP, params=params or None))


def fetch_block_top(**params: Any) -> Any:
    """涨停板块（题材）。"""
    return _data(desktop_json(BLOCK_TOP, params=params or None))
