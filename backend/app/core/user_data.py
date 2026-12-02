"""Per-user items in the user table (NFR-9).

Every key starts with the authenticated caller's id (`USER#<sub>`). Functions take the `User`
from `current_user`, never an id from the request, so one user cannot read another's items.
"""

import json
from typing import Any

from app.core import dynamodb
from app.core.auth import User
from app.core.config import get_settings


def _key(user: User, sk: str) -> dict[str, Any]:
    return {"PK": {"S": f"USER#{user.id}"}, "SK": {"S": sk}}


def get_item(user: User, sk: str) -> dict[str, Any] | None:
    item = (
        dynamodb.client()
        .get_item(TableName=get_settings().user_table, Key=_key(user, sk))
        .get("Item")
    )
    return json.loads(item["data"]["S"]) if item else None


def put_item(user: User, sk: str, data: dict[str, Any]) -> None:
    dynamodb.client().put_item(
        TableName=get_settings().user_table,
        Item={**_key(user, sk), "data": {"S": json.dumps(data)}},
    )
