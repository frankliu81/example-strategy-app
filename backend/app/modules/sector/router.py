from fastapi import APIRouter

from app.core.summary import ModuleSummary
from app.modules.sector import service

router = APIRouter(prefix="/api/sector", tags=["sector"])


@router.get("/summary")
def summary() -> ModuleSummary:
    return service.summary()
