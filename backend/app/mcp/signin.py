"""The local MCP server's sign-in: browser login, a token file, silent refresh (TC-007).

Same Cognito pool and Google login as the web app, authorization code with PKCE on a loopback
redirect (a public client: no secret exists to keep). Tokens live in a file outside the repo,
readable only by me; `make mcp-login ENV=[env]` creates it, `make mcp-logout` removes it.
"""

import base64
import hashlib
import json
import os
import secrets
import sys
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlencode, urlparse

import httpx

from app.core.config import get_settings

PORT = 8765  # registered as http://localhost:8765/callback on the web app client (auth-stack.ts)
REDIRECT = f"http://localhost:{PORT}/callback"
REFRESH_MARGIN = 60  # seconds before expiry at which the access token is renewed
LOGIN_TIMEOUT = 180


class NotSignedIn(Exception):
    pass


def token_path() -> Path:
    s = get_settings()
    return Path.home() / ".config" / s.app_id / f"mcp-{s.app_env}.json"


def pkce_pair() -> tuple[str, str]:
    """(verifier, S256 challenge), RFC 7636."""
    verifier = base64.urlsafe_b64encode(secrets.token_bytes(32)).rstrip(b"=").decode()
    return verifier, challenge_for(verifier)


def challenge_for(verifier: str) -> str:
    return (
        base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    )


def _config() -> tuple[str, str]:
    s = get_settings()
    if not s.cognito_domain or not s.cognito_client_id:
        raise NotSignedIn(f"COGNITO_DOMAIN and COGNITO_CLIENT_ID are not set in .env.{s.app_env}")
    return s.cognito_domain.rstrip("/"), s.cognito_client_id


def authorize_url(state: str, challenge: str) -> str:
    domain, client = _config()
    query = urlencode(
        {
            "response_type": "code",
            "client_id": client,
            "redirect_uri": REDIRECT,
            "scope": "openid email profile",
            "state": state,
            "code_challenge": challenge,
            "code_challenge_method": "S256",
            "identity_provider": "Google",  # straight to Google, as the web app does
        }
    )
    return f"{domain}/oauth2/authorize?{query}"


# --- the loopback callback -------------------------------------------------------------------


class _Result:
    code: str | None = None
    state: str | None = None
    error: str | None = None


def callback_server(port: int = PORT) -> tuple[HTTPServer, _Result]:
    result = _Result()

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self) -> None:  # noqa: N802
            url = urlparse(self.path)
            q = {k: v[0] for k, v in parse_qs(url.query).items()}
            if url.path != "/callback":
                self.send_response(404)
                self.end_headers()
                return
            result.code, result.state, result.error = q.get("code"), q.get("state"), q.get("error")
            body = b"Signed in. You can close this tab." if result.code else b"Sign-in failed."
            self.send_response(200 if result.code else 400)
            self.send_header("Content-Type", "text/plain")
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, format: str, *args: Any) -> None:  # noqa: A002  keep stdout clean
            pass

    return HTTPServer(("127.0.0.1", port), Handler), result


def wait_for_code(httpd: HTTPServer, result: _Result, state: str, timeout: float) -> str:
    """The code from the callback; refuses a missing code or a `state` that isn't ours (CSRF)."""
    deadline = time.monotonic() + timeout
    httpd.timeout = 1
    while result.code is None and result.error is None and time.monotonic() < deadline:
        httpd.handle_request()
    if result.error or not result.code:
        raise NotSignedIn(f"Sign-in failed: {result.error or 'timed out waiting for the browser'}")
    if not secrets.compare_digest(result.state or "", state):
        raise NotSignedIn("Sign-in failed: the state did not match (try again)")
    return result.code


# --- tokens ----------------------------------------------------------------------------------


def _save(tokens: dict[str, Any]) -> None:
    path = token_path()
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    path.parent.chmod(0o700)
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w") as f:
        json.dump(tokens, f)
    path.chmod(0o600)


def _load() -> dict[str, Any]:
    try:
        return json.loads(token_path().read_text())
    except (FileNotFoundError, ValueError):
        raise NotSignedIn(
            f"Not signed in: run `make mcp-login ENV={get_settings().app_env}`"
        ) from None


def _post(form: dict[str, str], client: httpx.Client | None) -> dict[str, Any]:
    domain, _ = _config()
    http = client or httpx.Client(timeout=15)
    res = http.post(f"{domain}/oauth2/token", data=form)
    if res.status_code != 200:
        raise NotSignedIn(
            f"Sign-in expired: run `make mcp-login ENV={get_settings().app_env}` "
            f"(the identity service answered {res.status_code})"
        )
    return res.json()


def _stored(body: dict[str, Any], refresh_token: str | None = None) -> dict[str, Any]:
    tokens = {
        "access": body["access_token"],
        "refresh": body.get("refresh_token") or refresh_token,
        "expires_at": time.time() + int(body.get("expires_in", 3600)),
    }
    _save(tokens)
    return tokens


def exchange(code: str, verifier: str, client: httpx.Client | None = None) -> dict[str, Any]:
    _, client_id = _config()
    body = _post(
        {
            "grant_type": "authorization_code",
            "client_id": client_id,
            "code": code,
            "redirect_uri": REDIRECT,
            "code_verifier": verifier,
        },
        client,
    )
    return _stored(body)


def refresh(client: httpx.Client | None = None) -> dict[str, Any]:
    old = _load()
    if not old.get("refresh"):
        raise NotSignedIn(f"Not signed in: run `make mcp-login ENV={get_settings().app_env}`")
    _, client_id = _config()
    body = _post(
        {"grant_type": "refresh_token", "client_id": client_id, "refresh_token": old["refresh"]},
        client,
    )
    return _stored(body, old["refresh"])


def tokens(client: httpx.Client | None = None) -> dict[str, Any]:
    """Valid tokens, renewed first when the access token is about to expire."""
    t = _load()
    if t.get("expires_at", 0) - time.time() < REFRESH_MARGIN:
        return refresh(client)
    return t


# --- the command line ------------------------------------------------------------------------


def login(open_browser: bool = True) -> None:
    verifier, challenge = pkce_pair()
    state = secrets.token_urlsafe(16)
    try:
        httpd, result = callback_server()
    except OSError as e:
        raise NotSignedIn(f"Port {PORT} is busy ({e}); free it and try again") from e
    url = authorize_url(state, challenge)
    print(f"Opening the browser to sign in. If nothing opens, visit:\n{url}", file=sys.stderr)
    if open_browser:
        threading.Thread(target=webbrowser.open, args=(url,), daemon=True).start()
    try:
        code = wait_for_code(httpd, result, state, LOGIN_TIMEOUT)
    finally:
        httpd.server_close()
    exchange(code, verifier)
    print(f"Signed in. Token saved to {token_path()} (readable only by you).", file=sys.stderr)


def logout() -> None:
    token_path().unlink(missing_ok=True)
    print(f"Signed out: removed {token_path()}", file=sys.stderr)


def main() -> None:
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    try:
        {"login": login, "logout": logout}[cmd]()
    except KeyError:
        sys.exit("Usage: python -m app.mcp.signin login|logout  (use make mcp-login / mcp-logout)")
    except NotSignedIn as e:
        sys.exit(str(e))


if __name__ == "__main__":
    main()
