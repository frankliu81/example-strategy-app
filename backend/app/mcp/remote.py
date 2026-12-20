"""The hosted MCP server (any remote MCP client): the shared tool catalog (`catalog.py`)
answered from the services in process. Who is calling comes from `http.py` (a verified Cognito
token), never from tool arguments.
"""

from contextvars import ContextVar
from typing import Any

from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError

from app import health as health_api
from app import me
from app.core import auth
from app.core.config import get_settings
from app.mcp import catalog
from app.modules import service_module

server = MCPServer(get_settings().app_id, instructions=catalog.INSTRUCTIONS)

caller: ContextVar[auth.User | None] = ContextVar("mcp_caller", default=None)


def _user() -> auth.User:
    user = caller.get()
    if user is None:
        raise ToolError("Not signed in")
    return user


class HostedBackend:
    """The tools' data from the services in process, for the verified caller."""

    def health(self) -> dict[str, Any]:
        return health_api.health().model_dump()

    def module_summary(self, module: str) -> dict[str, Any]:
        return service_module(module).summary().model_dump()

    def preferences(self) -> dict[str, Any]:
        return me.get_preferences(_user()).model_dump()


catalog.register(server, HostedBackend)


__all__ = ["server", "caller"]
