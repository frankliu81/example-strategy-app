"""MCP tools, called through the server the way Claude calls them (app shell AC 12)."""

import asyncio
import json
import re
from typing import Any

import pytest
from fastapi.testclient import TestClient
from mcp.server.mcpserver.exceptions import ToolError
from mcp.types import CallToolResult, TextContent

from app.core import dynamodb
from app.main import app
from app.mcp import app_api, catalog, signin
from app.mcp.remote import server as hosted_server
from app.mcp.server import server
from tests.conftest import make_token


def call(tool: str, **args: Any) -> Any:
    result = asyncio.run(server.call_tool(tool, args))
    assert isinstance(result, CallToolResult) and not result.is_error
    content = result.content[0]
    assert isinstance(content, TextContent)
    return json.loads(content.text)


@pytest.fixture(autouse=True)
def deployed_app(monkeypatch):
    """The local server's HTTP calls go to the app in process, signed in as a test user."""
    monkeypatch.setattr(app_api, "_http", lambda: TestClient(app, base_url="http://app.test"))
    monkeypatch.setattr(signin, "tokens", lambda: {"access": make_token()})


TOOLS = {"get_playbook", "health", "list_modules", "get_module_summary", "get_preferences"}


def test_exposes_the_catalog():
    assert {t.name for t in asyncio.run(server.list_tools())} == TOOLS


def test_local_and_hosted_servers_offer_the_same_tools():
    """Both servers register one catalog: a tool added to one cannot be missing from the other."""
    local = {t.name: t.description for t in asyncio.run(server.list_tools())}
    hosted = {t.name: t.description for t in asyncio.run(hosted_server.list_tools())}
    assert local == hosted


@pytest.mark.parametrize("srv", [server, hosted_server], ids=["local", "hosted"])
def test_every_tool_is_read_only_and_says_so(srv):
    tools = asyncio.run(srv.list_tools())
    assert all(t.annotations and t.annotations.read_only_hint for t in tools)


def test_playbook_names_every_catalog_tool_and_only_those():
    """A tool missing from the playbook, or a playbook tool that doesn't exist, fails."""
    text = catalog.playbook()["playbook"]
    named = set(re.findall(r"`([a-z]+(?:_[a-z]+)+|health)`", text))
    tools = {t.name for t in asyncio.run(server.list_tools())}
    assert tools - named == set(), "tools the playbook doesn't name"
    # only tool-shaped names (verb_noun) are checked; other backticked words are not tools
    verbs = ("get_", "list_", "create_", "update_", "delete_", "save_", "confirm_")
    assert {n for n in named if n.startswith(verbs)} - tools == set(), "not in the catalog"
    assert "health" in named


@pytest.mark.parametrize("srv", [server, hosted_server], ids=["local", "hosted"])
def test_get_playbook_returns_the_file_and_instructions_only_point_to_it(srv):
    result = asyncio.run(srv.call_tool("get_playbook", {}))
    assert isinstance(result, CallToolResult) and not result.is_error
    content = result.content[0]
    assert isinstance(content, TextContent)
    out = json.loads(content.text)
    assert out["version"] == 1 and out["playbook"].startswith("# Playbook")
    assert "version:" not in out["playbook"]
    assert srv.instructions == catalog.INSTRUCTIONS
    assert srv.instructions.count(". ") == 1 and srv.instructions.endswith(".")
    assert "get_playbook" in srv.instructions


def test_health_comes_from_the_deployed_app():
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


def test_preferences_are_the_signed_in_users_own(monkeypatch):
    dynamodb.ensure_tables()
    api = TestClient(app)
    mine = {"Authorization": f"Bearer {make_token(sub='mcp-alice')}"}
    api.put("/api/me/preferences", json={"display_name": "Alice"}, headers=mine)
    monkeypatch.setattr(signin, "tokens", lambda: {"access": make_token(sub="mcp-alice")})
    assert call("get_preferences") == {"display_name": "Alice"}
    monkeypatch.setattr(signin, "tokens", lambda: {"access": make_token(sub="mcp-bob")})
    assert call("get_preferences") == {"display_name": None}
