from fastapi import APIRouter

from app.core.summary import ModuleSummary
from app.modules.index import service

router = APIRouter(prefix="/api/index", tags=["index"])


@router.get("/summary")
def summary() -> ModuleSummary:
    return service.summary()
