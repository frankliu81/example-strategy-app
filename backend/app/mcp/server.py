"""MCP server: lets Claude (Desktop or Code) read the app through the same services as the API.

Runs locally over stdio (`make mcp`). Public modules only: a module whose router requires login
is listed but not readable here, because a local MCP client has no user login (TC-007).
"""

from typing import Any

from fastapi.params import Depends
from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError

from app import health as health_api
from app.core.auth import current_user
from app.core.config import get_settings
from app.modules import MODULES, router_module, service_module

server = MCPServer(
    get_settings().app_id,
    instructions="Read the app's modules (Macro, Index, Sector, ...): health, list, summaries.",
)


def is_public(module: str) -> bool:
    """Public = the module's router doesn't require login (single source of truth)."""
    deps: list[Depends] = router_module(module).router.dependencies
    return not any(d.dependency is current_user for d in deps)


@server.tool()
def health() -> dict[str, Any]:
    """App id, environment and whether its DynamoDB tables are reachable."""
    return health_api.health().model_dump()


@server.tool()
def list_modules() -> dict[str, Any]:
    """The side-menu modules, in menu order, and which ones can be read over MCP."""
    return {"modules": [{"id": m, "public": is_public(m)} for m in MODULES]}


@server.tool()
def get_module_summary(module: str) -> dict[str, Any]:
    """Headline and recent series of one public module, e.g. "macro"."""
    if module not in MODULES:
        raise ToolError(f"Unknown module {module!r}; one of: {', '.join(MODULES)}")
    if not is_public(module):
        raise ToolError(f"{module!r} requires login and isn't available over MCP")
    return service_module(module).summary().model_dump()


def main() -> None:
    server.run()  # stdio


if __name__ == "__main__":
    main()
