from app.core.config import Settings


def test_resource_names_derive_from_app_id_and_env():
    s = Settings(app_id="my-new-app", app_env="prod")
    assert s.public_table == "my-new-app-prod-public"
    assert s.user_table == "my-new-app-prod-user"
