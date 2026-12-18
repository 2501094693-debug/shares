"""智能分析 HTTP 路由汇总：业务简述。"""

from fastapi import APIRouter

from agent.business_explainer.api import router as business_explainer_router

router = APIRouter()
router.include_router(business_explainer_router)

__all__ = ["router"]
