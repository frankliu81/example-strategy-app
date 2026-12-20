"""`/api/mcp`: the hosted MCP endpoint (Streamable HTTP, stateless, JSON replies).

Only access tokens issued to the hosted MCP client get in (`verify_mcp_token`); anything else is
a 401 that points the client at the OAuth discovery document.
"""

import jwt
from mcp.server.streamable_http_manager import StreamableHTTPSessionManager
from mcp.server.transport_security import TransportSecuritySettings
from starlette.requests import Request
from starlette.responses import Response
from starlette.types import Receive, Scope, Send

from app.core import auth
from app.core.config import get_settings
from app.mcp import remote

PATH = "/api/mcp"
METADATA_PATH = "/.well-known/oauth-protected-resource/api/mcp"


def _unauthorized(error: str | None = None) -> Response:
    url = f"{(get_settings().web_url or '').rstrip('/')}{METADATA_PATH}"
    challenge = f'Bearer resource_metadata="{url}"'
    if error:
        challenge += f', error="{error}"'
    return Response("Login required", status_code=401, headers={"WWW-Authenticate": challenge})


class McpEndpoint:
    """ASGI app mounted at `/api/mcp`."""

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        request = Request(scope, receive)
        s = get_settings()
        if not (s.cognito_issuer and s.cognito_mcp_client_id):
            await Response("MCP sign-in is not configured", status_code=503)(scope, receive, send)
            return
        scheme, _, token = request.headers.get("authorization", "").partition(" ")
        if scheme.lower() != "bearer" or not token:
            await _unauthorized()(scope, receive, send)
            return
        resource = f"{s.web_url.rstrip('/')}{PATH}" if s.web_url else None
        try:
            user = auth.verify_mcp_token(token, s.cognito_issuer, s.cognito_mcp_client_id, resource)
        except jwt.PyJWTError:
            await _unauthorized("invalid_token")(scope, receive, send)
            return
        reset = remote.caller.set(user)
        try:
            # A manager can run only once, and the Lambda has no lifespan, so one per request.
            # DNS-rebinding protection is for localhost; CloudFront's secret header guards this.
            manager = StreamableHTTPSessionManager(
                app=remote.server._lowlevel_server,
                stateless=True,
                json_response=True,
                security_settings=TransportSecuritySettings(enable_dns_rebinding_protection=False),
            )
            async with manager.run():
                await manager.handle_request(scope, receive, send)
        finally:
            remote.caller.reset(reset)
