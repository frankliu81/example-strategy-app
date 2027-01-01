"""Where a request's time goes (docs/architecture/performance.md): one log line per request.

Wrap work in `part("name")`; the line gives each part's total milliseconds and call count. Parts
nest and overlap, so they don't add up to the total. `cpu_ms` against `ms` separates computing
from waiting (on the database, or on Lambda's share of a CPU).
"""

import logging
import time
from collections.abc import Iterator
from contextlib import contextmanager
from contextvars import ContextVar

log = logging.getLogger(__name__)
log.setLevel(logging.INFO)  # Lambda's root logger drops INFO otherwise

_parts: ContextVar[dict[str, list[float]] | None] = ContextVar("perf_parts", default=None)


def add(name: str, seconds: float) -> None:
    parts = _parts.get()
    if parts is not None:  # None outside a request (jobs, MCP tools called directly)
        total = parts.setdefault(name, [0.0, 0])
        total[0] += seconds * 1000
        total[1] += 1


@contextmanager
def part(name: str) -> Iterator[None]:
    """Time a block; also works as a function decorator."""
    start = time.perf_counter()
    try:
        yield
    finally:
        add(name, time.perf_counter() - start)


@contextmanager
def request() -> Iterator[dict[str, str]]:
    """Collects parts for one request; the caller fills in `route` and `status` for the line."""
    parts: dict[str, list[float]] = {}
    token = _parts.set(parts)
    info = {"route": "unmatched", "status": "error"}
    start, cpu = time.perf_counter(), time.process_time()
    try:
        yield info
    finally:
        _parts.reset(token)
        slowest = sorted(parts.items(), key=lambda p: -p[1][0])
        log.info(
            "perf route=%s status=%s ms=%.0f cpu_ms=%.0f %s",
            info["route"],
            info["status"],
            (time.perf_counter() - start) * 1000,
            (time.process_time() - cpu) * 1000,
            " ".join(f"{name}={ms:.0f}/{count:.0f}" for name, (ms, count) in slowest),
        )
