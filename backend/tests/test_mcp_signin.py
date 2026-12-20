"""The local MCP server's sign-in and its calls to the deployed API. No browser, no network."""

import json
import stat
import threading
import time
import urllib.error
import urllib.request
from typing import Any

import httpx
import pytest
from mcp.server.mcpserver.exceptions import ToolError

from app.core.config import Settings
from app.mcp import app_api, signin


@pytest.fixture(autouse=True)
def configured(monkeypatch, tmp_path):
    s = Settings(
        _env_file=None,  # pyright: ignore[reportCallIssue]
        app_id="test-app",
        app_env="dev",
        cognito_domain="https://auth.example.test",
        cognito_client_id="client-1",
        web_url="https://site.example.test",
    )
    monkeypatch.setattr(signin, "get_settings", lambda: s)
    monkeypatch.setattr(app_api, "get_settings", lambda: s)
    monkeypatch.setattr(signin, "token_path", lambda: tmp_path / "cfg" / "mcp-dev.json")
    return s


def token_endpoint(handler) -> httpx.Client:
    return httpx.Client(transport=httpx.MockTransport(handler))


def grant(**kw) -> httpx.Response:
    return httpx.Response(
        200, json={"access_token": "A2", "id_token": "I2", "expires_in": 3600, **kw}
    )


def store(**kw) -> None:
    signin._save({"access": "A1", "refresh": "R1", "expires_at": time.time() + 3600, **kw})


# --- PKCE, the URL and the callback ----------------------------------------------------------


def test_pkce_matches_the_rfc_7636_vector():
    assert (
        signin.challenge_for("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")
        == "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"
    )
    verifier, challenge = signin.pkce_pair()
    assert 43 <= len(verifier) <= 128 and challenge == signin.challenge_for(verifier)


def test_authorize_url_has_pkce_state_and_the_registered_redirect():
    url = signin.authorize_url("st", "ch")
    assert url.startswith("https://auth.example.test/oauth2/authorize?")
    for part in (
        "code_challenge=ch",
        "code_challenge_method=S256",
        "state=st",
        "client_id=client-1",
        "identity_provider=Google",
        "redirect_uri=http%3A%2F%2Flocalhost%3A8765%2Fcallback",
    ):
        assert part in url


def browser(port: int, query: str) -> threading.Thread:
    def visit() -> None:
        try:
            urllib.request.urlopen(f"http://127.0.0.1:{port}/callback?{query}").read()
        except urllib.error.HTTPError:  # a denied sign-in answers 400
            pass

    t = threading.Thread(target=visit, daemon=True)
    t.start()
    return t


def run_callback(query: str, state: str = "good") -> str:
    httpd, result = signin.callback_server(0)
    try:
        port = httpd.server_address[1]
        browser(port, query)
        return signin.wait_for_code(httpd, result, state, 5)
    finally:
        httpd.server_close()


def test_the_callback_returns_the_code_when_the_state_matches():
    assert run_callback("code=abc&state=good") == "abc"


def test_a_state_that_is_not_ours_is_rejected():
    with pytest.raises(signin.NotSignedIn, match="state"):
        run_callback("code=abc&state=forged")


def test_a_denied_sign_in_is_reported():
    with pytest.raises(signin.NotSignedIn, match="access_denied"):
        run_callback("error=access_denied&state=good")


# --- the token file --------------------------------------------------------------------------


def test_exchange_posts_the_code_and_verifier_and_saves_a_private_token_file():
    seen: dict[str, Any] = {}

    def handler(req: httpx.Request) -> httpx.Response:
        seen.update(dict(x.split("=") for x in req.content.decode().split("&")))
        return grant(refresh_token="R2")

    signin.exchange("the-code", "the-verifier", token_endpoint(handler))
    assert seen["grant_type"] == "authorization_code" and seen["code"] == "the-code"
    assert seen["code_verifier"] == "the-verifier" and seen["client_id"] == "client-1"
    path = signin.token_path()
    assert stat.S_IMODE(path.stat().st_mode) == 0o600
    assert stat.S_IMODE(path.parent.stat().st_mode) == 0o700
    assert json.loads(path.read_text())["refresh"] == "R2"


