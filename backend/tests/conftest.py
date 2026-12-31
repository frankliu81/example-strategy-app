import os
import socket
import time

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa

# Own table names so tests never touch dev or prod data (set before the app is imported).
os.environ["APP_ID"] = "pytest-app"
os.environ["APP_ENV"] = "dev"
# .env.[env] may hold a deployed stack's CloudFront secret; tests call the app directly.
os.environ["ORIGIN_SECRET"] = ""
# A fake Cognito pool; tokens are signed with a local key instead of Cognito's.
ISSUER = "https://cognito-idp.us-west-2.amazonaws.com/us-west-2_pytest"
CLIENT_ID = "pytest-client"
os.environ["COGNITO_ISSUER"] = ISSUER
os.environ["COGNITO_CLIENT_ID"] = CLIENT_ID

# Tests run offline (test-guardrails.md): any connection other than this machine (DynamoDB
# Local, the dev servers) fails at once instead of waiting on a real server. A test that needs a
# source gets a fake for it.
_LOCAL = {"localhost", "127.0.0.1", "::1"}
_connect = socket.socket.connect


def _local_only(self, address):
    host = address[0] if isinstance(address, tuple) else None
    if host is not None and host not in _LOCAL:
        raise RuntimeError(f"tests run offline: blocked a connection to {host}")
    return _connect(self, address)


socket.socket.connect = _local_only  # type: ignore[method-assign]

KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)


@pytest.fixture(scope="session", autouse=True)
def fresh_tables():
    """Start each run with empty test tables in DynamoDB Local, so rows left by earlier runs can't
    pile up, slow the suite or let a test pass on rows it didn't write.
    Only the pytest-app tables, only on a local endpoint; skipped when DynamoDB Local isn't up."""
    from app.core import dynamodb
    from app.core.config import get_settings

    settings = get_settings()
    url = settings.dynamodb_url or ""
    if settings.app_id != "pytest-app" or not any(h in url for h in ("localhost", "127.0.0.1")):
        yield
        return
    try:
        existing = set(dynamodb.client().list_tables()["TableNames"])
    except Exception:  # DynamoDB Local not running: tests that need it fail on their own
        yield
        return
    for name in dynamodb.table_names():
        if name in existing:
            dynamodb.client().delete_table(TableName=name)
    dynamodb.ensure_tables()
    yield


@pytest.fixture(autouse=True)
def local_signing_key(monkeypatch):
    from app.core import auth

    monkeypatch.setattr(auth, "signing_key", lambda token, issuer: KEY.public_key())


def make_token(key=KEY, **claims) -> str:
    """A Cognito-style access token; override any claim to make it invalid."""
    base = {
        "sub": "user-a",
        "iss": ISSUER,
        "client_id": CLIENT_ID,
        "token_use": "access",
        "exp": int(time.time()) + 300,
    }
    return jwt.encode({**base, **claims}, key, algorithm="RS256")


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}
