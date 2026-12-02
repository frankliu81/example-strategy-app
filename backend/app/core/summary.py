"""Placeholder summary every module returns until it has real content (app shell, AC 3)."""

from datetime import date, timedelta

from pydantic import BaseModel


class Point(BaseModel):
    x: str
    y: float


class ModuleSummary(BaseModel):
    module: str
    title: str
    headline: str
    series: list[Point]


def placeholder_summary(module: str, title: str) -> ModuleSummary:
    start = date(2026, 1, 5)
    series = [
        Point(x=(start + timedelta(days=i)).isoformat(), y=100 + (i % 5) * 2 - i * 0.5)
        for i in range(10)
    ]
    return ModuleSummary(
        module=module, title=title, headline=f"{title}: placeholder data", series=series
    )
