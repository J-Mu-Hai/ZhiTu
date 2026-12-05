"""Growth-space archive, restore and protected deletion."""

from backend.tests.test_v1_api import ACCOUNT, ORIGIN, reset_registration_throttle  # noqa: F401


async def register(app_client, email: str) -> dict[str, str]:
    response = await app_client.post(
        "/api/v1/auth/register", json={**ACCOUNT, "email": email}, headers=ORIGIN,
    )
    assert response.status_code == 201, response.text
    return {**ORIGIN, "X-CSRF-Token": response.json()["data"]["csrf_token"]}


async def create_space(app_client, headers, key: str, name: str = "空间") -> dict:
    response = await app_client.post(
        "/api/v1/workspaces", json={"name": name, "description": "简介"},
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()["data"]


async def add_node(app_client, headers, canvas_id: str, key: str) -> None:
    canvas = await app_client.get(f"/api/v1/canvases/{canvas_id}")
    response = await app_client.post(
        f"/api/v1/canvases/{canvas_id}/nodes", json={"title": "节点"},
        headers={**headers, "Idempotency-Key": key, "If-Match": canvas.headers["ETag"]},
    )
    assert response.status_code == 201, response.text


def names(response) -> set[str]:
    return {item["name"] for item in response.json()["data"]["items"]}


async def test_space_edit_archive_restore_and_empty_delete(app_client):
    headers = await register(app_client, "space-owner@example.com")
    space = await create_space(app_client, headers, "space-one", "原始空间")
    assert space["status"] == "active"
    assert space["archived_at"] is None
    space_id = space["id"]
    path = f"/api/v1/workspaces/{space_id}"
    assert names(await app_client.get("/api/v1/workspaces")) == {"原始空间"}

    edited = await app_client.patch(
        path, json={"name": "改名空间", "description": "新简介"},
        headers={**headers, "If-Match": '"1"'},
    )
    assert edited.status_code == 200, edited.text
    assert edited.headers["ETag"] == '"2"'
    assert edited.json()["data"]["name"] == "改名空间"
    assert edited.json()["data"]["description"] == "新简介"

    archived = await app_client.patch(
        path, json={"status": "archived"}, headers={**headers, "If-Match": '"2"'},
    )
    assert archived.status_code == 200
    assert archived.json()["data"]["status"] == "archived"
    assert archived.json()["data"]["archived_at"] is not None
    assert names(await app_client.get("/api/v1/workspaces")) == set()
    assert names(await app_client.get("/api/v1/workspaces", params={"status": "archived"})) == {"改名空间"}
    assert names(await app_client.get("/api/v1/workspaces", params={"status": "all"})) == {"改名空间"}
    assert (await app_client.get(path)).status_code == 200

    restored = await app_client.patch(
        path, json={"status": "active"}, headers={**headers, "If-Match": '"3"'},
    )
    assert restored.status_code == 200
    assert restored.json()["data"]["status"] == "active"
    assert restored.json()["data"]["archived_at"] is None
    assert names(await app_client.get("/api/v1/workspaces", params={"status": "archived"})) == set()

    stale = await app_client.patch(
        path, json={"name": "旧版本"}, headers={**headers, "If-Match": '"1"'},
    )
    assert stale.status_code == 412
    invalid_name = await app_client.patch(
        path, json={"name": None}, headers={**headers, "If-Match": '"4"'},
    )
    assert invalid_name.status_code == 422

    deleted = await app_client.delete(path, headers={**headers, "If-Match": '"4"'})
    assert deleted.status_code == 204
    assert (await app_client.get(path)).status_code == 404


async def test_non_empty_space_cannot_be_deleted_and_cross_user_is_hidden(app_client):
    headers = await register(app_client, "space-protect@example.com")
    space = await create_space(app_client, headers, "space-protected", "有内容空间")
    await add_node(app_client, headers, space["root_canvas_id"], "node-one")
    path = f"/api/v1/workspaces/{space['id']}"
    blocked = await app_client.delete(path, headers={**headers, "If-Match": '"1"'})
    assert blocked.status_code == 409
    assert blocked.json()["error"]["code"] == "WORKSPACE_NOT_EMPTY"
    stale = await app_client.delete(path, headers={**headers, "If-Match": '"9"'})
    assert stale.status_code == 412

    other_headers = await register(app_client, "space-other@example.com")
    assert (await app_client.get(path)).status_code == 404
    assert (await app_client.patch(
        path, json={"name": "越权"}, headers={**other_headers, "If-Match": '"1"'},
    )).status_code == 404
    assert (await app_client.delete(path, headers={**other_headers, "If-Match": '"1"'})).status_code == 404
