"""Manual v1 conversations: scope, archive, retry de-duplication, zero model output."""

from backend.tests.test_v1_api import ACCOUNT, ORIGIN, reset_registration_throttle  # noqa: F401


async def register(app_client, email: str) -> dict[str, str]:
    response = await app_client.post(
        "/api/v1/auth/register", json={**ACCOUNT, "email": email}, headers=ORIGIN,
    )
    assert response.status_code == 201, response.text
    return {**ORIGIN, "X-CSRF-Token": response.json()["data"]["csrf_token"]}


async def create_space(app_client, headers, key: str, name: str) -> str:
    response = await app_client.post(
        "/api/v1/workspaces", json={"name": name},
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()["data"]["id"]


async def create_conversation(app_client, headers, **body) -> dict:
    response = await app_client.post(
        "/api/v1/conversations", json={"scope": "global", **body}, headers=headers,
    )
    assert response.status_code == 201, response.text
    return response.json()["data"]


async def send(app_client, headers, conversation_id: str, content: str, client_id: str):
    return await app_client.post(
        f"/api/v1/conversations/{conversation_id}/messages",
        json={"content": content, "client_message_id": client_id}, headers=headers,
    )


async def test_global_messages_are_user_only_and_retry_safe(app_client):
    headers = await register(app_client, "chat-global@example.com")
    conversation = await create_conversation(app_client, headers)
    assert conversation["scope"] == "global"
    assert conversation["workspace_id"] is None
    assert conversation["title"] == "新对话"
    conversation_id = conversation["id"]

    first = await send(app_client, headers, conversation_id, "第一条用户消息", "client-1")
    assert first.status_code == 201, first.text
    message = first.json()["data"]
    assert message["role"] == "user"
    assert message["sequence"] == 1
    assert message["client_message_id"] == "client-1"

    replay = await send(app_client, headers, conversation_id, "第一条用户消息", "client-1")
    assert replay.status_code == 200
    assert replay.json()["data"]["id"] == message["id"]

    second = await send(app_client, headers, conversation_id, "第二条用户消息", "client-2")
    assert second.status_code == 201
    assert second.json()["data"]["sequence"] == 2

    listed = await app_client.get(f"/api/v1/conversations/{conversation_id}/messages")
    assert listed.status_code == 200
    items = listed.json()["data"]["items"]
    assert [(item["sequence"], item["role"], item["content"]) for item in items] == [
        (1, "user", "第一条用户消息"),
        (2, "user", "第二条用户消息"),
    ]
    assert all(item["role"] == "user" for item in items)
    # No assistant output is ever fabricated in V0.1.
    assert len(items) == 2

    page_one = await app_client.get(
        f"/api/v1/conversations/{conversation_id}/messages", params={"limit": 1},
    )
    assert page_one.json()["data"]["next_cursor"] == "1"
    page_two = await app_client.get(
        f"/api/v1/conversations/{conversation_id}/messages",
        params={"limit": 1, "cursor": page_one.json()["data"]["next_cursor"]},
    )
    assert [item["sequence"] for item in page_two.json()["data"]["items"]] == [2]
    assert page_two.json()["data"]["next_cursor"] is None

    invalid_cursor = await app_client.get(
        f"/api/v1/conversations/{conversation_id}/messages", params={"cursor": "abc"},
    )
    assert invalid_cursor.status_code == 400


async def test_workspace_scope_archive_restore_and_ownership(app_client):
    headers = await register(app_client, "chat-space@example.com")
    space_id = await create_space(app_client, headers, "chat-space", "会话空间")
    conversation = await create_conversation(
        app_client, headers, scope="workspace", workspace_id=space_id, title="空间讨论",
    )
    assert conversation["workspace_id"] == space_id
    forbidden_scope = await app_client.post(
        "/api/v1/conversations", json={"scope": "global", "workspace_id": space_id},
        headers=headers,
    )
    assert forbidden_scope.status_code == 422
    missing_space = await app_client.post(
        "/api/v1/conversations", json={"scope": "workspace"}, headers=headers,
    )
    assert missing_space.status_code == 422
    unknown_space = await app_client.post(
        "/api/v1/conversations",
        json={"scope": "workspace", "workspace_id": "00000000-0000-0000-0000-000000000001"},
        headers=headers,
    )
    assert unknown_space.status_code == 404

    filtered = await app_client.get(
        "/api/v1/conversations", params={"scope": "workspace", "workspace_id": space_id},
    )
    assert [item["id"] for item in filtered.json()["data"]["items"]] == [conversation["id"]]
    global_only = await app_client.get("/api/v1/conversations", params={"scope": "global"})
    assert global_only.json()["data"]["items"] == []

    sent = await send(app_client, headers, conversation["id"], "第一次记录", "space-1")
    assert sent.status_code == 201
    conversation_after = (await app_client.get(
        f"/api/v1/conversations/{conversation['id']}",
    )).headers["ETag"]

    archived = await app_client.patch(
        f"/api/v1/conversations/{conversation['id']}", json={"status": "archived"},
        headers={**headers, "If-Match": conversation_after},
    )
    assert archived.status_code == 200, archived.text
    assert archived.json()["data"]["status"] == "archived"
    blocked = await send(app_client, headers, conversation["id"], "归档后", "space-2")
    assert blocked.status_code == 409
    assert blocked.json()["error"]["code"] == "CONVERSATION_ARCHIVED"

    restored = await app_client.patch(
        f"/api/v1/conversations/{conversation['id']}", json={"status": "active"},
        headers={**headers, "If-Match": archived.headers["ETag"]},
    )
    assert restored.status_code == 200
    resumed = await send(app_client, headers, conversation["id"], "恢复后", "space-3")
    assert resumed.status_code == 201

    stale = await app_client.patch(
        f"/api/v1/conversations/{conversation['id']}", json={"title": "过期"},
        headers={**headers, "If-Match": archived.headers["ETag"]},
    )
    assert stale.status_code == 412

    secret = await create_conversation(app_client, headers, title="私有会话")
    deleted = await app_client.delete(
        f"/api/v1/conversations/{conversation['id']}",
        headers={**headers, "If-Match": resumed.headers["ETag"]},
    )
    assert deleted.status_code == 204
    assert (await app_client.get(f"/api/v1/conversations/{conversation['id']}")).status_code == 404

    other_headers = await register(app_client, "chat-other-user@example.com")
    assert (await app_client.get(
        f"/api/v1/conversations/{secret['id']}", headers=other_headers,
    )).status_code == 404
    assert (await send(
        app_client, other_headers, secret["id"], "越权", "other-1",
    )).status_code == 404


async def test_conversation_list_pagination_and_delete_precondition(app_client):
    headers = await register(app_client, "chat-list@example.com")
    first = await create_conversation(app_client, headers, title="甲")
    second = await create_conversation(app_client, headers, title="乙")
    third = await create_conversation(app_client, headers, title="丙")

    collected: list[str] = []
    cursor = None
    while True:
        params = {"limit": "2"}
        if cursor:
            params["cursor"] = cursor
        page = (await app_client.get("/api/v1/conversations", params=params)).json()["data"]
        collected.extend(item["id"] for item in page["items"])
        cursor = page["next_cursor"]
        if cursor is None:
            break
    assert set(collected) == {first["id"], second["id"], third["id"]}
    assert len(collected) == 3

    missing = await app_client.delete(f"/api/v1/conversations/{first['id']}", headers=headers)
    assert missing.status_code == 428
    stale = await app_client.delete(
        f"/api/v1/conversations/{first['id']}", headers={**headers, "If-Match": '"9"'},
    )
    assert stale.status_code == 412
