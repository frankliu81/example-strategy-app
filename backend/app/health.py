from typing import Literal

from botocore.exceptions import BotoCoreError, ClientError
from fastapi import APIRouter
from pydantic import BaseModel

from app.core import dynamodb
from app.core.config import get_settings

router = APIRouter(prefix="/api", tags=["health"])


class Health(BaseModel):
    status: Literal["ok", "degraded"]
    app_id: str
    app_env: str
    tables: list[str]


@router.get("/health")
def health() -> Health:
    settings = get_settings()
    try:
        existing = set(dynamodb.client().list_tables()["TableNames"])
        ok = all(name in existing for name in dynamodb.table_names())
    except (BotoCoreError, ClientError):
        ok = False
    return Health(
        status="ok" if ok else "degraded",
        app_id=settings.app_id,
        app_env=settings.app_env,
        tables=dynamodb.table_names(),
    )
