"""Who is calling: verifies Cognito access tokens (NFR-3).

Private endpoints depend on `current_user`.
"""

from dataclasses import dataclass
from functools import lru_cache
from typing import Annotated, Any

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import get_settings

bearer = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class User:
    id: str  # Cognito `sub`; the only key private data is stored under


@lru_cache
def _jwks(issuer: str) -> jwt.PyJWKClient:
    return jwt.PyJWKClient(f"{issuer}/.well-known/jwks.json")


def signing_key(token: str, issuer: str) -> Any:
    """Cognito's public key for this token (cached). Replaced in tests."""
    return _jwks(issuer).get_signing_key_from_jwt(token).key


def verify_access_token(token: str, issuer: str, client_id: str) -> User:
    claims = jwt.decode(
        token,
        signing_key(token, issuer),
        algorithms=["RS256"],
        issuer=issuer,
        options={"require": ["exp", "iss", "sub", "token_use", "client_id"], "verify_aud": False},
    )
    # Cognito access tokens carry client_id instead of aud; ID tokens must not be accepted.
    if claims["token_use"] != "access" or claims["client_id"] != client_id:
        raise jwt.InvalidTokenError("not an access token for this app")
    return User(id=claims["sub"])


def verify_mcp_token(token: str, issuer: str, mcp_client_id: str, resource: str | None) -> User:
    """A Cognito access token issued to the hosted MCP client (and to no other client).

    The web client's tokens are refused here and this client's tokens are refused by
    `verify_access_token`, so neither can be used on the other's door. A token that names an
    audience (RFC 8707 `resource`) must name this endpoint.
    """
    claims = jwt.decode(
        token,
        signing_key(token, issuer),
        algorithms=["RS256"],
        issuer=issuer,
        options={"require": ["exp", "iss", "sub", "token_use", "client_id"], "verify_aud": False},
    )
    if claims["token_use"] != "access" or claims["client_id"] != mcp_client_id:
        raise jwt.InvalidTokenError("not an access token for the MCP client")
    if "openid" not in str(claims.get("scope", "")).split():
        raise jwt.InvalidTokenError("the token has no openid scope")
    aud = claims.get("aud")
    audiences = [aud] if isinstance(aud, str) else list(aud or [])
    if audiences and resource is not None and resource not in audiences:
        raise jwt.InvalidTokenError("the token is for another resource")
    return User(id=claims["sub"])


def current_user(
    creds: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> User:
    unauthorized = HTTPException(
        status.HTTP_401_UNAUTHORIZED, "Login required", headers={"WWW-Authenticate": "Bearer"}
    )
    if creds is None:
        raise unauthorized
    settings = get_settings()
    if not (settings.cognito_issuer and settings.cognito_client_id):
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Login is not configured")
    try:
        return verify_access_token(
            creds.credentials, settings.cognito_issuer, settings.cognito_client_id
        )
    except jwt.PyJWTError as e:
        raise unauthorized from e


CurrentUser = Annotated[User, Depends(current_user)]
