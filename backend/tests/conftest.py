import os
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
MCP_CLIENT_ID = "pytest-mcp-client"  # the hosted MCP endpoint's own client
os.environ["COGNITO_MCP_CLIENT_ID"] = MCP_CLIENT_ID

KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)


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
