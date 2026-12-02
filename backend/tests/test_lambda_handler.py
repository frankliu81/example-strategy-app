"""The Lambda adapter serves the same app (app-deploy-aws AC3)."""

import json
from typing import Any

from app.lambda_handler import handler

NO_CONTEXT: Any = None  # Mangum doesn't use the Lambda context here


def function_url_event(path: str) -> dict:
    """A minimal Lambda Function URL (HTTP API v2) event."""
    return {
        "version": "2.0",
        "routeKey": "$default",
        "rawPath": path,
        "rawQueryString": "",
        "headers": {"host": "example.lambda-url.us-west-2.on.aws"},
        "requestContext": {
            "http": {
                "method": "GET",
                "path": path,
                "sourceIp": "127.0.0.1",
                "protocol": "HTTP/1.1",
            },
            "domainName": "example.lambda-url.us-west-2.on.aws",
            "stage": "$default",
        },
        "isBase64Encoded": False,
    }


def test_public_endpoint_through_lambda():
    res = handler(function_url_event("/api/macro/summary"), NO_CONTEXT)
    assert res["statusCode"] == 200
    assert json.loads(res["body"])["module"] == "macro"


def test_private_endpoint_through_lambda_requires_login():
    assert handler(function_url_event("/api/stock/summary"), NO_CONTEXT)["statusCode"] == 401
