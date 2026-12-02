from fastapi import APIRouter
from pydantic import BaseModel

from app.core import user_data
from app.core.auth import CurrentUser

router = APIRouter(prefix="/api/me", tags=["me"])


class Me(BaseModel):
    user_id: str


class Preferences(BaseModel):
    display_name: str | None = None


@router.get("")
def me(user: CurrentUser) -> Me:
    return Me(user_id=user.id)


@router.get("/preferences")
def get_preferences(user: CurrentUser) -> Preferences:
    return Preferences(**(user_data.get_item(user, "PROFILE") or {}))


@router.put("/preferences")
def put_preferences(preferences: Preferences, user: CurrentUser) -> Preferences:
    user_data.put_item(user, "PROFILE", preferences.model_dump())
    return preferences
