import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from botocore.exceptions import BotoCoreError, ClientError
from fastapi import FastAPI

from app import health, me
from app.core import dynamodb
from app.core.config import get_settings
from app.modules import MODULES, router_module

log = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    # DynamoDB Local may still be starting (docker compose); retry briefly. If it never
    # comes up, keep serving so /api/health reports "degraded" instead of a dead process.
    for attempt in range(10):
        try:
            dynamodb.ensure_tables()
            break
        except (BotoCoreError, ClientError) as e:
            if attempt == 9:
                log.warning("DynamoDB not reachable at startup: %s", e)
            await asyncio.sleep(1)
    yield


app = FastAPI(title=get_settings().app_id, lifespan=lifespan)
app.include_router(health.router)
app.include_router(me.router)
for name in MODULES:
    app.include_router(router_module(name).router)
