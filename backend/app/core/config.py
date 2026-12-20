"""Settings from the environment and `.env.<APP_ENV>` at the repo root (TC-011, TC-017).

Every resource name derives from APP_ID and APP_ENV: `<APP_ID>-<APP_ENV>-<suffix>`.
"""

import os
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[3]
ENV_FILE = REPO_ROOT / f".env.{os.environ.get('APP_ENV', 'dev')}"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ENV_FILE, extra="ignore")

    app_id: str = "example-strategy-app"
    app_env: Literal["dev", "prod"] = "dev"
    aws_region: str = "us-east-1"
    # Unset → DynamoDB Local on this machine. Docker Compose points it at the container.
    dynamodb_endpoint: str | None = None
    dynamodb_port: int = 8011
    # From the deployed auth stack (make infra-deploy writes them to .env.<env>).
    cognito_issuer: str | None = None
    cognito_client_id: str | None = None
    # The hosted MCP endpoint accepts access tokens from this client only (never the web client's).
    cognito_mcp_client_id: str | None = None
    # The hosted sign-in domain (the local MCP server signs in here) and the deployed site
    # (its /api reaches the API; the MCP server calls it).
    cognito_domain: str | None = None
    web_url: str | None = None
    # Set on AWS: CloudFront sends it on every API request, so the Lambda's own URL is useless
    # on its own. Unset locally.
    origin_secret: str | None = None

    def resource_name(self, suffix: str) -> str:
        return f"{self.app_id}-{self.app_env}-{suffix}"

    @property
    def public_table(self) -> str:
        return self.resource_name("public")

    @property
    def user_table(self) -> str:
        return self.resource_name("user")

    @property
    def dynamodb_url(self) -> str | None:
        """DynamoDB Local locally; None on AWS (Lambda), meaning the real service."""
        if self.dynamodb_endpoint:
            return self.dynamodb_endpoint
        return None if on_lambda() else f"http://localhost:{self.dynamodb_port}"


def on_lambda() -> bool:
    return "AWS_LAMBDA_FUNCTION_NAME" in os.environ


@lru_cache
def get_settings() -> Settings:
    return Settings()
