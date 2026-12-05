"""Personal memories, source links and cleanup when sources are deleted."""

from uuid import uuid4

from backend.tests.test_v1_api import ACCOUNT, ORIGIN, reset_registration_throttle  # noqa: F401


async def register(app_client, email: str) -> dict[str, str]:
    response = await app_client.post(
        "/api/v1/auth/register", json={**ACCOUNT, "email": email}, headers=ORIGIN,
    )
    assert response.status_code == 201, response.text
    return {**ORIGIN, "X-CSRF-Token": response.json()["data"]["csrf_token"]}


async def create_diary(app_client, headers, title: str) -> dict:
    response = await app_client.post(
        "/api/v1/diaries",
        json={"title": title, "content": "正文", "diary_date": "2026-12-04"},
        headers={**headers, "Idempotency-Key": f"diary-{uuid4().hex}"},
    )
    assert response.status_code == 201, response.text
    return response.json()["data"]


async def create_plan(app_client, headers, title: str, **body) -> dict:
    response = await app_client.post(
        "/api/v1/plans", json={"title": title, **body},
        headers={**headers, "Idempotency-Key": f"plan-{uuid4().hex}"},
    )
    assert response.status_code == 201, response.text
    return response.json()["data"]


async def create_space(app_client, headers, name: str) -> tuple[str, str]:
    response = await app_client.post(
        "/api/v1/workspaces", json={"name": name},
        headers={**headers, "Idempotency-Key": f"space-{uuid4().hex}"},
    )
    assert response.status_code == 201, response.text
    data = response.json()["data"]
    return data["id"], data["root_canvas_id"]


