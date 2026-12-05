"""Versioned canvas layout: geometry persistence, versioning and ownership."""

from uuid import uuid4

from backend.tests.test_v1_api import ACCOUNT, ORIGIN, reset_registration_throttle  # noqa: F401


async def register(app_client, email: str) -> dict[str, str]:
    response = await app_client.post(
        "/api/v1/auth/register", json={**ACCOUNT, "email": email}, headers=ORIGIN,
    )
    assert response.status_code == 201, response.text
    return {**ORIGIN, "X-CSRF-Token": response.json()["data"]["csrf_token"]}


async def create_space(app_client, headers, key: str, name: str = "画布空间") -> tuple[str, str]:
    response = await app_client.post(
        "/api/v1/workspaces", json={"name": name}, headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    data = response.json()["data"]
    return data["id"], data["root_canvas_id"]


async def create_node(app_client, headers, canvas_id: str, key: str, title: str):
    path = f"/api/v1/canvases/{canvas_id}"
    canvas = await app_client.get(path)
    assert canvas.status_code == 200
    response = await app_client.post(
        path + "/nodes", json={"title": title},
        headers={**headers, "Idempotency-Key": key, "If-Match": canvas.headers["ETag"]},
    )
    assert response.status_code == 201, response.text
    return response


async def test_empty_subspace_directory_and_confirmed_recursive_deletion(app_client):
    headers = await register(app_client, "directory-owner@example.com")
    space_id, root_id = await create_space(app_client, headers, "tree-space")
    path = f"/api/v1/canvases/{root_id}"
    canvas = await app_client.get(path)
    subspace = await app_client.post(
        path + "/nodes", json={"title": "资料", "type": "subspace", "x": -120, "y": -90},
        headers={**headers, "Idempotency-Key": "empty-child", "If-Match": canvas.headers["ETag"]},
    )
    assert subspace.status_code == 201, subspace.text
    parent = subspace.json()["data"]["nodes"][0]
    child_id = parent["child_canvas_id"]
    assert child_id and (parent["x"], parent["y"]) == (-120, -90)
    note = await create_node(app_client, headers, child_id, "nested-note", "旧标题")
    node = note.json()["data"]["nodes"][0]
    rename = await app_client.patch(
        f"/api/v1/nodes/{node['id']}", json={"title": "新标题"},
        headers={**headers, "If-Match": f'"{node["revision"]}"'},
    )
    assert rename.status_code == 200, rename.text
    directory = (await app_client.get(f"/api/v1/workspaces/{space_id}/nodes")).json()["data"]
    assert any(item["id"] == parent["id"] and item["child_canvas_id"] == child_id for item in directory)
    assert any(item["title"] == "新标题" and item["canvas_id"] == child_id for item in directory)

    remove_headers = {**headers, "If-Match": subspace.headers["ETag"]}
    rejected = await app_client.post(
        path + "/delete-nodes", json={"node_ids": [parent["id"]]}, headers=remove_headers,
    )
    assert rejected.status_code == 409, rejected.text
    removed = await app_client.post(
        path + "/delete-nodes", json={"node_ids": [parent["id"]], "confirmed_descendants": 1},
        headers=remove_headers,
    )
    assert removed.status_code == 200, removed.text
    assert removed.json()["data"]["nodes"] == []
    assert (await app_client.get(f"/api/v1/canvases/{child_id}")).status_code == 404


async def test_ungroup_keeps_nested_node_id_in_parent(app_client):
    headers = await register(app_client, "ungroup-owner@example.com")
    _, root_id = await create_space(app_client, headers, "ungroup-space")
    path = f"/api/v1/canvases/{root_id}"
    root = await app_client.get(path)
    subspace = await app_client.post(
        path + "/nodes", json={"title": "资料", "type": "subspace", "x": -120, "y": -90},
        headers={**headers, "Idempotency-Key": "ungroup-child", "If-Match": root.headers["ETag"]},
    )
    parent = subspace.json()["data"]["nodes"][0]
    child = await create_node(app_client, headers, parent["child_canvas_id"], "ungroup-note", "阅读笔记")
    note = child.json()["data"]["nodes"][0]
    result = await app_client.post(
        path + f"/ungroup/{parent['id']}", headers={**headers, "If-Match": subspace.headers["ETag"]},
    )
    assert result.status_code == 200, result.text
    [restored] = result.json()["data"]["nodes"]
    assert restored["id"] == note["id"]
    assert (restored["x"], restored["y"]) == (-80, -50)
    assert (await app_client.get(f"/api/v1/canvases/{parent['child_canvas_id']}")).status_code == 404


async def test_canvas_layout_persists_geometry_and_protects_canvas_version(app_client):
    headers = await register(app_client, "layout-owner@example.com")
    _, canvas_id = await create_space(app_client, headers, "layout-space")
    first = await create_node(app_client, headers, canvas_id, "node-one", "第一节点")
    first_data = first.json()["data"]["nodes"][0]
    assert (first_data["x"], first_data["y"]) == (40.0, 40.0)
    assert (first_data["width"], first_data["height"]) == (220.0, 160.0)
    assert first.headers["ETag"] == '"2"'

    second = await create_node(app_client, headers, canvas_id, "node-two", "第二节点")
    second_data = next(node for node in second.json()["data"]["nodes"] if node["title"] == "第二节点")
    assert second_data["x"] == 280.0
    assert second.headers["ETag"] == '"3"'

    path = f"/api/v1/canvases/{canvas_id}/layout"
    moved = await app_client.post(
        path,
        json={"changes": [
            {"node_id": first_data["id"], "x": 120.5, "y": 96.25},
        ]},
        headers={**headers, "If-Match": '"3"'},
    )
    assert moved.status_code == 200, moved.text
    assert moved.headers["ETag"] == '"4"'
    assert moved.json()["data"]["revision"] == 4
    positions = {node["id"]: (node["x"], node["y"]) for node in moved.json()["data"]["nodes"]}
    assert positions[first_data["id"]] == (120.5, 96.25)

    reread = await app_client.get(f"/api/v1/canvases/{canvas_id}")
    reread_positions = {node["id"]: (node["x"], node["y"]) for node in reread.json()["data"]["nodes"]}
    assert reread_positions[first_data["id"]] == (120.5, 96.25)

    stale = await app_client.post(
        path, json={"changes": [{"node_id": first_data["id"], "x": 1, "y": 2}]},
        headers={**headers, "If-Match": '"3"'},
    )
    assert stale.status_code == 412
    assert stale.json()["error"]["code"] == "REVISION_CONFLICT"

    missing = await app_client.post(
        path, json={"changes": [{"node_id": first_data["id"], "x": 1, "y": 2}]}, headers=headers,
    )
    assert missing.status_code == 428

    duplicate = await app_client.post(
        path,
        json={"changes": [
            {"node_id": first_data["id"], "x": 1, "y": 2},
            {"node_id": first_data["id"], "x": 3, "y": 4},
        ]},
        headers={**headers, "If-Match": '"4"'},
    )
    assert duplicate.status_code == 400
    assert duplicate.json()["error"]["code"] == "INVALID_INPUT"

    unknown = await app_client.post(
        path, json={"changes": [{"node_id": str(uuid4()), "x": 1, "y": 2}]},
        headers={**headers, "If-Match": '"4"'},
    )
    assert unknown.status_code == 404

    other_headers = await register(app_client, "layout-other@example.com")
    denied = await app_client.post(
        path, json={"changes": [{"node_id": first_data["id"], "x": 9, "y": 9}]},
        headers={**other_headers, "If-Match": '"4"'},
    )
    assert denied.status_code == 404


async def test_layout_persists_resized_geometry_and_rejects_tiny_sizes(app_client):
    headers = await register(app_client, "layout-resize@example.com")
    _, canvas_id = await create_space(app_client, headers, "resize-space", "缩放空间")
    created = await create_node(app_client, headers, canvas_id, "resize-node", "可缩放节点")
    node = created.json()["data"]["nodes"][0]
    path = f"/api/v1/canvases/{canvas_id}/layout"

    resized = await app_client.post(
        path,
        json={"changes": [{
            "node_id": node["id"], "x": node["x"], "y": node["y"],
            "width": 360, "height": 240,
        }]},
        headers={**headers, "If-Match": created.headers["ETag"]},
    )
    assert resized.status_code == 200, resized.text
    updated = resized.json()["data"]["nodes"][0]
    assert (updated["width"], updated["height"]) == (360.0, 240.0)
    reread = (await app_client.get(f"/api/v1/canvases/{canvas_id}")).json()["data"]["nodes"][0]
    assert (reread["width"], reread["height"]) == (360.0, 240.0)

    # A position-only change leaves the stored size alone.
    moved = await app_client.post(
        path, json={"changes": [{"node_id": node["id"], "x": 10, "y": 20}]},
        headers={**headers, "If-Match": resized.headers["ETag"]},
    )
    assert moved.status_code == 200
    after_move = moved.json()["data"]["nodes"][0]
    assert (after_move["width"], after_move["height"]) == (360.0, 240.0)

    tiny = await app_client.post(
        path,
        json={"changes": [{"node_id": node["id"], "x": 10, "y": 20, "width": 10, "height": 20}]},
        headers={**headers, "If-Match": moved.headers["ETag"]},
    )
    assert tiny.status_code == 422


async def test_layout_rejects_a_node_from_another_canvas(app_client):
    headers = await register(app_client, "layout-cross@example.com")
    _, first_canvas = await create_space(app_client, headers, "first-space", "第一个空间")
    _, second_canvas = await create_space(app_client, headers, "second-space", "第二个空间")
    foreign = await create_node(app_client, headers, second_canvas, "foreign-node", "别的画布节点")
    foreign_id = foreign.json()["data"]["nodes"][0]["id"]

    path = f"/api/v1/canvases/{first_canvas}/layout"
    response = await app_client.post(
        path, json={"changes": [{"node_id": foreign_id, "x": 10, "y": 20}]},
        headers={**headers, "If-Match": '"1"'},
    )
    assert response.status_code == 404
    # The foreign canvas is untouched.
    reread = await app_client.get(f"/api/v1/canvases/{second_canvas}")
    assert reread.json()["data"]["nodes"][0]["x"] == 40.0


async def test_group_creates_a_nested_canvas_and_preserves_node_content(app_client):
    headers = await register(app_client, "group-owner@example.com")
    _, canvas_id = await create_space(app_client, headers, "group-space", "分组空间")
    await create_node(app_client, headers, canvas_id, "group-one", "节点一")
    second = await create_node(app_client, headers, canvas_id, "group-two", "节点二")
    nodes = {node["title"]: node for node in second.json()["data"]["nodes"]}
    canvas = await app_client.get(f"/api/v1/canvases/{canvas_id}")
    assert canvas.headers["ETag"] == '"3"'

    grouped = await app_client.post(
        f"/api/v1/canvases/{canvas_id}/group",
        json={"title": "子空间", "node_ids": [nodes["节点一"]["id"], nodes["节点二"]["id"]]},
        headers={**headers, "If-Match": '"3"'},
    )
    assert grouped.status_code == 201, grouped.text
    assert grouped.headers["ETag"] == '"4"'
    parent_nodes = grouped.json()["data"]["nodes"]
    assert len(parent_nodes) == 1
    subspace = parent_nodes[0]
    assert subspace["node_type"] == "subspace"
    assert subspace["child_canvas_id"]
    assert (subspace["x"], subspace["y"]) == (40.0, 40.0)
    child_id = subspace["child_canvas_id"]

    child = await app_client.get(f"/api/v1/canvases/{child_id}")
    assert child.headers["ETag"] == '"2"'
    child_data = child.json()["data"]
    assert child_data["parent_canvas_id"] == canvas_id
    moved = {node["title"]: node for node in child_data["nodes"]}
    assert set(moved) == {"节点一", "节点二"}
    assert (moved["节点一"]["x"], moved["节点一"]["y"]) == (24.0, 24.0)
    assert moved["节点二"]["x"] == 264.0
    assert moved["节点一"]["content_id"] == nodes["节点一"]["content_id"]
    assert moved["节点一"]["markdown"] == nodes["节点一"]["markdown"]

    stale = await app_client.post(
        f"/api/v1/canvases/{canvas_id}/group",
        json={"title": "重复分组", "node_ids": [subspace["id"]]},
        headers={**headers, "If-Match": '"3"'},
    )
    assert stale.status_code == 412

    empty = await app_client.post(
        f"/api/v1/canvases/{canvas_id}/group", json={"title": "空分组", "node_ids": []},
        headers={**headers, "If-Match": '"4"'},
    )
    assert empty.status_code == 422

    # A second level proves the parent chain is not limited to one level.
    grandchild = await app_client.post(
        f"/api/v1/canvases/{child_id}/group",
        json={"title": "孙空间", "node_ids": [moved["节点一"]["id"]]},
        headers={**headers, "If-Match": '"2"'},
    )
    assert grandchild.status_code == 201, grandchild.text
    grandchild_subspace = next(
        node for node in grandchild.json()["data"]["nodes"] if node["node_type"] == "subspace"
    )
    grandchild_id = grandchild_subspace["child_canvas_id"]
    assert grandchild_id
    grandchild_data = (await app_client.get(f"/api/v1/canvases/{grandchild_id}")).json()["data"]
    assert grandchild_data["parent_canvas_id"] == child_id
    assert [node["title"] for node in grandchild_data["nodes"]] == ["节点一"]

    other_headers = await register(app_client, "group-other@example.com")
    assert (await app_client.get(f"/api/v1/canvases/{child_id}")).status_code == 404
    denied = await app_client.post(
        f"/api/v1/canvases/{canvas_id}/group",
        json={"title": "越权分组", "node_ids": [subspace["id"]]},
        headers={**other_headers, "If-Match": '"4"'},
    )
    assert denied.status_code == 404


async def test_shared_content_copy_delete_and_subspace_protection(app_client):
    headers = await register(app_client, "node-owner@example.com")
    _, canvas_id = await create_space(app_client, headers, "node-space", "节点空间")
    first = await create_node(app_client, headers, canvas_id, "node-a", "节点 A")
    first_node = first.json()["data"]["nodes"][0]
    assert first_node["revision"] == 1

    shared = await app_client.post(
        f"/api/v1/canvases/{canvas_id}/nodes",
        json={"title": "共享节点", "content_id": first_node["content_id"]},
        headers={**headers, "Idempotency-Key": "shared-node", "If-Match": first.headers["ETag"]},
    )
    assert shared.status_code == 201, shared.text
    shared_nodes = {node["title"]: node for node in shared.json()["data"]["nodes"]}
    assert shared_nodes["共享节点"]["content_id"] == first_node["content_id"]
    assert shared_nodes["共享节点"]["markdown"] == first_node["markdown"]

    edited = await app_client.patch(
        f"/api/v1/contents/{first_node['content_id']}", json={"markdown": "改后的共享正文"},
        headers={**headers, "If-Match": '"1"'},
    )
    assert edited.status_code == 200
    reread = (await app_client.get(f"/api/v1/canvases/{canvas_id}")).json()["data"]
    markdowns = {node["title"]: node["markdown"] for node in reread["nodes"]}
    assert markdowns == {"节点 A": "改后的共享正文", "共享节点": "改后的共享正文"}

    assert (await app_client.delete(
        f"/api/v1/nodes/{first_node['id']}", headers={**headers, "If-Match": '"1"'},
    )).status_code == 204
    after_delete = (await app_client.get(f"/api/v1/canvases/{canvas_id}")).json()["data"]
    assert [node["title"] for node in after_delete["nodes"]] == ["共享节点"]
    assert after_delete["nodes"][0]["markdown"] == "改后的共享正文"

    current_etag = (await app_client.get(f"/api/v1/canvases/{canvas_id}")).headers["ETag"]
    invalid_copy = await app_client.post(
        f"/api/v1/canvases/{canvas_id}/nodes",
        json={"title": "坏引用", "content_id": str(uuid4())},
        headers={**headers, "Idempotency-Key": "bad-content", "If-Match": current_etag},
    )
    assert invalid_copy.status_code == 404
    both = await app_client.post(
        f"/api/v1/canvases/{canvas_id}/nodes",
        json={"title": "坏提交", "markdown": "x", "content_id": first_node["content_id"]},
        headers={**headers, "Idempotency-Key": "both-content", "If-Match": current_etag},
    )
    assert both.status_code == 400

    stale = await app_client.delete(
        f"/api/v1/nodes/{shared_nodes['共享节点']['id']}", headers={**headers, "If-Match": '"9"'},
    )
    assert stale.status_code == 412
    assert (await app_client.delete(
        f"/api/v1/nodes/{shared_nodes['共享节点']['id']}", headers={**headers, "If-Match": '"1"'},
    )).status_code == 204

    # Group one node, then prove a non-empty subspace cannot be deleted.
    group_node = await create_node(app_client, headers, canvas_id, "node-group", "待分组")
    group_id = group_node.json()["data"]["nodes"][0]["id"]
    current = await app_client.get(f"/api/v1/canvases/{canvas_id}")
    grouped = await app_client.post(
        f"/api/v1/canvases/{canvas_id}/group", json={"title": "保护子空间", "node_ids": [group_id]},
        headers={**headers, "If-Match": current.headers["ETag"]},
    )
    assert grouped.status_code == 201, grouped.text
    subspace = next(node for node in grouped.json()["data"]["nodes"] if node["node_type"] == "subspace")
    protected = await app_client.delete(
        f"/api/v1/nodes/{subspace['id']}", headers={**headers, "If-Match": '"1"'},
    )
    assert protected.status_code == 409
    assert protected.json()["error"]["code"] == "SUBSPACE_NOT_EMPTY"
    child = (await app_client.get(f"/api/v1/canvases/{subspace['child_canvas_id']}")).json()["data"]
    child_node = child["nodes"][0]
    assert (await app_client.delete(
        f"/api/v1/nodes/{child_node['id']}", headers={**headers, "If-Match": '"1"'},
    )).status_code == 204
    assert (await app_client.delete(
        f"/api/v1/nodes/{subspace['id']}", headers={**headers, "If-Match": '"1"'},
    )).status_code == 204
    assert (await app_client.get(f"/api/v1/canvases/{subspace['child_canvas_id']}")).status_code == 404

    surviving = await create_node(app_client, headers, canvas_id, "node-other", "别人的节点")
    surviving_id = surviving.json()["data"]["nodes"][0]["id"]
    other_headers = await register(app_client, "node-other@example.com")
    # The registration above switched the cookie; deletion through the other account is a 404.
    assert (await app_client.delete(
        f"/api/v1/nodes/{surviving_id}", headers={**other_headers, "If-Match": '"1"'},
    )).status_code == 404


async def test_move_nodes_back_to_parent_rejects_cycles_and_cross_space(app_client):
    headers = await register(app_client, "move-owner@example.com")
    _, root_id = await create_space(app_client, headers, "move-space", "移动空间")
    node = await create_node(app_client, headers, root_id, "move-a", "可移动节点")
    node_id = node.json()["data"]["nodes"][0]["id"]
    grouped = await app_client.post(
        f"/api/v1/canvases/{root_id}/group", json={"title": "移动子空间", "node_ids": [node_id]},
        headers={**headers, "If-Match": node.headers["ETag"]},
    )
    assert grouped.status_code == 201, grouped.text
    subspace = next(item for item in grouped.json()["data"]["nodes"] if item["node_type"] == "subspace")
    child_id = subspace["child_canvas_id"]
    child = await app_client.get(f"/api/v1/canvases/{child_id}")
    assert child.headers["ETag"] == '"2"'

    moved = await app_client.post(
        f"/api/v1/canvases/{child_id}/move-nodes",
        json={"target_canvas_id": root_id, "positions": [{"node_id": node_id, "x": 120, "y": 80}]},
        headers={**headers, "If-Match": '"2"'},
    )
    assert moved.status_code == 200, moved.text
    assert moved.headers["ETag"] == '"3"'
    assert moved.json()["data"]["source"]["nodes"] == []
    target_nodes = {item["title"]: item for item in moved.json()["data"]["target"]["nodes"]}
    assert target_nodes["可移动节点"]["x"] == 120.0
    assert target_nodes["可移动节点"]["y"] == 80.0

    # Moving a subspace node into its own child canvas is a cycle.
    root = await app_client.get(f"/api/v1/canvases/{root_id}")
    cycle = await app_client.post(
        f"/api/v1/canvases/{root_id}/move-nodes",
        json={"target_canvas_id": child_id, "positions": [{"node_id": subspace["id"], "x": 0, "y": 0}]},
        headers={**headers, "If-Match": root.headers["ETag"]},
    )
    assert cycle.status_code == 400
    # A target in another space is rejected.
    _, other_root = await create_space(app_client, headers, "move-other-space", "别的空间")
    cross_space = await app_client.post(
        f"/api/v1/canvases/{root_id}/move-nodes",
        json={"target_canvas_id": other_root, "positions": [{"node_id": node_id, "x": 0, "y": 0}]},
        headers={**headers, "If-Match": root.headers["ETag"]},
    )
    assert cross_space.status_code == 400
    stale = await app_client.post(
        f"/api/v1/canvases/{root_id}/move-nodes",
        json={"target_canvas_id": child_id, "positions": [{"node_id": node_id, "x": 0, "y": 0}]},
        headers={**headers, "If-Match": '"1"'},
    )
    assert stale.status_code == 412

    other_headers = await register(app_client, "move-other@example.com")
    assert (await app_client.post(
        f"/api/v1/canvases/{root_id}/move-nodes",
        json={"target_canvas_id": child_id, "positions": [{"node_id": node_id, "x": 0, "y": 0}]},
        headers={**other_headers, "If-Match": root.headers["ETag"]},
    )).status_code == 404


async def test_group_rejects_a_node_from_another_canvas(app_client):
    headers = await register(app_client, "group-cross@example.com")
    _, first_canvas = await create_space(app_client, headers, "group-a", "A 空间")
    _, second_canvas = await create_space(app_client, headers, "group-b", "B 空间")
    foreign = await create_node(app_client, headers, second_canvas, "group-foreign", "外部节点")
    foreign_id = foreign.json()["data"]["nodes"][0]["id"]
    response = await app_client.post(
        f"/api/v1/canvases/{first_canvas}/group",
        json={"title": "非法分组", "node_ids": [foreign_id]},
        headers={**headers, "If-Match": '"1"'},
    )
    assert response.status_code == 404
