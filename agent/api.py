"""智能分析 HTTP 路由汇总：业务简述、题材热点解析。"""

from fastapi import APIRouter

from agent.business_explainer.api import router as business_explainer_router
from agent.theme_analyzer.api import router as theme_analyzer_router

router = APIRouter()
router.include_router(business_explainer_router)
router.include_router(theme_analyzer_router)

__all__ = ["router"]