async def create_memory(app_client, headers, **body) -> dict:
    payload = {
        "category": "目标", "title": "一条记忆", "content": "记忆正文",
        "epistemic_type": "self_report", "importance": 3,
        **body,
    }
    response = await app_client.post("/api/v1/memories", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()["data"]


async def test_memory_crud_filters_and_validation(app_client):
    headers = await register(app_client, "memory-main@example.com")
    detail = await create_memory(
        app_client, headers, title="我更喜欢上午写作", category="习惯",
        confidence=0.7, valid_from="2026-01-01", valid_until="2026-12-31",
    )
    memory = detail["memory"]
    assert memory["status"] == "active"
    assert memory["confirmed_at"] is not None
    assert memory["revision"] == 1
    memory_id = memory["id"]

    read = await app_client.get(f"/api/v1/memories/{memory_id}")
    assert read.status_code == 200
    assert read.json()["data"]["memory"]["title"] == "我更喜欢上午写作"

    edited = await app_client.patch(
        f"/api/v1/memories/{memory_id}",
        json={"content": "改后的记忆正文", "importance": 4},
        headers={**headers, "If-Match": '"1"'},
    )
    assert edited.status_code == 200, edited.text
    assert edited.json()["data"]["revision"] == 2
    assert edited.json()["data"]["content"] == "改后的记忆正文"

    deactivated = await app_client.patch(
        f"/api/v1/memories/{memory_id}", json={"status": "inactive"},
        headers={**headers, "If-Match": '"2"'},
    )
    assert deactivated.status_code == 200
    assert deactivated.json()["data"]["status"] == "inactive"

    active_only = await app_client.get("/api/v1/memories", params={"status": "active"})
    assert active_only.json()["data"]["items"] == []
    inactive_only = await app_client.get("/api/v1/memories", params={"status": "inactive"})
    assert [item["id"] for item in inactive_only.json()["data"]["items"]] == [memory_id]
    category = await app_client.get("/api/v1/memories", params={"category": "习惯"})
    assert [item["id"] for item in category.json()["data"]["items"]] == [memory_id]
    search = await app_client.get("/api/v1/memories", params={"q": "上午"})
    assert [item["id"] for item in search.json()["data"]["items"]] == [memory_id]
    epistemic = await app_client.get(
        "/api/v1/memories", params={"epistemic_type": "inference"},
    )
    assert epistemic.json()["data"]["items"] == []

    bad_confidence = await app_client.post(
        "/api/v1/memories",
        json={
            "category": "目标", "title": "越界", "content": "x",
            "epistemic_type": "fact", "importance": 3, "confidence": 1.5,
        },
        headers=headers,
    )
    assert bad_confidence.status_code == 422
    bad_dates = await app_client.post(
        "/api/v1/memories",
        json={
            "category": "目标", "title": "倒置", "content": "x",
            "epistemic_type": "fact", "importance": 3,
            "valid_from": "2026-12-31", "valid_until": "2026-01-01",
        },
        headers=headers,
    )
    assert bad_dates.status_code == 422
    bad_importance = await app_client.post(
        "/api/v1/memories",
        json={
            "category": "目标", "title": "越界", "content": "x",
            "epistemic_type": "fact", "importance": 6,
        },
        headers=headers,
    )
    assert bad_importance.status_code == 422
    empty_patch = await app_client.patch(
        f"/api/v1/memories/{memory_id}", json={"confidence": None},
        headers={**headers, "If-Match": '"3"'},
    )
    assert empty_patch.status_code == 200
    assert empty_patch.json()["data"]["confidence"] is None

    other_headers = await register(app_client, "memory-other@example.com")
    assert (await app_client.get(f"/api/v1/memories/{memory_id}")).status_code == 404
    assert (await app_client.patch(
        f"/api/v1/memories/{memory_id}", json={"title": "越权"},
        headers={**other_headers, "If-Match": '"4"'},
    )).status_code == 404
    assert (await app_client.delete(
        f"/api/v1/memories/{memory_id}", headers={**other_headers, "If-Match": '"4"'},
    )).status_code == 404


async def test_sources_link_validate_and_survive_deletion_of_the_source(app_client):
    headers = await register(app_client, "memory-source@example.com")
    space_id, canvas_id = await create_space(app_client, headers, "来源空间")
    diary = await create_diary(app_client, headers, "来源日记")
    plan = await create_plan(app_client, headers, "来源计划", workspace_id=space_id)

    detail = await create_memory(
        app_client, headers, title="带来源的记忆",
        sources=[
            {"source_type": "diary", "source_id": diary["id"], "note": "来自日记"},
            {"source_type": "plan", "source_id": plan["id"]},
            {"source_type": "manual", "note": "当时口头确认"},
        ],
    )
    memory_id = detail["memory"]["id"]
    sources = detail["sources"]
    assert {(item["source_type"], item["available"]) for item in sources} == {
        ("diary", True), ("plan", True), ("manual", True),
    }
    diary_source = next(item for item in sources if item["source_type"] == "diary")
    assert diary_source["label"] == "来源日记 · 2026-12-04"
    assert diary_source["locator"].startswith("/workspace/journal?diary=")
    manual_source = next(item for item in sources if item["source_type"] == "manual")
    assert manual_source["source_id"] is None
    assert manual_source["label"] == "当时口头确认"

    duplicate = await app_client.post(
        f"/api/v1/memories/{memory_id}/sources",
        json={"source_type": "diary", "source_id": diary["id"]},
        headers=headers,
    )
    assert duplicate.status_code == 409
    assert duplicate.json()["error"]["code"] == "MEMORY_SOURCE_EXISTS"

    invalid_manual = await app_client.post(
        f"/api/v1/memories/{memory_id}/sources",
        json={"source_type": "manual", "source_id": diary["id"]},
        headers=headers,
    )
    assert invalid_manual.status_code == 422
    missing_id = await app_client.post(
        f"/api/v1/memories/{memory_id}/sources",
        json={"source_type": "plan"},
        headers=headers,
    )
    assert missing_id.status_code == 422

    # Deleting the diary detaches only that link; the memory and other links stay.
    assert (await app_client.delete(
        f"/api/v1/diaries/{diary['id']}", headers={**headers, "If-Match": '"1"'},
    )).status_code == 204
    after_diary = (await app_client.get(f"/api/v1/memories/{memory_id}")).json()["data"]
    assert after_diary["memory"]["content"] == "记忆正文"
    assert {item["source_type"] for item in after_diary["sources"]} == {"plan", "manual"}

    assert (await app_client.delete(
        f"/api/v1/plans/{plan['id']}", headers={**headers, "If-Match": '"1"'},
    )).status_code == 204
    after_plan = (await app_client.get(f"/api/v1/memories/{memory_id}")).json()["data"]
    assert [item["source_type"] for item in after_plan["sources"]] == ["manual"]

    # The manual link can be removed, then the memory itself deleted.
    assert (await app_client.delete(
        f"/api/v1/memories/{memory_id}/sources/{manual_source['id']}", headers=headers,
    )).status_code == 204
    assert (await app_client.get(f"/api/v1/memories/{memory_id}")).json()["data"]["sources"] == []
    assert (await app_client.delete(
        f"/api/v1/memories/{memory_id}", headers={**headers, "If-Match": '"1"'},
    )).status_code == 204

    # The deleted space/canvas remain untouched by the memory flow.
    assert (await app_client.get(f"/api/v1/canvases/{canvas_id}")).status_code == 200
    assert (await app_client.get(f"/api/v1/workspaces/{space_id}")).status_code == 200


async def test_source_options_content_and_message_cleanup(app_client):
    headers = await register(app_client, "memory-options@example.com")
    space_id, canvas_id = await create_space(app_client, headers, "选项空间")
    created = await app_client.get(f"/api/v1/canvases/{canvas_id}")
    node_response = await app_client.post(
        f"/api/v1/canvases/{canvas_id}/nodes", json={"title": "画布内容"},
        headers={**headers, "Idempotency-Key": "options-node",
                 "If-Match": created.headers["ETag"]},
    )
    assert node_response.status_code == 201, node_response.text
    node = node_response.json()["data"]["nodes"][0]
    conversation = await app_client.post(
        "/api/v1/conversations",
        json={"scope": "workspace", "workspace_id": space_id, "title": "来源会话"},
        headers=headers,
    )
    conversation_id = conversation.json()["data"]["id"]
    message = await app_client.post(
        f"/api/v1/conversations/{conversation_id}/messages",
        json={"content": "这条消息可以作为记忆来源", "client_message_id": "source-msg"},
        headers=headers,
    )
    message_id = message.json()["data"]["id"]

    detail = await create_memory(
        app_client, headers, title="跨模块来源",
        sources=[
            {"source_type": "content", "source_id": node["content_id"]},
            {"source_type": "message", "source_id": message_id},
            {"source_type": "workspace", "source_id": space_id},
        ],
    )
    memory_id = detail["memory"]["id"]
    by_type = {item["source_type"]: item for item in detail["sources"]}
    assert by_type["content"]["label"] == "画布内容"
    assert by_type["content"]["locator"] == f"/workspace/spaces/{canvas_id}?node={node['id']}"
    assert by_type["message"]["locator"].startswith("/workspace/conversations?conversation=")
    assert by_type["message"]["locator"].endswith(f"#message-{message_id}")
    assert by_type["workspace"]["label"] == "选项空间"

    options = await app_client.get(
        "/api/v1/memory-source-options", params={"source_type": "diary"},
    )
    assert options.status_code == 200
    assert (await app_client.get(
        "/api/v1/memory-source-options", params={"source_type": "content"},
    )).json()["data"][0]["id"] == node["content_id"]
    assert (await app_client.get(
        "/api/v1/memory-source-options", params={"source_type": "message"},
    )).json()["data"][0]["id"] == message_id
    assert (await app_client.get(
        "/api/v1/memory-source-options", params={"source_type": "manual"},
    )).json()["data"] == []

    # Deleting the node removes its content and the content link only.
    assert (await app_client.delete(
        f"/api/v1/nodes/{node['id']}", headers={**headers, "If-Match": '"1"'},
    )).status_code == 204
    after_node = (await app_client.get(f"/api/v1/memories/{memory_id}")).json()["data"]
    assert {item["source_type"] for item in after_node["sources"]} == {"message", "workspace"}
    assert after_node["memory"]["content"] == "记忆正文"

    # Deleting the conversation removes its messages and that link.
    conversation_entry = await app_client.get(f"/api/v1/conversations/{conversation_id}")
    assert (await app_client.delete(
        f"/api/v1/conversations/{conversation_id}",
        headers={**headers, "If-Match": conversation_entry.headers["ETag"]},
    )).status_code == 204
    after_message = (await app_client.get(f"/api/v1/memories/{memory_id}")).json()["data"]
    assert [item["source_type"] for item in after_message["sources"]] == ["workspace"]

    # Deleting the (now empty) space removes the workspace link too.
    space_entry = await app_client.get(f"/api/v1/workspaces/{space_id}")
    assert (await app_client.delete(
        f"/api/v1/workspaces/{space_id}",
        headers={**headers, "If-Match": space_entry.headers["ETag"]},
    )).status_code == 204
    final = (await app_client.get(f"/api/v1/memories/{memory_id}")).json()["data"]
    assert final["sources"] == []
    assert final["memory"]["content"] == "记忆正文"

    other_headers = await register(app_client, "memory-options-other@example.com")
    denied = await app_client.post(
        f"/api/v1/memories/{memory_id}/sources",
        json={"source_type": "workspace", "source_id": space_id},
        headers=other_headers,
    )
    assert denied.status_code == 404
