"""兼容入口：``from agent.api import router`` → 业务简述路由。"""

from agent.business_explainer.api import router

__all__ = ["router"]
