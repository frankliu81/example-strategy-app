"""Calls the deployed app's API as the signed-in user (the local MCP server's data path).

Goes through the site's own `/api` (CloudFront), the only door to the API. Sends the access token
as Bearer, like the web app.
"""

from typing import Any

import httpx
from mcp.server.mcpserver.exceptions import ToolError

from app.core.config import get_settings
from app.mcp import signin

MESSAGES = {404: "No such item"}


def _detail(res: httpx.Response) -> str:
    try:
        detail = res.json().get("detail")
    except ValueError:
        detail = None
    if isinstance(detail, str):
        return detail
    if isinstance(detail, list) and detail:  # validation errors: say which field
        first = detail[0]
        where = ".".join(str(x) for x in first.get("loc", [])[1:])
        return f"Invalid input: {where}: {first.get('msg', '')}"
    return MESSAGES.get(res.status_code, f"The API answered {res.status_code}")


def _http() -> httpx.Client:
    s = get_settings()
    if not s.web_url:
        raise ToolError(f"WEB_URL is not set in .env.{s.app_env}; deploy the web stack first")
    return httpx.Client(base_url=s.web_url, timeout=30)


def get_public(path: str) -> Any:
    """A read that needs no sign-in (health, a public module's summary)."""
    try:
        res = _http().get(path)
    except httpx.TransportError as e:
        raise ToolError(f"The API is unreachable ({type(e).__name__})") from e
    if res.status_code >= 400:
        raise ToolError(_detail(res))
    return res.json()


def request(method: str, path: str, body: Any = None, client: httpx.Client | None = None) -> Any:
    s = get_settings()
    http = client or _http()

    def send(tokens: dict[str, Any]) -> httpx.Response:
        headers = {"Authorization": f"Bearer {tokens['access']}"}
        return http.request(method, path, json=body, headers=headers)

    try:
        res = send(signin.tokens())
        if res.status_code == 401:  # the token may have been revoked or just expired: renew once
            res = send(signin.refresh())
    except signin.NotSignedIn as e:
        raise ToolError(str(e)) from e
    except httpx.TransportError as e:
        raise ToolError(f"The API is unreachable ({type(e).__name__}); is {s.web_url} up?") from e
    if res.status_code == 401:
        raise ToolError(f"Not signed in: run `make mcp-login ENV={s.app_env}`")
    if res.status_code >= 400:
        raise ToolError(_detail(res))
    return None if res.status_code == 204 else res.json()
