#!/usr/bin/env python3
"""Copy deployed stack outputs into .env.<env> so the API and UI use the real user pool.

Usage: scripts/cdk-outputs-to-env.py [env]    (default: dev; run by `make infra-deploy`)
Only non-secret values (issuer, client id, sign-in domain). Existing keys are replaced.
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
env = sys.argv[1] if len(sys.argv) > 1 else "dev"
outputs = json.loads((ROOT / "data" / env / "cdk-outputs.json").read_text())
auth = next(v for k, v in outputs.items() if k.endswith(f"-{env}-auth"))
values = {
    "COGNITO_ISSUER": auth["Issuer"],
    "COGNITO_CLIENT_ID": auth["UserPoolClientId"],
    "COGNITO_DOMAIN": auth["CognitoDomain"],
}
if "McpClientId" in auth:  # the hosted MCP server's client (its secret is never written here)
    values["COGNITO_MCP_CLIENT_ID"] = auth["McpClientId"]

web = next((v for k, v in outputs.items() if k.endswith(f"-{env}-web")), None)
if web:
    values["WEB_URL"] = web["WebUrl"]

env_file = ROOT / f".env.{env}"
lines = env_file.read_text().splitlines() if env_file.exists() else []
lines = [line for line in lines if line.split("=", 1)[0] not in values]
lines += [f"{key}={value}" for key, value in values.items()]
env_file.write_text("\n".join(lines) + "\n")
print(f"Updated {env_file.name}: {', '.join(values)}")
