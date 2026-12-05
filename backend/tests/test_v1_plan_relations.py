"""Plan dependency and association rules (ADR-010)."""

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


async def relate(app_client, headers, source: str, target: str, *, kind="depends_on", **extra):
    return await app_client.post(
        "/api/v1/plan-relations",
        json={"source_plan_id": source, "target_plan_id": target, "relation_type": kind, **extra},
        headers=headers,
    )


async def test_dependency_direction_duplicates_and_blocked_by(app_client):
    headers = await register(app_client, "relation-main@example.com")
    prerequisite = await create_plan(app_client, headers, "rel-pre", title="前置")
    follow_up = await create_plan(app_client, headers, "rel-post", title="后续")

    # `depends_on` reads source -> target: follow_up depends on prerequisite.
    created = await relate(app_client, headers, follow_up["id"], prerequisite["id"])
    assert created.status_code == 201, created.text
    relation = created.json()["data"]
    assert relation["source_plan_id"] == follow_up["id"]
    assert relation["target_plan_id"] == prerequisite["id"]
    assert relation["relation_type"] == "depends_on"
    assert relation["description"] is None

    duplicate = await relate(app_client, headers, follow_up["id"], prerequisite["id"])
    assert duplicate.status_code == 409
    assert duplicate.json()["error"]["code"] == "PLAN_RELATION_EXISTS"

    self_loop = await relate(app_client, headers, prerequisite["id"], prerequisite["id"])
    assert self_loop.status_code == 400
    assert self_loop.json()["error"]["code"] == "PLAN_DEPENDENCY_CYCLE"

    # The reverse direction is a real cycle, not a duplicate.
    reverse = await relate(app_client, headers, prerequisite["id"], follow_up["id"])
    assert reverse.status_code == 400
    assert reverse.json()["error"]["code"] == "PLAN_DEPENDENCY_CYCLE"

    read_follow = (await app_client.get(f"/api/v1/plans/{follow_up['id']}")).json()["data"]
    assert read_follow["blocked_by"] == [prerequisite["id"]]
    read_prerequisite = (await app_client.get(f"/api/v1/plans/{prerequisite['id']}")).json()["data"]
    assert read_prerequisite["blocked_by"] == []

    # Prompt-only: completing the follow-up before its prerequisite is allowed.
    completed_early = await app_client.patch(
        f"/api/v1/plans/{follow_up['id']}", json={"status": "completed"},
        headers={**headers, "If-Match": '"1"'},
    )
    assert completed_early.status_code == 200, completed_early.text

    finished = await app_client.patch(
        f"/api/v1/plans/{prerequisite['id']}", json={"status": "completed"},
        headers={**headers, "If-Match": '"1"'},
    )
    assert finished.status_code == 200
    unblocked = (await app_client.get(f"/api/v1/plans/{follow_up['id']}")).json()["data"]
    assert unblocked["blocked_by"] == []

    # Both endpoints are listed, and the relation can be described and removed.
    listed = await app_client.get(f"/api/v1/plans/{follow_up['id']}/relations")
    assert [item["id"] for item in listed.json()["data"]] == [relation["id"]]
    described = await app_client.patch(
        f"/api/v1/plan-relations/{relation['id']}", json={"description": "先完成前置"},
        headers=headers,
    )
    assert described.status_code == 200
    assert described.json()["data"]["description"] == "先完成前置"
    assert (await app_client.delete(
        f"/api/v1/plan-relations/{relation['id']}", headers=headers,
    )).status_code == 204

    recreated = await relate(app_client, headers, follow_up["id"], prerequisite["id"])
    assert recreated.status_code == 201
    protected = await app_client.delete(
        f"/api/v1/plans/{prerequisite['id']}", headers={**headers, "If-Match": '"2"'},
    )
    assert protected.status_code == 409
    assert protected.json()["error"]["code"] == "PLAN_IN_USE"
    assert (await app_client.delete(
        f"/api/v1/plan-relations/{recreated.json()['data']['id']}", headers=headers,
    )).status_code == 204
    assert (await app_client.delete(
        f"/api/v1/plans/{prerequisite['id']}", headers={**headers, "If-Match": '"2"'},
    )).status_code == 204


