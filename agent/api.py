"""智能分析 HTTP 路由汇总：业务简述 + 影响因素 + 新闻收集。"""

from fastapi import APIRouter

from agent.business_explainer.api import router as business_explainer_router
from agent.core_factors.api import router as core_factors_router
from agent.news_collector.api import router as news_collector_router

router = APIRouter()
router.include_router(business_explainer_router)
router.include_router(core_factors_router)
router.include_router(news_collector_router)

__all__ = ["router"]
