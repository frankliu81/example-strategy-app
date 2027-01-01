"""Shared DynamoDB client and table bootstrap. Only this layer knows table names (backend.md)."""

import os
import time
from functools import lru_cache
from typing import Any

import boto3

from app.core import perf
from app.core.config import get_settings


@lru_cache
def client() -> Any:
    settings = get_settings()
    if settings.dynamodb_url:
        # DynamoDB Local accepts any credentials; on AWS the Lambda role provides real ones.
        os.environ.setdefault("AWS_ACCESS_KEY_ID", "local")
        os.environ.setdefault("AWS_SECRET_ACCESS_KEY", "local")
    made = boto3.client(
        "dynamodb", endpoint_url=settings.dynamodb_url, region_name=settings.aws_region
    )
    made.meta.events.register("before-call.dynamodb", _started)
    made.meta.events.register("after-call.dynamodb", _finished)
    return made


def _started(context: dict, **_: Any) -> None:
    context["started"] = time.perf_counter()


def _finished(context: dict, **_: Any) -> None:
    perf.add("dynamodb", time.perf_counter() - context["started"])


def table_names() -> list[str]:
    settings = get_settings()
    return [settings.public_table, settings.user_table]


def ensure_tables() -> None:
    """Create the public and user tables (PK/SK, on-demand) if they don't exist yet."""
    existing = set(client().list_tables()["TableNames"])
    for name in table_names():
        if name in existing:
            continue
        client().create_table(
            TableName=name,
            AttributeDefinitions=[
                {"AttributeName": "PK", "AttributeType": "S"},
                {"AttributeName": "SK", "AttributeType": "S"},
            ],
            KeySchema=[
                {"AttributeName": "PK", "KeyType": "HASH"},
                {"AttributeName": "SK", "KeyType": "RANGE"},
            ],
            BillingMode="PAY_PER_REQUEST",
        )
        # Real DynamoDB (and the AWS emulator) take a moment to go ACTIVE; DynamoDB Local doesn't.
        client().get_waiter("table_exists").wait(TableName=name)
