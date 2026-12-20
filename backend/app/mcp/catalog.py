"""The MCP tool catalog: every tool is defined here once (name, description, input model) and the
servers register it, so every server offers the same tools.

What differs is only where the data comes from, which a `Backend` answers:
- local (`server.py`): the deployed app's `/api` over HTTP, as the signed-in user (`app_api`).
A new tool is one function here plus one method on each backend.
"""

from collections.abc import Callable
from typing import Any, Protocol

from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.types import ToolAnnotations

from app.core.auth import current_user
from app.modules import MODULES, router_module

READ_ONLY = ToolAnnotations(read_only_hint=True)


class Backend(Protocol):
    """Where a tool's data comes from. Each method returns the same shape on both sides."""

    def health(self) -> dict[str, Any]: ...
    def module_summary(self, module: str) -> dict[str, Any]: ...  # a public module only
    def preferences(self) -> dict[str, Any]: ...  # the signed-in caller's own


def is_public(module: str) -> bool:
    """Public = the module's router doesn't require login (single source of truth)."""
    deps = router_module(module).router.dependencies
    return not any(d.dependency is current_user for d in deps)


def register(server: MCPServer, backend: Callable[[], Backend]) -> None:
    """Add every tool to `server`; `backend()` is called per tool call."""

    @server.tool(annotations=READ_ONLY)
    def health() -> dict[str, Any]:
        """App id, environment and whether its DynamoDB tables are reachable."""
        return backend().health()

    @server.tool(annotations=READ_ONLY)
    def list_modules() -> dict[str, Any]:
        """The side-menu modules, in menu order, and which ones can be read without signing in."""
        return {"modules": [{"id": m, "public": is_public(m)} for m in MODULES]}

    @server.tool(annotations=READ_ONLY)
    def get_module_summary(module: str) -> dict[str, Any]:
        """Headline and recent series of one public module, e.g. "macro". Read-only."""
        if module not in MODULES:
            raise ToolError(f"Unknown module {module!r}; one of: {', '.join(MODULES)}")
        if not is_public(module):
            raise ToolError(f"{module!r} requires login and isn't available here")
        return backend().module_summary(module)

    @server.tool(annotations=READ_ONLY)
    def get_preferences() -> dict[str, Any]:
        """The signed-in user's own preferences (the same as the app's /api/me/preferences).
        Read-only; the example of a tool that needs sign-in.
        """
        return backend().preferences()
