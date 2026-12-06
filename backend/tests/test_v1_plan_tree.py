"""Plan state, hierarchy, tree ancestors and calendar-date filtering (ADR-010/011)."""

from backend.tests.test_v1_api import ACCOUNT, ORIGIN, reset_registration_throttle  # noqa: F401


async def register(app_client, email: str) -> dict[str, str]:
    response = await app_client.post(
        "/api/v1/auth/register", json={**ACCOUNT, "email": email}, headers=ORIGIN,
    )
    assert response.status_code == 201, response.text
    return {**ORIGIN, "X-CSRF-Token": response.json()["data"]["csrf_token"]}


async def create_plan(app_client, headers, key: str, **body) -> dict:
    response = await app_client.post(
        "/api/v1/plans", json={"title": "计划", **body},
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()["data"]


async def create_space(app_client, headers, key: str, name: str) -> str:
    response = await app_client.post(
        "/api/v1/workspaces", json={"name": name},
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()["data"]["id"]


def tree_plans(items: list[dict]) -> dict[str, dict]:
    flattened: dict[str, dict] = {}
    for item in items:
        flattened[item["plan"]["id"]] = item
        flattened.update(tree_plans(item["children"]))
    return flattened


async def test_create_branch_is_idempotent_and_daily_filter_keeps_context(app_client):
    headers = await register(app_client, "plan-branch@example.com")
    body = {
        "title": "年度目标", "creation_source": "year",
        "start_date": "2026-01-01", "end_date": "2026-12-31",
        "children": [{
            "title": "阶段", "start_date": "2026-12-01", "end_date": "2026-12-31",
            "children": [{"title": "单日任务", "deadline": "2026-12-06"}],
        }],
    }
    root = await create_plan(app_client, headers, "branch", **body)
    assert await create_plan(app_client, headers, "branch", **body) == root
    assert root["creation_source"] == "year"

    result = await app_client.get("/api/v1/plans/tree", params={
        "date_from": "2026-12-06", "date_to": "2026-12-06", "single_day": True,
    })
    items = result.json()["data"]
    assert len(items) == 1
    assert list(tree_plans(items))[:1] == [root["id"]]
    assert len(tree_plans(items)) == 3
    middle = items[0]["children"][0]
    leaf = middle["children"][0]
    assert not items[0]["matches_filter"] and not middle["matches_filter"]
    assert leaf["matches_filter"] and leaf["plan"]["creation_source"] == "parent"
    assert leaf["plan"]["parent_plan_id"] == middle["plan"]["id"]

    rejected = await app_client.patch(
        f"/api/v1/plans/{root['id']}", headers={**headers, "If-Match": '"1"'},
        json={"title": "不应提交", "children": [{
            "title": "日期错误", "start_date": "2026-12-07", "end_date": "2026-12-06",
        }]},
    )
    assert rejected.status_code == 422
    unchanged = await app_client.get(f"/api/v1/plans/{root['id']}")
    assert unchanged.json()["data"]["revision"] == 1
    assert unchanged.json()["data"]["title"] == "年度目标"


async def test_plan_execution_state_and_calendar_deadline(app_client):
    headers = await register(app_client, "plan-state@example.com")
    created = await create_plan(
        app_client, headers, "state-create", priority="high", estimated_minutes=90,
        expected_outcome="可验收的接口", description="详细说明",
        deadline="2026-12-20",
    )
    assert created["status"] == "pending"
    assert created["priority"] == "high"
    assert created["completed_at"] is None
    assert created["deadline"] == "2026-12-20"
    plan_id = created["id"]

    completed = await app_client.patch(
        f"/api/v1/plans/{plan_id}", json={"status": "completed"},
        headers={**headers, "If-Match": '"1"'},
    )
    assert completed.status_code == 200, completed.text
    assert completed.json()["data"]["status"] == "completed"
    assert completed.json()["data"]["completed_at"] is not None

    # Re-saving `completed` does not move the original completion time.
    first_completed_at = completed.json()["data"]["completed_at"]
    again = await app_client.patch(
        f"/api/v1/plans/{plan_id}", json={"status": "completed", "title": "改标题"},
        headers={**headers, "If-Match": '"2"'},
    )
    assert again.json()["data"]["completed_at"] == first_completed_at

    reopened = await app_client.patch(
        f"/api/v1/plans/{plan_id}", json={"status": "in_progress"},
        headers={**headers, "If-Match": '"3"'},
    )
    assert reopened.json()["data"]["status"] == "in_progress"
    assert reopened.json()["data"]["completed_at"] is None

    # A deadline-only plan anchors its single day at the deadline date, not at a
    # UTC timestamp that could shift a day.
    deadline_id = (await create_plan(
        app_client, headers, "state-deadline", deadline="2026-12-21",
    ))["id"]
    same_day = await app_client.get(
        "/api/v1/plans", params={"date_from": "2026-12-21", "date_to": "2026-12-21"},
    )
    assert [item["id"] for item in same_day.json()["data"]["items"]] == [deadline_id]

    invalid_status = await app_client.patch(
        f"/api/v1/plans/{plan_id}", json={"status": "doing"},
        headers={**headers, "If-Match": '"4"'},
    )
    assert invalid_status.status_code == 422


async def test_tree_keeps_necessary_ancestors_and_marks_matches(app_client):
    headers = await register(app_client, "plan-tree@example.com")
    root = await create_plan(
        app_client, headers, "tree-root", title="长期目标", start_date="2026-11-01",
        end_date="2026-11-30",
    )
    child = await create_plan(
        app_client, headers, "tree-child", title="阶段计划", parent_plan_id=root["id"],
        start_date="2026-12-15", end_date="2026-12-21",
    )
    grandchild = await create_plan(
        app_client, headers, "tree-grandchild", title="每日事项", parent_plan_id=child["id"],
        start_date="2026-12-09",
    )
    outside = await create_plan(
        app_client, headers, "tree-outside", title="其他阶段", parent_plan_id=root["id"],
        start_date="2026-12-20",
    )

    day = await app_client.get(
        "/api/v1/plans/tree", params={"date_from": "2026-12-09", "date_to": "2026-12-09"},
    )
    assert day.status_code == 200, day.text
    items = tree_plans(day.json()["data"])
    assert items[grandchild["id"]]["matches_filter"] is True
    # The root and stage do not execute that day: they are only context.
    assert items[root["id"]]["matches_filter"] is False
    assert items[child["id"]]["matches_filter"] is False
    assert outside["id"] not in items
    top = day.json()["data"]
    assert [item["plan"]["id"] for item in top] == [root["id"]]
    assert [item["plan"]["id"] for item in top[0]["children"]] == [child["id"]]
    assert [item["plan"]["id"] for item in top[0]["children"][0]["children"]] == [grandchild["id"]]

    # Without a date filter the whole filtered hierarchy is returned.
    full = await app_client.get("/api/v1/plans/tree", params={"status": "pending"})
    full_ids = set(tree_plans(full.json()["data"]))
    assert full_ids == {root["id"], child["id"], grandchild["id"], outside["id"]}

    completed = await app_client.patch(
        f"/api/v1/plans/{outside['id']}", json={"status": "completed"},
        headers={**headers, "If-Match": '"1"'},
    )
    assert completed.status_code == 200
    pending_only = await app_client.get("/api/v1/plans/tree", params={"status": "pending"})
    pending_ids = set(tree_plans(pending_only.json()["data"]))
    assert outside["id"] not in pending_ids
    completed_only = await app_client.get("/api/v1/plans/tree", params={"status": "completed"})
    completed_items = tree_plans(completed_only.json()["data"])
    assert completed_items[outside["id"]]["matches_filter"] is True
    assert completed_items[root["id"]]["matches_filter"] is False

    high = await app_client.patch(
        f"/api/v1/plans/{child['id']}", json={"priority": "high"},
        headers={**headers, "If-Match": '"1"'},
    )
    assert high.json()["data"]["priority"] == "high"
    by_priority = await app_client.get("/api/v1/plans/tree", params={"priority": "high"})
    priority_items = tree_plans(by_priority.json()["data"])
    assert set(priority_items) == {root["id"], child["id"]}
    assert priority_items[child["id"]]["matches_filter"] is True
    assert priority_items[root["id"]]["matches_filter"] is False

    search = await app_client.get("/api/v1/plans/tree", params={"q": "每日"})
    search_items = tree_plans(search.json()["data"])
    assert set(search_items) == {root["id"], child["id"], grandchild["id"]}
    assert search_items[grandchild["id"]]["matches_filter"] is True
    assert search_items[child["id"]]["matches_filter"] is False


async def test_parent_cycle_cross_space_and_filter_validation(app_client):
    headers = await register(app_client, "plan-cycle@example.com")
    first_space = await create_space(app_client, headers, "cycle-space", "循环空间")
    second_space = await create_space(app_client, headers, "cycle-other", "另一个空间")
    parent = await create_plan(
        app_client, headers, "cycle-parent", title="父", workspace_id=first_space,
    )
    child = await create_plan(
        app_client, headers, "cycle-child", title="子", parent_plan_id=parent["id"],
    )

    cycle = await app_client.patch(
        f"/api/v1/plans/{parent['id']}", json={"parent_plan_id": child["id"]},
        headers={**headers, "If-Match": '"1"'},
    )
    assert cycle.status_code == 400
    assert cycle.json()["error"]["code"] == "PLAN_PARENT_CYCLE"

    self_parent = await app_client.patch(
        f"/api/v1/plans/{parent['id']}", json={"parent_plan_id": parent["id"]},
        headers={**headers, "If-Match": '"1"'},
    )
    assert self_parent.status_code == 400

    other = await create_plan(
        app_client, headers, "cycle-other-plan", title="另一个空间的计划",
        workspace_id=second_space,
    )
    mismatch = await app_client.patch(
        f"/api/v1/plans/{other['id']}", json={"parent_plan_id": parent["id"]},
        headers={**headers, "If-Match": '"1"'},
    )
    assert mismatch.status_code == 409
    assert mismatch.json()["error"]["code"] == "PLAN_WORKSPACE_MISMATCH"

    # Detaching a child is allowed.
    detached = await app_client.patch(
        f"/api/v1/plans/{child['id']}", json={"parent_plan_id": None},
        headers={**headers, "If-Match": '"1"'},
    )
    assert detached.status_code == 200
    assert detached.json()["data"]["parent_plan_id"] is None

    assert (await app_client.get(
        "/api/v1/plans", params={"workspace_id": first_space, "unassigned": "true"},
    )).status_code == 400
    assert (await app_client.get(
        "/api/v1/plans", params={"root_only": "true", "parent_plan_id": parent["id"]},
    )).status_code == 400
    assert (await app_client.get(
        "/api/v1/plans/tree", params={"unscheduled": "true", "date_from": "2026-12-01"},
    )).status_code == 400

    unassigned = await create_plan(app_client, headers, "cycle-free", title="独立计划")
    roots = await app_client.get("/api/v1/plans", params={"root_only": "true"})
    assert unassigned["id"] in {item["id"] for item in roots.json()["data"]["items"]}
    assert child["id"] in {item["id"] for item in roots.json()["data"]["items"]}
    unassigned_only = await app_client.get("/api/v1/plans", params={"unassigned": "true"})
    assert [item["id"] for item in unassigned_only.json()["data"]["items"]] == [unassigned["id"]]
