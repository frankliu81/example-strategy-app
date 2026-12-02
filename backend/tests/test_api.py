"""Smoke tests against DynamoDB Local (`make up`, or the CI service container)."""

import pytest
from fastapi.testclient import TestClient

from app.main import app
from tests.conftest import bearer, make_token

MODULES = ["macro", "index", "sector", "stock"]


@pytest.fixture(scope="module")
def api():
    with TestClient(app) as client:  # runs the lifespan, which creates the tables
        yield client


def test_health_creates_tables(api):
    body = api.get("/api/health").json()
    assert body["status"] == "ok"
    assert body["tables"] == ["pytest-app-dev-public", "pytest-app-dev-user"]


@pytest.mark.parametrize("module", MODULES)
def test_module_summary(api, module):
    body = api.get(f"/api/{module}/summary", headers=bearer(make_token())).json()
    assert body["module"] == module
    assert len(body["series"]) > 0


def test_swagger_lists_every_module(api):
    paths = api.get("/openapi.json").json()["paths"]
    assert all(f"/api/{m}/summary" in paths for m in MODULES)
