"""Canvas nodes can reference a real plan in the same growth space (ZT-020)."""

from backend.tests.test_v1_api import ACCOUNT, ORIGIN, reset_registration_throttle  # noqa: F401


async def register(app_client, email: str) -> dict[str, str]:
    response = await app_client.post(
        "/api/v1/auth/register", json={**ACCOUNT, "email": email}, headers=ORIGIN,
    )
    assert response.status_code == 201, response.text
    return {**ORIGIN, "X-CSRF-Token": response.json()["data"]["csrf_token"]}


async def create_space(app_client, headers, key: str, name: str) -> tuple[str, str]:
    response = await app_client.post(
        "/api/v1/workspaces", json={"name": name},
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    data = response.json()["data"]
    return data["id"], data["root_canvas_id"]


async def create_plan(app_client, headers, key: str, **body) -> dict:
    response = await app_client.post(
        "/api/v1/plans", json={"title": "计划", **body},
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()["data"]


async def canvas_etag(app_client, canvas_id: str) -> str:
    response = await app_client.get(f"/api/v1/canvases/{canvas_id}")
    assert response.status_code == 200
    return response.headers["ETag"]


async def create_node(app_client, headers, canvas_id: str, key: str, **body):
    return await app_client.post(
        f"/api/v1/canvases/{canvas_id}/nodes", json=body,
        headers={**headers, "Idempotency-Key": key,
                 "If-Match": await canvas_etag(app_client, canvas_id)},
    )


async def test_canvas_plan_reference_shows_live_status_and_protects_the_plan(app_client):
    headers = await register(app_client, "plan-ref@example.com")
    space_id, canvas_id = await create_space(app_client, headers, "ref-space", "引用空间")
    plan = await create_plan(
        app_client, headers, "ref-plan", title="被引用的计划", workspace_id=space_id,
        start_date="2026-12-10",
    )

    created = await create_node(
        app_client, headers, canvas_id, "ref-node",
        title="计划卡片", type="plan_ref", plan_id=plan["id"],
    )
    assert created.status_code == 201, created.text
    node = created.json()["data"]["nodes"][0]
    assert node["node_type"] == "plan_ref"
    assert node["plan_id"] == plan["id"]
    assert node["plan_title"] == "被引用的计划"
    assert node["plan_status"] == "pending"
    assert node["markdown"] == ""

    # Status changes on the plan show up on the next canvas read; the canvas
    # never stores its own copy of the status.
    await app_client.patch(
        f"/api/v1/plans/{plan['id']}", json={"status": "in_progress"},
        headers={**headers, "If-Match": '"1"'},
    )
    reread = (await app_client.get(f"/api/v1/canvases/{canvas_id}")).json()["data"]
    assert reread["nodes"][0]["plan_status"] == "in_progress"

    protected = await app_client.delete(
        f"/api/v1/plans/{plan['id']}", headers={**headers, "If-Match": '"2"'},
    )
    assert protected.status_code == 409
    assert protected.json()["error"]["code"] == "PLAN_IN_USE"

    # Deleting the canvas node removes the reference but never the plan.
    node_etag = next(
        item for item in (await app_client.get(f"/api/v1/canvases/{canvas_id}")).json()["data"]["nodes"]
        if item["id"] == node["id"]
    )
    assert (await app_client.delete(
        f"/api/v1/nodes/{node['id']}",
        headers={**headers, "If-Match": f'"{node_etag["revision"]}"'},
    )).status_code == 204
    assert (await app_client.get(f"/api/v1/plans/{plan['id']}")).status_code == 200
    assert (await app_client.delete(
        f"/api/v1/plans/{plan['id']}", headers={**headers, "If-Match": '"2"'},
    )).status_code == 204


async def test_plan_reference_rejects_foreign_spaces_users_and_bad_payloads(app_client):
    headers = await register(app_client, "plan-ref-bad@example.com")
    first_space, first_canvas = await create_space(app_client, headers, "ref-first", "第一空间")
    second_space, second_canvas = await create_space(app_client, headers, "ref-second", "第二空间")
    local_plan = await create_plan(
        app_client, headers, "ref-local", title="本空间计划", workspace_id=first_space,
    )
    foreign_plan = await create_plan(
        app_client, headers, "ref-foreign", title="异空间计划", workspace_id=second_space,
    )

    cross_space = await create_node(
        app_client, headers, first_canvas, "ref-cross",
        title="跨空间", type="plan_ref", plan_id=foreign_plan["id"],
    )
    assert cross_space.status_code == 400
    assert cross_space.json()["error"]["code"] == "INVALID_INPUT"

    missing_plan = await create_node(
        app_client, headers, first_canvas, "ref-missing",
        title="缺少计划", type="plan_ref",
    )
    assert missing_plan.status_code == 422

    plan_with_text = await create_node(
        app_client, headers, first_canvas, "ref-text",
        title="带正文", type="plan_ref", plan_id=local_plan["id"], markdown="不能有正文",
    )
    assert plan_with_text.status_code == 400

    non_ref_with_plan = await create_node(
        app_client, headers, first_canvas, "ref-non",
        title="普通节", plan_id=local_plan["id"],
    )
    assert non_ref_with_plan.status_code == 422

    # A plan in the second space can be referenced from that space's canvas.
    allowed = await create_node(
        app_client, headers, second_canvas, "ref-allowed",
        title="允许引用", type="plan_ref", plan_id=foreign_plan["id"],
    )
    assert allowed.status_code == 201, allowed.text

    other_headers = await register(app_client, "plan-ref-other@example.com")
    denied = await app_client.post(
        f"/api/v1/canvases/{first_canvas}/nodes",
        json={"title": "越权", "type": "plan_ref", "plan_id": local_plan["id"]},
        headers={**other_headers, "Idempotency-Key": "ref-denied", "If-Match": '"1"'},
    )
    assert denied.status_code == 404
