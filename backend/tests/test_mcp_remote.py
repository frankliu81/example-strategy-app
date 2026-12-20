"""The hosted MCP endpoint (/api/mcp): who gets in, per-user separation, the tools."""

import json
import time
from typing import Any

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient

from app.core import auth
from app.core.config import get_settings
from app.main import app
from tests.conftest import ISSUER, MCP_CLIENT_ID, bearer, make_token

WEB = "https://app.example.test"
OTHER_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)


def mcp_token(sub: str = "user-a", **claims) -> str:
    return make_token(sub=sub, client_id=MCP_CLIENT_ID, scope="openid email", **claims)


@pytest.fixture(scope="module")
def api():
    with TestClient(app) as client:
        yield client


@pytest.fixture(autouse=True)
def hosted(monkeypatch):
    monkeypatch.setattr(get_settings(), "web_url", WEB)


def rpc(api, token: str | None, method: str, params: dict | None = None) -> httpx.Response:
    headers = {"Accept": "application/json, text/event-stream"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    body = {"jsonrpc": "2.0", "id": 1, "method": method, "params": params or {}}
    return api.post("/api/mcp", json=body, headers=headers)


def tool(api, token: str, name: str, **args: Any) -> tuple[bool, Any]:
    """(is_error, parsed result text or message) of one tool call."""
    res = rpc(api, token, "tools/call", {"name": name, "arguments": args})
    assert res.status_code == 200, res.text
    result = res.json()["result"]
    text = result["content"][0]["text"]
    return result.get("isError", False), (text if result.get("isError") else json.loads(text))


# --- who gets in -------------------------------------------------------------------------------


def test_no_token_is_401_pointing_at_the_discovery_document(api):
    res = rpc(api, None, "tools/list")
    assert res.status_code == 401
    challenge = res.headers["www-authenticate"]
    assert f'resource_metadata="{WEB}/.well-known/oauth-protected-resource/api/mcp"' in challenge


@pytest.mark.parametrize(
    "token",
    [
        pytest.param(mcp_token(key=OTHER_KEY), id="signed-by-someone-else"),
        pytest.param(make_token(), id="web-client-token"),
        pytest.param(mcp_token(token_use="id"), id="id-token"),
        pytest.param(mcp_token(iss="https://evil.example.com"), id="wrong-issuer"),
        pytest.param(mcp_token(exp=int(time.time()) - 60), id="expired"),
        pytest.param(make_token(client_id=MCP_CLIENT_ID), id="no-openid-scope"),
        pytest.param(mcp_token(aud="https://other.example.test/api/mcp"), id="other-audience"),
        pytest.param("not-a-jwt", id="garbage"),
    ],
)
def test_rejects_bad_tokens(api, token):
    assert rpc(api, token, "tools/list").status_code == 401


def test_the_two_clients_tokens_do_not_cross(api):
    # An MCP token cannot call the rest of the API, and a web token cannot call the MCP endpoint.
    assert api.get("/api/me", headers=bearer(mcp_token())).status_code == 401
    assert rpc(api, make_token(), "tools/list").status_code == 401


def test_a_token_for_this_endpoint_is_accepted(api):
    token = mcp_token(aud=f"{WEB}/api/mcp")
    assert rpc(api, token, "tools/list").status_code == 200


def test_not_configured_is_503_not_open(api, monkeypatch):
    monkeypatch.setattr(get_settings(), "cognito_mcp_client_id", None)
    assert rpc(api, mcp_token(), "tools/list").status_code == 503


def test_the_token_check_names_the_mcp_client_only():
    user = auth.verify_mcp_token(mcp_token("u1"), ISSUER, MCP_CLIENT_ID, f"{WEB}/api/mcp")
    assert user.id == "u1"
    with pytest.raises(jwt.InvalidTokenError):
        auth.verify_mcp_token(make_token(), ISSUER, MCP_CLIENT_ID, None)


# --- the tools ---------------------------------------------------------------------------------


def test_the_tool_list_is_the_shared_catalog(api):
    names = {t["name"] for t in rpc(api, mcp_token(), "tools/list").json()["result"]["tools"]}
    assert names == {
        "get_playbook",
        "health",
        "list_modules",
        "get_module_summary",
        "get_preferences",
    }


def test_health_and_a_public_summary_and_the_playbook(api):
    error, body = tool(api, mcp_token(), "health")
    assert not error and body["status"] == "ok"
    error, summary = tool(api, mcp_token(), "get_module_summary", module="macro")
    assert not error and summary["module"] == "macro"
    error, playbook = tool(api, mcp_token(), "get_playbook")
    assert not error and playbook["playbook"].startswith("# Playbook")


@pytest.mark.parametrize("module", ["stock", "nope"])
def test_private_and_unknown_modules_are_tool_errors(api, module):
    error, message = tool(api, mcp_token(), "get_module_summary", module=module)
    assert error and module in message


def test_preferences_are_only_the_callers_own(api):
    alice, bob = "mcp-remote-alice", "mcp-remote-bob"
    put = api.put(
        "/api/me/preferences",
        json={"display_name": "Alice"},
        headers=bearer(make_token(sub=alice)),
    )
    assert put.status_code == 200
    assert tool(api, mcp_token(alice), "get_preferences") == (False, {"display_name": "Alice"})
    assert tool(api, mcp_token(bob), "get_preferences") == (False, {"display_name": None})
