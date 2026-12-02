from fastapi import APIRouter

from app.core.summary import ModuleSummary
from app.modules.macro import service

router = APIRouter(prefix="/api/macro", tags=["macro"])


@router.get("/summary")
def summary() -> ModuleSummary:
    return service.summary()
