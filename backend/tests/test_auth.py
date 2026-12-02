"""Security boundary: only valid Cognito access tokens for this app get through (AC 6, AC 8)."""

import time

import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient

from app.main import app
from tests.conftest import bearer, make_token

OTHER_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)


@pytest.fixture(scope="module")
def api():
    with TestClient(app) as client:
        yield client


@pytest.mark.parametrize("module", ["macro", "index", "sector"])
def test_public_modules_work_logged_out(api, module):
    assert api.get(f"/api/{module}/summary").status_code == 200


@pytest.mark.parametrize("path", ["/api/stock/summary", "/api/me"])
def test_private_endpoints_require_login(api, path):
    assert api.get(path).status_code == 401


def test_valid_token_opens_private_endpoints(api):
    headers = bearer(make_token(sub="user-a"))
    assert api.get("/api/stock/summary", headers=headers).status_code == 200
    assert api.get("/api/me", headers=headers).json() == {"user_id": "user-a"}


@pytest.mark.parametrize(
    "token",
    [
        pytest.param(make_token(key=OTHER_KEY), id="signed-by-someone-else"),
        pytest.param(make_token(client_id="another-app"), id="other-app-client"),
        pytest.param(make_token(token_use="id"), id="id-token-not-access-token"),
        pytest.param(make_token(iss="https://evil.example.com"), id="wrong-issuer"),
        pytest.param(make_token(exp=int(time.time()) - 60), id="expired"),
        pytest.param("not-a-jwt", id="garbage"),
    ],
)
def test_rejects_bad_tokens(api, token):
    assert api.get("/api/me", headers=bearer(token)).status_code == 401
