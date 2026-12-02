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
    # DescribeTable on our own tables: the Lambda is allowed that, not account-wide ListTables.
    try:
        for name in dynamodb.table_names():
            dynamodb.client().describe_table(TableName=name)
        ok = True
    except (BotoCoreError, ClientError):
        ok = False
    return Health(
        status="ok" if ok else "degraded",
        app_id=settings.app_id,
        app_env=settings.app_env,
        tables=dynamodb.table_names(),
    )
