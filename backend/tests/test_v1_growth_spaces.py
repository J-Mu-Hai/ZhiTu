from backend.tests.test_v1_api import ACCOUNT, ORIGIN, reset_registration_throttle  # noqa: F401


async def test_root_canvas_text_node_and_account_boundary(app_client):
    account = await app_client.post("/api/v1/auth/register", json=ACCOUNT, headers=ORIGIN)
    headers = {**ORIGIN, "X-CSRF-Token": account.json()["data"]["csrf_token"]}
    request = {"name": "研究记录", "description": "第一个空间"}
    created = await app_client.post(
        "/api/v1/workspaces", json=request, headers={**headers, "Idempotency-Key": "space"},
    )
    assert created.status_code == 201, created.text
    same = await app_client.post(
        "/api/v1/workspaces", json=request, headers={**headers, "Idempotency-Key": "space"},
    )
    assert same.json() == created.json()
    listing = await app_client.get("/api/v1/workspaces")
    assert listing.json()["data"]["items"] == [created.json()["data"]]
    path = f"/api/v1/canvases/{created.json()['data']['root_canvas_id']}"
    canvas = await app_client.get(path)
    assert canvas.json()["data"]["nodes"] == []
    node_request = {"title": "第一条", "markdown": "原文"}
    node_headers = {**headers, "If-Match": canvas.headers["ETag"], "Idempotency-Key": "node"}
    node = await app_client.post(path + "/nodes", json=node_request, headers=node_headers)
    assert node.status_code == 201, node.text
    replay = await app_client.post(path + "/nodes", json=node_request, headers=node_headers)
    assert replay.json() == node.json()
    stale = await app_client.post(
        path + "/nodes", json=node_request, headers={**node_headers, "Idempotency-Key": "other"},
    )
    assert stale.status_code == 412
    view = (await app_client.get(path)).json()["data"]
    assert len(view["nodes"]) == 1
    content_id = view["nodes"][0]["content_id"]
    edited = await app_client.patch(
        f"/api/v1/contents/{content_id}", json={"markdown": "改完"},
        headers={**headers, "If-Match": '"1"'},
    )
    assert edited.headers["ETag"] == '"2"'
    assert (await app_client.get(path)).json()["data"]["nodes"][0]["markdown"] == "改完"
    other = await app_client.post(
        "/api/v1/auth/register", json={**ACCOUNT, "email": "space-other@example.com"}, headers=ORIGIN,
    )
    assert other.status_code == 201
    assert (await app_client.get(path)).status_code == 404
    denied = await app_client.patch(
        f"/api/v1/contents/{content_id}", json={"markdown": "越权"},
        headers={**ORIGIN, "X-CSRF-Token": other.json()["data"]["csrf_token"], "If-Match": '"2"'},
    )
    assert denied.status_code == 404


async def test_space_plan_is_the_same_resource_in_global_and_scoped_lists(app_client):
    account = await app_client.post("/api/v1/auth/register", json=ACCOUNT, headers=ORIGIN)
    headers = {**ORIGIN, "X-CSRF-Token": account.json()["data"]["csrf_token"]}
    space = await app_client.post(
        "/api/v1/workspaces", json={"name": "计划空间"}, headers={**headers, "Idempotency-Key": "space"},
    )
    workspace_id = space.json()["data"]["id"]
    created = await app_client.post(
        "/api/v1/plans", json={"title": "项目计划", "workspace_id": workspace_id, "start_date": "2026-12-03"},
        headers={**headers, "Idempotency-Key": "plan"},
    )
    assert created.status_code == 201, created.text
    child = await app_client.post(
        "/api/v1/plans", json={"title": "子计划", "parent_plan_id": created.json()["data"]["id"]},
        headers={**headers, "Idempotency-Key": "child"},
    )
    assert child.json()["data"]["workspace_id"] == workspace_id
    independent = await app_client.post(
        "/api/v1/plans", json={"title": "独立计划"}, headers={**headers, "Idempotency-Key": "independent"},
    )
    assert independent.json()["data"]["workspace_id"] is None
    scoped = (await app_client.get("/api/v1/plans", params={"workspace_id": workspace_id})).json()["data"]["items"]
    overall = (await app_client.get("/api/v1/plans")).json()["data"]["items"]
    assert [item["id"] for item in scoped] == [child.json()["data"]["id"], created.json()["data"]["id"]]
    assert overall[1:] == scoped
