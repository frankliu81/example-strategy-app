"""The per-request timing line (docs/architecture/performance.md, P1)."""

import logging

from fastapi.testclient import TestClient

from app.core import perf
from app.main import app


def test_one_line_per_request_with_the_route_template_and_parts(caplog):
    with caplog.at_level(logging.INFO, logger=perf.__name__), TestClient(app) as client:
        client.get("/api/health")
        client.get("/api/no-such-thing/SECRET")
    lines = [r.getMessage() for r in caplog.records if r.name == perf.__name__]
    assert "route=GET /api/health status=200" in lines[0]
    assert "dynamodb=" in lines[0] and "cpu_ms=" in lines[0]
    assert "route=GET unmatched status=404" in lines[1] and "SECRET" not in lines[1]


def test_parts_outside_a_request_are_ignored():
    with perf.part("outside"):
        pass
    assert perf._parts.get() is None
