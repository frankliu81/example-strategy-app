"""The local MCP server: lets Claude Code or Claude Desktop read the app.

Runs on this machine over stdio (`make mcp ENV=dev|prod`) and offers the shared tool catalog
(`catalog.py`). Everything goes through the deployed app's `/api` (`app_api`): public reads as
they are, private data as the signed-in user (`make mcp-login ENV=[env]`, see signin.py), never
straight to the database (TC-007).
"""

from typing import Any

from mcp.server.mcpserver import MCPServer

from app.core.config import get_settings
from app.mcp import app_api, catalog


class LocalBackend:
    """The tools' data from the app's API over HTTP."""

    def health(self) -> dict[str, Any]:
        return app_api.get_public("/api/health")

    def module_summary(self, module: str) -> dict[str, Any]:
        return app_api.get_public(f"/api/{module}/summary")

    def preferences(self) -> dict[str, Any]:
        return app_api.request("GET", "/api/me/preferences")


server = MCPServer(
    get_settings().app_id,
    instructions="Read the app's modules (Macro, Index, Sector, ...): health, list, summaries.",
)
catalog.register(server, LocalBackend)


def main() -> None:
    server.run()  # stdio


if __name__ == "__main__":
    main()
