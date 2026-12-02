"""User A cannot read user B's items (app shell AC 8, NFR-3). Runs against DynamoDB Local."""

import uuid

import pytest
from fastapi.testclient import TestClient

from app.main import app
from tests.conftest import bearer, make_token


@pytest.fixture(scope="module")
def api():
    with TestClient(app) as client:
        yield client


def test_each_user_sees_only_their_own_preferences(api):
    run = uuid.uuid4().hex  # fresh users each run; DynamoDB Local keeps data between runs
    alice = bearer(make_token(sub=f"alice-{run}"))
    bob = bearer(make_token(sub=f"bob-{run}"))

    api.put("/api/me/preferences", json={"display_name": "Alice"}, headers=alice)
    assert api.get("/api/me/preferences", headers=bob).json() == {"display_name": None}

    api.put("/api/me/preferences", json={"display_name": "Bob"}, headers=bob)
    assert api.get("/api/me/preferences", headers=alice).json() == {"display_name": "Alice"}
    assert api.get("/api/me/preferences", headers=bob).json() == {"display_name": "Bob"}
