"""AWS Lambda entry point (app-deploy-aws AC3): the same FastAPI app behind a Function URL.

Login settings come from SSM Parameter Store (written by the auth stack), read once per cold
start, so the API stack doesn't depend on the auth stack.
"""

import os

import boto3
from mangum import Mangum


def _load_ssm_settings() -> None:
    prefix = os.environ.get("SSM_PREFIX")  # e.g. /[APP_ID]/prod/
    if not prefix:
        return
    names = {
        "COGNITO_ISSUER": "cognito-issuer",
        "COGNITO_CLIENT_ID": "cognito-client-id",
        "COGNITO_MCP_CLIENT_ID": "cognito-mcp-client-id",  # the hosted MCP endpoint's client
        "WEB_URL": "web-url",  # the site's address: the MCP endpoint's resource identifier
    }
    ssm = boto3.client("ssm")
    found = ssm.get_parameters(Names=[prefix + n for n in names.values()])["Parameters"]
    values = {p["Name"].removeprefix(prefix): p["Value"] for p in found}
    for env_key, param in names.items():
        if param in values:
            os.environ.setdefault(env_key, values[param])


_load_ssm_settings()

from app.main import app  # noqa: E402  (settings must be in the environment first)

# Tables are created by CDK on AWS, so the app's startup (table bootstrap) is skipped.
handler = Mangum(app, lifespan="off")
