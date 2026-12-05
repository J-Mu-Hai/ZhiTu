"""Versioned plan edit, delete, ownership and date-filter contracts."""

from backend.tests.test_v1_api import ACCOUNT, ORIGIN, reset_registration_throttle  # noqa: F401


async def register(app_client, email: str) -> dict[str, str]:
    response = await app_client.post(
        "/api/v1/auth/register", json={**ACCOUNT, "email": email}, headers=ORIGIN,
    )
    assert response.status_code == 201, response.text
    return {**ORIGIN, "X-CSRF-Token": response.json()["data"]["csrf_token"]}


async def create_plan(app_client, headers, key: str, **body):
    payload = {"title": "计划", **body}
    response = await app_client.post(
        "/api/v1/plans", json=payload, headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response


async def create_space(app_client, headers, key: str, name: str) -> str:
    response = await app_client.post(
        "/api/v1/workspaces", json={"name": name},
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()["data"]["id"]


def ids(response) -> list[str]:
    return [item["id"] for item in response.json()["data"]["items"]]


async def test_plan_edit_delete_and_version_preconditions(app_client):
    headers = await register(app_client, "plan-edit@example.com")
    created = await create_plan(
        app_client, headers, "edit-plan", start_date="2026-12-01", end_date="2026-12-06",
    )
    plan = created.json()["data"]
    plan_id = plan["id"]
    assert created.headers["ETag"] == '"1"'
    assert plan["revision"] == 1

    read = await app_client.get(f"/api/v1/plans/{plan_id}")
    assert read.status_code == 200
    assert read.headers["ETag"] == '"1"'
    assert read.json()["data"]["title"] == "计划"

    edited = await app_client.patch(
        f"/api/v1/plans/{plan_id}",
        json={"title": "改后的计划", "start_date": "2026-12-02", "end_date": "2026-12-07"},
        headers={**headers, "If-Match": '"1"'},
    )
    assert edited.status_code == 200, edited.text
    assert edited.headers["ETag"] == '"2"'
    assert edited.json()["data"]["revision"] == 2
    assert edited.json()["data"]["title"] == "改后的计划"
    assert edited.json()["data"]["start_date"] == "2026-12-02"
    assert edited.json()["data"]["end_date"] == "2026-12-07"

    stale = await app_client.patch(
        f"/api/v1/plans/{plan_id}", json={"title": "旧的写入"},
        headers={**headers, "If-Match": '"1"'},
    )
    assert stale.status_code == 412
    assert stale.json()["error"]["code"] == "REVISION_CONFLICT"

    missing = await app_client.patch(
        f"/api/v1/plans/{plan_id}", json={"title": "没有版本"}, headers=headers,
    )
    assert missing.status_code == 428
    assert missing.json()["error"]["code"] == "PRECONDITION_REQUIRED"

    malformed = await app_client.patch(
        f"/api/v1/plans/{plan_id}", json={"title": "坏版本"},
        headers={**headers, "If-Match": "1"},
    )
    assert malformed.status_code == 400
    assert malformed.json()["error"]["code"] == "INVALID_INPUT"

    invalid_range = await app_client.patch(
        f"/api/v1/plans/{plan_id}", json={"start_date": "2026-12-10", "end_date": "2026-12-08"},
        headers={**headers, "If-Match": '"2"'},
    )
    assert invalid_range.status_code == 422
    assert invalid_range.json()["error"]["code"] == "REQUEST_INVALID"
    invalid_create = await app_client.post(
        "/api/v1/plans",
        json={"title": "倒置区间", "start_date": "2026-12-10", "end_date": "2026-12-08"},
        headers={**headers, "Idempotency-Key": "invalid-create"},
    )
    assert invalid_create.status_code == 422
    assert invalid_create.json()["error"]["code"] == "REQUEST_INVALID"

    stale_delete = await app_client.delete(
        f"/api/v1/plans/{plan_id}", headers={**headers, "If-Match": '"1"'},
    )
    assert stale_delete.status_code == 412
    missing_delete = await app_client.delete(f"/api/v1/plans/{plan_id}", headers=headers)
    assert missing_delete.status_code == 428

    deleted = await app_client.delete(
        f"/api/v1/plans/{plan_id}", headers={**headers, "If-Match": '"2"'},
    )
    assert deleted.status_code == 204
    assert not deleted.content
    assert (await app_client.get(f"/api/v1/plans/{plan_id}")).status_code == 404


async def test_plan_date_filters_unscheduled_and_pagination(app_client):
    headers = await register(app_client, "plan-filter@example.com")
    workspace_id = await create_space(app_client, headers, "filter-space", "筛选空间")
    cross = (await create_plan(
        app_client, headers, "filter-cross", start_date="2026-12-01", end_date="2026-12-06",
    )).json()["data"]["id"]
    start_only = (await create_plan(
        app_client, headers, "filter-start", start_date="2026-12-03",
    )).json()["data"]["id"]
    end_only = (await create_plan(
        app_client, headers, "filter-end", end_date="2026-12-05",
    )).json()["data"]["id"]
    unscheduled = (await create_plan(app_client, headers, "filter-none")).json()["data"]["id"]
    scoped = (await create_plan(
        app_client, headers, "filter-scoped", workspace_id=workspace_id,
        start_date="2026-12-03", end_date="2026-12-04",
    )).json()["data"]["id"]

    day_three = await app_client.get(
        "/api/v1/plans", params={"date_from": "2026-12-03", "date_to": "2026-12-03"},
    )
    assert set(ids(day_three)) == {cross, start_only, scoped}

    day_four = await app_client.get(
        "/api/v1/plans", params={"date_from": "2026-12-04", "date_to": "2026-12-04"},
    )
    assert set(ids(day_four)) == {cross, scoped}

    day_five = await app_client.get(
        "/api/v1/plans", params={"date_from": "2026-12-05", "date_to": "2026-12-05"},
    )
    assert set(ids(day_five)) == {cross, end_only}

    from_three = await app_client.get("/api/v1/plans", params={"date_from": "2026-12-03"})
    assert set(ids(from_three)) == {cross, start_only, end_only, scoped}

    to_three = await app_client.get("/api/v1/plans", params={"date_to": "2026-12-03"})
    assert set(ids(to_three)) == {cross, start_only, scoped}

    only_unscheduled = await app_client.get("/api/v1/plans", params={"unscheduled": "true"})
    assert ids(only_unscheduled) == [unscheduled]

    scoped_only = await app_client.get("/api/v1/plans", params={"workspace_id": workspace_id})
    assert ids(scoped_only) == [scoped]

    conflict = await app_client.get(
        "/api/v1/plans", params={"unscheduled": "true", "date_from": "2026-12-03"},
    )
    assert conflict.status_code == 400
    assert conflict.json()["error"]["code"] == "INVALID_INPUT"
    reversed_range = await app_client.get(
        "/api/v1/plans", params={"date_from": "2026-12-05", "date_to": "2026-12-04"},
    )
    assert reversed_range.status_code == 400
    bad_cursor = await app_client.get("/api/v1/plans", params={"cursor": "not-a-cursor"})
    assert bad_cursor.status_code == 400

    collected: list[str] = []
    cursor = None
    while True:
        params = {"limit": "2"}
        if cursor:
            params["cursor"] = cursor
        page = (await app_client.get("/api/v1/plans", params=params)).json()["data"]
        collected.extend(item["id"] for item in page["items"])
        cursor = page["next_cursor"]
        if cursor is None:
            break
    assert len(collected) == 5
    assert len(set(collected)) == 5


async def test_plan_parent_inheritance_deletion_protection_and_ownership(app_client):
    headers = await register(app_client, "plan-parent@example.com")
    first_space = await create_space(app_client, headers, "parent-space", "父空间")
    second_space = await create_space(app_client, headers, "other-space", "另一个空间")
    parent = (await create_plan(
        app_client, headers, "parent-plan", workspace_id=first_space,
    )).json()["data"]
    child = (await create_plan(
        app_client, headers, "child-plan", parent_plan_id=parent["id"],
    )).json()["data"]
    assert child["workspace_id"] == first_space
    assert parent["workspace_id"] == first_space

    mismatch = await app_client.post(
        "/api/v1/plans",
        json={"title": "跨空间子计划", "parent_plan_id": parent["id"], "workspace_id": second_space},
        headers={**headers, "Idempotency-Key": "mismatch-plan"},
    )
    assert mismatch.status_code == 409
    assert mismatch.json()["error"]["code"] == "PLAN_WORKSPACE_MISMATCH"

    protected = await app_client.delete(
        f"/api/v1/plans/{parent['id']}", headers={**headers, "If-Match": '"1"'},
    )
    assert protected.status_code == 409
    assert protected.json()["error"]["code"] == "PLAN_IN_USE"

    removed_child = await app_client.delete(
        f"/api/v1/plans/{child['id']}", headers={**headers, "If-Match": '"1"'},
    )
    assert removed_child.status_code == 204
    removed_parent = await app_client.delete(
        f"/api/v1/plans/{parent['id']}", headers={**headers, "If-Match": '"1"'},
    )
    assert removed_parent.status_code == 204

    isolated = (await create_plan(app_client, headers, "isolated-plan")).json()["data"]
    other_headers = await register(app_client, "plan-other@example.com")
    assert (await app_client.get(f"/api/v1/plans/{isolated['id']}")).status_code == 404
    denied_edit = await app_client.patch(
        f"/api/v1/plans/{isolated['id']}", json={"title": "越权"},
        headers={**other_headers, "If-Match": '"1"'},
    )
    assert denied_edit.status_code == 404
    denied_delete = await app_client.delete(
        f"/api/v1/plans/{isolated['id']}", headers={**other_headers, "If-Match": '"1"'},
    )
    assert denied_delete.status_code == 404