def test_a_fresh_token_is_used_as_is_and_a_near_expiry_one_is_refreshed_keeping_the_refresh_token():
    store()
    assert (
        signin.tokens(token_endpoint(lambda r: pytest.fail("no call expected")))["access"] == "A1"
    )
    store(expires_at=time.time() + 10)
    got = signin.tokens(token_endpoint(lambda r: grant()))  # a refresh reply has no refresh_token
    assert got["access"] == "A2" and got["refresh"] == "R1"
    assert json.loads(signin.token_path().read_text())["access"] == "A2"


def test_an_expired_refresh_token_says_to_sign_in_again():
    store(expires_at=0)
    with pytest.raises(signin.NotSignedIn, match="make mcp-login ENV=dev"):
        signin.tokens(
            token_endpoint(lambda r: httpx.Response(400, json={"error": "invalid_grant"}))
        )


def test_no_token_file_says_to_sign_in():
    with pytest.raises(signin.NotSignedIn, match="make mcp-login ENV=dev"):
        signin.tokens()


def test_logout_removes_the_token_file():
    store()
    signin.logout()
    assert not signin.token_path().exists()


# --- calls to the hosted API -----------------------------------------------------------------


def api(handler) -> httpx.Client:
    return httpx.Client(
        base_url="https://site.example.test", transport=httpx.MockTransport(handler)
    )


def test_requests_send_the_access_token_to_the_site():
    store()
    seen: dict[str, Any] = {}

    def handler(req: httpx.Request) -> httpx.Response:
        seen.update(url=str(req.url), auth=req.headers["authorization"])
        return httpx.Response(200, json={"ok": 1})

    assert app_api.request("GET", "/api/me/preferences", client=api(handler)) == {"ok": 1}
    assert seen == {"url": "https://site.example.test/api/me/preferences", "auth": "Bearer A1"}


def test_a_401_refreshes_once_and_retries(monkeypatch):
    store()
    calls = []

    def handler(req: httpx.Request) -> httpx.Response:
        calls.append(req.headers["authorization"])
        return httpx.Response(401) if len(calls) == 1 else httpx.Response(200, json={"ok": 1})

    monkeypatch.setattr(signin, "refresh", lambda client=None: {"access": "A9"})
    assert app_api.request("GET", "/api/x", client=api(handler)) == {"ok": 1}
    assert calls == ["Bearer A1", "Bearer A9"]


def test_a_second_401_says_to_sign_in(monkeypatch):
    store()
    monkeypatch.setattr(signin, "refresh", lambda client=None: {"access": "A9"})
    with pytest.raises(ToolError, match="make mcp-login ENV=dev"):
        app_api.request("GET", "/api/x", client=api(lambda r: httpx.Response(401)))


@pytest.mark.parametrize(
    ("status", "body", "expected"),
    [
        (403, {"detail": "nope"}, "nope"),
        (404, {}, "No such item"),
        (422, {"detail": [{"loc": ["body", "display_name"], "msg": "bad"}]}, "display_name"),
        (500, {}, "500"),
    ],
)
def test_the_apis_own_message_reaches_the_chat(status, body, expected):
    store()
    with pytest.raises(ToolError, match=expected):
        app_api.request("POST", "/api/x", client=api(lambda r: httpx.Response(status, json=body)))


def test_an_unreachable_api_and_a_missing_sign_in_are_clear():
    store()

    def down(req: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("refused")

    with pytest.raises(ToolError, match="unreachable"):
        app_api.request("GET", "/api/x", client=api(down))
    signin.logout()
    with pytest.raises(ToolError, match="make mcp-login"):
        app_api.request("GET", "/api/x", client=api(lambda r: httpx.Response(200, json={})))
