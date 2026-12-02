from fastapi import APIRouter, Depends

from app.core.auth import current_user
from app.core.summary import ModuleSummary
from app.modules.stock import service

# Private module: every endpoint requires login (NAV-4, app-shell AC6).
router = APIRouter(prefix="/api/stock", tags=["stock"], dependencies=[Depends(current_user)])


@router.get("/summary")
def summary() -> ModuleSummary:
    return service.summary()
