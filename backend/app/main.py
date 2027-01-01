import asyncio
import hmac
import logging
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager

from botocore.exceptions import BotoCoreError, ClientError
from fastapi import FastAPI, Request, Response

from app import health, me
from app.core import dynamodb, perf
from app.core.config import get_settings
from app.modules import MODULES, router_module

log = logging.getLogger(__name__)
ORIGIN_HEADER = "x-origin-verify"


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


@app.middleware("http")
async def only_through_cloudfront(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    """On AWS, refuse requests that didn't come through CloudFront."""
    secret = get_settings().origin_secret
    sent = request.headers.get(ORIGIN_HEADER, "")
    if secret and not hmac.compare_digest(sent.encode(), secret.encode()):
        return Response("Forbidden", status_code=403)
    return await call_next(request)


app.include_router(health.router)
app.include_router(me.router)
for name in MODULES:
    app.include_router(router_module(name).router)


@app.middleware("http")
async def log_timing(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    """One line per request with its route and where the time went (performance.md)."""
    with perf.request() as info:
        response = await call_next(request)
        # the route's template, never the raw path: paths can carry tickers and ids
        route = getattr(request.scope.get("route"), "path", "unmatched")
        info.update(route=f"{request.method} {route}", status=str(response.status_code))
        return response
