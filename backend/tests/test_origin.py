"""Only through CloudFront: on AWS the API refuses requests without the origin secret."""

import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import ORIGIN_HEADER, app


@pytest.fixture
def origin_secret(monkeypatch):
    monkeypatch.setenv("ORIGIN_SECRET", "s3cret")
    get_settings.cache_clear()
    yield "s3cret"
    get_settings.cache_clear()


def test_without_the_cloudfront_header_requests_are_refused(origin_secret):
    with TestClient(app) as api:
        assert api.get("/api/health").status_code == 403
        assert api.get("/api/health", headers={ORIGIN_HEADER: "wrong"}).status_code == 403
        assert api.get("/api/health", headers={ORIGIN_HEADER: origin_secret}).status_code == 200


def test_without_a_secret_locally_requests_pass():
    with TestClient(app) as api:
        assert api.get("/api/health").status_code == 200
