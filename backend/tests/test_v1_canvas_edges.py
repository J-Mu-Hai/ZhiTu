"""Versioned canvas edges: validation, scope and deletion."""

from backend.tests.test_v1_api import ACCOUNT, ORIGIN, reset_registration_throttle  # noqa: F401
from backend.tests.test_v1_canvas_layout import create_node, create_space, register


async def test_edges_cross_canvases_and_edit_label(app_client):
    headers = await register(app_client, "edge-cross@example.com")
    space_id, root_id = await create_space(app_client, headers, "edge-cross-space", "跨层空间")
    await create_node(app_client, headers, root_id, "cross-a", "根节点")
    grouped_node = await create_node(app_client, headers, root_id, "cross-b", "子节点")
    nodes = {node["title"]: node for node in grouped_node.json()["data"]["nodes"]}
    canvas = await app_client.get(f"/api/v1/canvases/{root_id}")
    grouped = await app_client.post(
        f"/api/v1/canvases/{root_id}/group",
        json={"title": "跨层子空间", "node_ids": [nodes["子节点"]["id"]]},
        headers={**headers, "If-Match": canvas.headers["ETag"]},
    )
    assert grouped.status_code == 201, grouped.text
    subspace = next(node for node in grouped.json()["data"]["nodes"] if node["node_type"] == "subspace")
    child_id = subspace["child_canvas_id"]

    created = await app_client.post(
        f"/api/v1/canvases/{root_id}/edges",
        json={
            "source_node_id": nodes["根节点"]["id"],
            "target_node_id": nodes["子节点"]["id"],
            "label": "跨层关联",
        },
        headers=headers,
    )
    assert created.status_code == 201, created.text
    edge = created.json()["data"]
    assert edge["line_style"] == "solid"
    assert edge["source_node_title"] == "根节点"
    assert edge["target_node_title"] == "子节点"
    assert edge["target_canvas_id"] == child_id
    assert edge["source_canvas_id"] == root_id

    # Each canvas lists the edge with a remote stub for the hidden endpoint.
    root_edges = (await app_client.get(f"/api/v1/canvases/{root_id}")).json()["data"]["edges"]
    assert [(item["id"], item["target_canvas_id"]) for item in root_edges] == [(edge["id"], child_id)]
    child_edges = (await app_client.get(f"/api/v1/canvases/{child_id}")).json()["data"]["edges"]
    assert [(item["id"], item["source_canvas_id"]) for item in child_edges] == [(edge["id"], root_id)]

    edited = await app_client.patch(
        f"/api/v1/edges/{edge['id']}",
        json={"label": "改后的关联", "relation_type": "directed", "line_style": "dashed"},
        headers=headers,
    )
    assert edited.status_code == 200, edited.text
    assert edited.json()["data"]["label"] == "改后的关联"
    assert edited.json()["data"]["relation_type"] == "directed"
    reread = (await app_client.get(f"/api/v1/canvases/{root_id}")).json()["data"]["edges"]
    assert reread[0]["label"] == "改后的关联"
    assert reread[0]["line_style"] == "dashed"

    options = await app_client.get(f"/api/v1/workspaces/{space_id}/nodes")
    assert {(item["title"], item["canvas_id"]) for item in options.json()["data"]} == {
        ("根节点", root_id), ("子节点", child_id), ("跨层子空间", root_id),
    }

    other_headers = await register(app_client, "edge-cross-other@example.com")
    assert (await app_client.patch(
        f"/api/v1/edges/{edge['id']}", json={"label": "越权"}, headers=other_headers,
    )).status_code == 404
    assert (await app_client.get(
        f"/api/v1/workspaces/{space_id}/nodes", headers=other_headers,
    )).status_code == 404


async def test_edges_are_validated_scoped_and_persisted(app_client):
    headers = await register(app_client, "edge-owner@example.com")
    _, canvas_id = await create_space(app_client, headers, "edge-space", "连线空间")
    await create_node(app_client, headers, canvas_id, "edge-a", "节点 A")
    second = await create_node(app_client, headers, canvas_id, "edge-b", "节点 B")
    nodes = {node["title"]: node for node in second.json()["data"]["nodes"]}
    source, target = nodes["节点 A"]["id"], nodes["节点 B"]["id"]
    path = f"/api/v1/canvases/{canvas_id}/edges"

    created = await app_client.post(
        path,
        json={"source_node_id": source, "target_node_id": target, "label": "依赖", "relation_type": "directed"},
        headers=headers,
    )
    assert created.status_code == 201, created.text
    edge = created.json()["data"]
    assert edge["label"] == "依赖"
    assert edge["relation_type"] == "directed"
    assert (edge["source_node_id"], edge["target_node_id"]) == (source, target)

    canvas = await app_client.get(f"/api/v1/canvases/{canvas_id}")
    assert canvas.json()["data"]["edges"][0]["id"] == edge["id"]

    duplicate = await app_client.post(
        path,
        json={"source_node_id": source, "target_node_id": target, "relation_type": "directed"},
        headers=headers,
    )
    assert duplicate.status_code == 409
    assert duplicate.json()["error"]["code"] == "EDGE_EXISTS"

    reverse_directed = await app_client.post(
        path,
        json={"source_node_id": target, "target_node_id": source, "relation_type": "directed"},
        headers=headers,
    )
    assert reverse_directed.status_code == 201

    related = await app_client.post(
        path,
        json={"source_node_id": source, "target_node_id": target, "relation_type": "related"},
        headers=headers,
    )
    assert related.status_code == 201
    related_reverse = await app_client.post(
        path,
        json={"source_node_id": target, "target_node_id": source, "relation_type": "related"},
        headers=headers,
    )
    assert related_reverse.status_code == 409

    self_loop = await app_client.post(
        path,
        json={"source_node_id": source, "target_node_id": source},
        headers=headers,
    )
    assert self_loop.status_code == 400
    assert self_loop.json()["error"]["code"] == "INVALID_INPUT"

    _, other_canvas = await create_space(app_client, headers, "edge-other-space", "另一个空间")
    foreign = await create_node(app_client, headers, other_canvas, "edge-foreign", "外部节点")
    foreign_id = foreign.json()["data"]["nodes"][0]["id"]
    cross = await app_client.post(
        path,
        json={"source_node_id": source, "target_node_id": foreign_id},
        headers=headers,
    )
    assert cross.status_code == 404

    deleted = await app_client.delete(f"/api/v1/edges/{edge['id']}", headers=headers)
    assert deleted.status_code == 204
    reread = await app_client.get(f"/api/v1/canvases/{canvas_id}")
    assert edge["id"] not in {item["id"] for item in reread.json()["data"]["edges"]}
    assert (await app_client.delete(f"/api/v1/edges/{edge['id']}", headers=headers)).status_code == 404

    other_headers = await register(app_client, "edge-other@example.com")
    assert (await app_client.get(f"/api/v1/canvases/{canvas_id}")).status_code == 404
    denied_create = await app_client.post(
        path,
        json={"source_node_id": source, "target_node_id": target, "relation_type": "related"},
        headers=other_headers,
    )
    assert denied_create.status_code == 404
    denied_delete = await app_client.delete(
        f"/api/v1/edges/{related.json()['data']['id']}", headers=other_headers,
    )
    assert denied_delete.status_code == 404
