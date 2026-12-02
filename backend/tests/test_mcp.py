"""MCP tools, called through the server the way Claude calls them (app shell AC 12)."""

import asyncio
import json
from typing import Any

import pytest
from mcp.server.mcpserver.exceptions import ToolError
from mcp.types import CallToolResult, TextContent

from app.core import dynamodb
from app.mcp.server import server


def call(tool: str, **args: Any) -> Any:
    result = asyncio.run(server.call_tool(tool, args))
    assert isinstance(result, CallToolResult) and not result.is_error
    content = result.content[0]
    assert isinstance(content, TextContent)
    return json.loads(content.text)


def test_exposes_the_three_tools():
    names = {t.name for t in asyncio.run(server.list_tools())}
    assert names == {"health", "list_modules", "get_module_summary"}


def test_health_reports_tables():
    dynamodb.ensure_tables()
    body = call("health")
    assert body["status"] == "ok"
    assert body["tables"] == ["pytest-app-dev-public", "pytest-app-dev-user"]


def test_lists_modules_in_menu_order_with_public_flag():
    modules = call("list_modules")["modules"]
    assert [(m["id"], m["public"]) for m in modules] == [
        ("macro", True),
        ("index", True),
        ("sector", True),
        ("stock", False),
    ]


def test_reads_a_public_module():
    summary = call("get_module_summary", module="macro")
    assert summary["module"] == "macro" and summary["series"]


@pytest.mark.parametrize("module", ["stock", "nope"])
def test_refuses_private_and_unknown_modules(module):
    with pytest.raises(ToolError):
        call("get_module_summary", module=module)
