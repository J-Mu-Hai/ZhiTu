from backend.tests.test_v1_api import ACCOUNT, ORIGIN, reset_registration_throttle  # noqa: F401


async def test_diary_crud_paging_conflicts_and_ownership(app_client):
    register = await app_client.post("/api/v1/auth/register", json=ACCOUNT, headers=ORIGIN)
    headers = {**ORIGIN, "X-CSRF-Token": register.json()["data"]["csrf_token"]}
    content = {"title": "日记", "content": "## 标题", "diary_date": "2026-12-03"}
    first = await app_client.post("/api/v1/diaries", json=content, headers={**headers, "Idempotency-Key": "first"})
    assert first.status_code == 201, first.text
    same = await app_client.post("/api/v1/diaries", json=content, headers={**headers, "Idempotency-Key": "first"})
    assert same.json() == first.json()
    untitled = {key: value for key, value in content.items() if key != "title"}
    second = await app_client.post("/api/v1/diaries", json=untitled, headers={**headers, "Idempotency-Key": "second"})
    assert second.status_code == 201
    assert second.json()["data"]["title"] == ""
    page = (await app_client.get("/api/v1/diaries", params={"limit": 1})).json()["data"]
    next_page = (await app_client.get("/api/v1/diaries", params={"cursor": page["next_cursor"]})).json()["data"]
    assert len(next_page["items"]) == 1 and next_page["items"][0]["id"] != page["items"][0]["id"]
    path = f"/api/v1/diaries/{first.json()['data']['id']}"
    assert (await app_client.patch(path, json={"title": "更新"}, headers=headers)).status_code == 428
    updated = await app_client.patch(
        path, json={"title": "更新"}, headers={**headers, "If-Match": first.headers["ETag"]},
    )
    assert updated.status_code == 200 and updated.json()["data"]["revision"] == 2
    assert (await app_client.delete(path, headers={**headers, "If-Match": first.headers["ETag"]})).status_code == 412
    cleared = await app_client.patch(
        path, json={"title": "  "}, headers={**headers, "If-Match": updated.headers["ETag"]},
    )
    assert cleared.status_code == 200 and cleared.json()["data"]["title"] == ""
    other = await app_client.post(
        "/api/v1/auth/register", json={**ACCOUNT, "email": "diary-other@example.com"}, headers=ORIGIN,
    )
    assert other.status_code == 201
    assert (await app_client.get(path)).status_code == 404
    credentials = {key: ACCOUNT[key] for key in ("email", "password")}
    login = await app_client.post("/api/v1/auth/login", json=credentials, headers=ORIGIN)
    assert (await app_client.delete(path, headers={
        **ORIGIN, "X-CSRF-Token": login.json()["data"]["csrf_token"], "If-Match": cleared.headers["ETag"],
    })).status_code == 204
