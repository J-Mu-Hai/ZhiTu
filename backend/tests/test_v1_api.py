"""Versioned browser session and response contract tests."""

import pytest

from backend.api.dependencies.web_session import SESSION_COOKIE
from backend.api.routes.web_auth import REGISTER_THROTTLE
from backend.core.config import settings
from scripts.generate_v1_types import OUTPUT, render_types

ORIGIN = {"Origin": "http://localhost:5173"}
ACCOUNT = {
    "email": "web-v1@example.com",
    "password": "ValidPass9!",
    "display_name": "知途用户",
}


@pytest.fixture(autouse=True)
def reset_registration_throttle():
    REGISTER_THROTTLE.clear_all()
    yield
    REGISTER_THROTTLE.clear_all()


async def test_browser_login_logout_and_token_channel_separation(app_client, make_account):
    legacy = await make_account()
    response = await app_client.post("/api/v1/auth/register", json=ACCOUNT, headers=ORIGIN)
    assert response.status_code == 201, response.text
    session = response.json()["data"]
    cookie = response.cookies[SESSION_COOKIE]
    assert cookie not in response.text
    assert "httponly" in response.headers["Set-Cookie"].lower()
    assert "path=/api/v1" in response.headers["Set-Cookie"].lower()
    assert response.headers["Cache-Control"] == "no-store"
    assert (await app_client.get("/api/v1/me")).json() == {"data": session["user"]}
    assert (await app_client.get("/api/v1/auth/csrf")).json() == {
        "data": {"csrf_token": session["csrf_token"]},
    }
    legacy_token_in_cookie = await app_client.get(
        "/api/v1/me", headers={"Cookie": f"{SESSION_COOKIE}={legacy.token}"},
    )
    assert legacy_token_in_cookie.status_code == 401
    cookie_as_bearer = await app_client.get(
        "/api/users/me", headers={"Authorization": f"Bearer {cookie}"},
    )
    assert cookie_as_bearer.status_code == 401
    assert (await app_client.post("/api/v1/auth/logout", headers=ORIGIN)).status_code == 403
    assert (await app_client.get("/api/v1/me")).status_code == 200

    response = await app_client.post(
        "/api/v1/auth/logout", headers={**ORIGIN, "X-CSRF-Token": session["csrf_token"]},
    )
    assert response.status_code == 204
    assert not response.content
    assert (await app_client.get("/api/v1/me")).status_code == 401
    replay = await app_client.get("/api/v1/me", headers={"Cookie": f"{SESSION_COOKIE}={cookie}"})
    assert replay.status_code == 401
    assert (await app_client.get("/api/users/me", headers=legacy.headers)).status_code == 200

    credentials = {key: ACCOUNT[key] for key in ("email", "password")}
    login = await app_client.post("/api/v1/auth/login", headers=ORIGIN, json=credentials)
    assert login.status_code == 200
    assert login.json()["data"]["user"] == session["user"]


async def test_versioned_errors_and_origin_validation(app_client):
    anonymous = await app_client.get("/api/v1/me")
    assert anonymous.status_code == 401
    assert anonymous.json()["error"]["request_id"] == anonymous.headers["X-Request-ID"]
    for origin in ({}, {"Origin": "https://unrelated.example"}):
        denied = await app_client.post("/api/v1/auth/register", json=ACCOUNT, headers=origin)
        assert denied.status_code == 403
        assert denied.json()["error"]["code"] == "BROWSER_REQUEST_FORBIDDEN"
    invalid = await app_client.post(
        "/api/v1/auth/register", json={**ACCOUNT, "user_id": "forged"}, headers=ORIGIN,
    )
    assert invalid.status_code == 422
    assert invalid.json()["error"]["code"] == "REQUEST_INVALID"
    assert invalid.json()["error"]["request_id"] == invalid.headers["X-Request-ID"]
    missing = await app_client.get("/api/v1/missing")
    assert missing.status_code == 404
    assert missing.json()["error"]["request_id"] == missing.headers["X-Request-ID"]


async def test_production_cookie_requires_secure_transport(app_client, monkeypatch):
    monkeypatch.setattr(settings, "app_env", "production")
    monkeypatch.setattr(settings, "v1_web_origins", "https://zhitu.example")
    response = await app_client.post(
        "/api/v1/auth/register", json=ACCOUNT, headers={"Origin": "https://zhitu.example"},
    )
    assert response.status_code == 201
    assert "; secure" in response.headers["Set-Cookie"].lower()


async def test_v1_openapi_and_generated_types_match(app_client):
    response = await app_client.get("/api/v1/openapi.json")
    assert response.status_code == 200
    schema = response.json()
    assert schema["servers"][0]["url"] == "/api/v1"
    assert schema["paths"]["/me"]["get"]["security"] == [{"APIKeyCookie": []}]
    assert schema["components"]["securitySchemes"]["APIKeyCookie"]["name"] == SESSION_COOKIE
    assert OUTPUT.read_text(encoding="utf-8") == render_types()


async def test_profile_and_settings_persist_and_are_account_scoped(app_client):
    response = await app_client.post("/api/v1/auth/register", json=ACCOUNT, headers=ORIGIN)
    session = response.json()["data"]
    headers = {**ORIGIN, "X-CSRF-Token": session["csrf_token"]}
    defaults = (await app_client.get("/api/v1/me/settings")).json()["data"]
    assert defaults["default_home_view"] == "day"
    assert defaults["theme_color"] == "default"
    forbidden = await app_client.patch(
        "/api/v1/me/settings", json={"timezone": "UTC"}, headers=ORIGIN,
    )
    assert forbidden.status_code == 403
    invalid = await app_client.patch(
        "/api/v1/me/settings", json={"timezone": "Unknown/Timezone"}, headers=headers,
    )
    assert invalid.status_code == 422
    invalid_theme = await app_client.patch(
        "/api/v1/me/settings", json={"theme_color": "unrecognized"}, headers=headers,
    )
    assert invalid_theme.status_code == 422
    injected = await app_client.patch(
        "/api/v1/me", json={"display_name": "新名字", "user_id": "someone-else"}, headers=headers,
    )
    assert injected.status_code == 422
    changed = await app_client.patch(
        "/api/v1/me", json={"display_name": "  新名字  "}, headers=headers,
    )
    assert changed.json()["data"]["display_name"] == "新名字"
    preferences = {
        "timezone": "UTC", "default_home_view": "week", "primary_nav_collapsed": True,
        "theme_color": "moss",
        "secondary_nav_collapsed": {"diary": True},
    }
    saved = await app_client.patch("/api/v1/me/settings", json=preferences, headers=headers)
    assert saved.json()["data"] == preferences
    saved = await app_client.patch(
        "/api/v1/me/settings", json={"secondary_nav_collapsed": {"chat": True}}, headers=headers,
    )
    preferences["secondary_nav_collapsed"]["chat"] = True
    assert saved.json()["data"] == preferences
    await app_client.post("/api/v1/auth/logout", headers=headers)
    other = await app_client.post(
        "/api/v1/auth/register", json={**ACCOUNT, "email": "second-web@example.com"}, headers=ORIGIN,
    )
    assert other.status_code == 201
    assert (await app_client.get("/api/v1/me/settings")).json()["data"] == defaults
    credentials = {key: ACCOUNT[key] for key in ("email", "password")}
    assert (await app_client.post("/api/v1/auth/login", json=credentials, headers=ORIGIN)).status_code == 200
    assert (await app_client.get("/api/v1/me/settings")).json()["data"] == preferences