async def test_dependency_chain_cycle_related_normalization_and_scope(app_client):
    headers = await register(app_client, "relation-chain@example.com")
    space_id = await create_space(app_client, headers, "rel-space", "关系空间")
    a = await create_plan(app_client, headers, "rel-a", title="A", workspace_id=space_id)
    b = await create_plan(app_client, headers, "rel-b", title="B", workspace_id=space_id)
    c = await create_plan(app_client, headers, "rel-c", title="C", workspace_id=space_id)
    external = await create_plan(app_client, headers, "rel-ext", title="外部")

    assert (await relate(app_client, headers, a["id"], b["id"])).status_code == 201
    assert (await relate(app_client, headers, b["id"], c["id"])).status_code == 201
    cycle = await relate(app_client, headers, c["id"], a["id"])
    assert cycle.status_code == 400
    assert cycle.json()["error"]["code"] == "PLAN_DEPENDENCY_CYCLE"
    # The rejected edge did not land.
    a_relations = (await app_client.get(f"/api/v1/plans/{a['id']}/relations")).json()["data"]
    assert {(item["source_plan_id"], item["target_plan_id"]) for item in a_relations} == {
        (a["id"], b["id"]),
    }

    # Cross-space dependencies are allowed; the space query shows its own edges
    # and lets the UI resolve the external endpoint by ID.
    cross = await relate(app_client, headers, external["id"], a["id"])
    assert cross.status_code == 201
    scoped = await app_client.get("/api/v1/plan-relations", params={"workspace_id": space_id})
    assert {(item["source_plan_id"], item["target_plan_id"])
            for item in scoped.json()["data"]["items"]} == {(a["id"], b["id"]), (b["id"], c["id"])}
    external_edges = await app_client.get(
        "/api/v1/plan-relations", params={"plan_id": external["id"]},
    )
    assert [item["target_plan_id"] for item in external_edges.json()["data"]["items"]] == [a["id"]]

    # `related` is undirected: a reversed submit is the same row.
    first = await relate(app_client, headers, a["id"], c["id"], kind="related")
    assert first.status_code == 201, first.text
    endpoint_ids = sorted([a["id"], c["id"]])
    assert [first.json()["data"]["source_plan_id"], first.json()["data"]["target_plan_id"]] == endpoint_ids
    reversed_related = await relate(app_client, headers, c["id"], a["id"], kind="related")
    assert reversed_related.status_code == 409
    assert reversed_related.json()["error"]["code"] == "PLAN_RELATION_EXISTS"
    # Associations never create dependency cycles and never show as blockers.
    a_entry = (await app_client.get(f"/api/v1/plans/{a['id']}")).json()["data"]
    assert a_entry["blocked_by"] == [b["id"]]

    # Associations do not participate in dependency cycle detection: adding
    # related edges around the dependency chain is fine.
    assert (await relate(app_client, headers, c["id"], b["id"], kind="related")).status_code == 201


async def test_relation_ownership_and_invalid_plans(app_client):
    headers = await register(app_client, "relation-owner@example.com")
    mine = await create_plan(app_client, headers, "rel-mine", title="我的计划")
    other_headers = await register(app_client, "relation-other@example.com")
    theirs = await create_plan(app_client, other_headers, "rel-theirs", title="别人的计划")

    # The cookie now belongs to the other account; my plan is invisible.
    denied = await relate(app_client, other_headers, theirs["id"], mine["id"])
    assert denied.status_code == 404
    assert (await app_client.get(f"/api/v1/plans/{mine['id']}/relations")).status_code == 404

    owner_edge = await relate(app_client, other_headers, theirs["id"], theirs["id"])
    assert owner_edge.status_code == 400

    headers = await register(app_client, "relation-owner2@example.com")
    first = await create_plan(app_client, headers, "rel-owner-a", title="甲")
    second = await create_plan(app_client, headers, "rel-owner-b", title="乙")
    relation = (await relate(app_client, headers, first["id"], second["id"])).json()["data"]
    other_headers = await register(app_client, "relation-other2@example.com")
    assert (await app_client.patch(
        f"/api/v1/plan-relations/{relation['id']}", json={"description": "越权"},
        headers=other_headers,
    )).status_code == 404
    assert (await app_client.delete(
        f"/api/v1/plan-relations/{relation['id']}", headers=other_headers,
    )).status_code == 404
    assert (await app_client.get(
        "/api/v1/plan-relations", params={"plan_id": first["id"]},
    )).json()["data"]["items"] == []
