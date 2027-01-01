from copy import deepcopy

from backend.tests.test_v1_memories import (  # noqa: F401
    create_space,
    register,
    reset_registration_throttle,
)

PATH = "/api/v1/knowledge"
BOX = {"x": 0, "y": 0, "height": 140, "width": 280}
LIBRARY = {
    "books": [{"id": "b", "title": "知途"}],
    "sections": [{"id": "s", "title": "学习", "book": "b"}],
    "pages": [{"id": "p", "section": "s", "title": "启动"}],
    "blocks": [{"id": "item", "page": "p", "place": "p", "text": "正文", "canvas": BOX, "graph": BOX}],
    "current": "p", "links": [],
}


async def test_private_library_and_revisions(app_client):
    headers = await register(app_client, "library@example.com")
    assert (await app_client.get(PATH)).headers["etag"] == '"0"'
    assert (await app_client.put(PATH, json=LIBRARY, headers=headers)).status_code == 428
    headers["If-Match"] = '"0"'
    response = await app_client.put(PATH, json=LIBRARY, headers=headers)
    assert response.headers["etag"] == '"1"'
    assert (await app_client.put(PATH, json=LIBRARY, headers=headers)).status_code == 412
    headers["If-Match"] = '"1"'
    bad = deepcopy(LIBRARY)
    bad["pages"][0]["parent"] = "p"
    assert (await app_client.put(PATH, json=bad, headers=headers)).status_code == 422
    bad = deepcopy(LIBRARY)
    bad["blocks"][0]["ref"] = "missing"
    assert (await app_client.put(PATH, json=bad, headers=headers)).status_code == 422
    assert (await app_client.get(PATH)).json()["data"] == LIBRARY
    app_client.cookies.clear()
    await register(app_client, "other-library@example.com")
    assert (await app_client.get(PATH)).json()["data"] is None


async def test_node_colors_are_independent_of_content_and_each_other(app_client):
    headers = await register(app_client, "node-colors@example.com")
    _, canvas = await create_space(app_client, headers, "颜色")
    response = await app_client.post(
        f"/api/v1/canvases/{canvas}/nodes", json={"title": "节点", "markdown": "原文"},
        headers={**headers, "Idempotency-Key": "color", "If-Match": '"1"'},
    )
    node = response.json()["data"]["nodes"][0]
    assert node["color"] is None
    path = "/api/v1/nodes/" + node["id"]
    version = {**headers, "If-Match": '"1"'}
    assert (await app_client.patch(path, json={"color": "#abc"}, headers=version)).status_code == 422
    colored = await app_client.patch(path, json={"color": "蓝"}, headers=version)
    assert colored.json()["data"]["nodes"][0]["color"] == "蓝"
    assert (await app_client.patch(path, json={"color": None}, headers=version)).status_code == 412
    renamed = await app_client.patch(path, json={"title": "新名称"}, headers={**headers, "If-Match": '"2"'})
    updated = renamed.json()["data"]["nodes"][0]
    assert updated["color"] == "蓝"
    assert updated["content_revision"] == node["content_revision"]

    library = deepcopy(LIBRARY)
    block = library["blocks"][0]
    block.update(text="原文", color="红", source={
        "content": node["content_id"], "canvas": canvas, "node": node["id"],
        "version": node["content_revision"], "shared": True,
    })
    library["blocks"].append({**LIBRARY["blocks"][0], "id": "ref", "ref": "item", "color": "绿"})
    saved = await app_client.put(PATH, json=library, headers={**headers, "If-Match": '"0"'})
    assert saved.status_code == 200, saved.text
    cleared = await app_client.patch(path, json={"color": None}, headers={**headers, "If-Match": '"3"'})
    assert cleared.json()["data"]["nodes"][0]["color"] is None
    blocks = (await app_client.get(PATH)).json()["data"]["blocks"]
    assert [b["color"] for b in blocks] == ["红", "绿"]


async def test_shared_content_updates_and_rollback(app_client):
    headers = await register(app_client, "share-library@example.com")
    _, canvas = await create_space(app_client, headers, "成长")
    response = await app_client.post(
        f"/api/v1/canvases/{canvas}/nodes", json={"title": "笔记", "markdown": "原文"},
        headers={**headers, "Idempotency-Key": "knowledge", "If-Match": '"1"'},
    )
    node = response.json()["data"]["nodes"][0]
    payload = deepcopy(LIBRARY)
    block = payload["blocks"][0]
    block["source"] = {"content": node["content_id"], "canvas": canvas, "node": node["id"],
                       "version": node["content_revision"], "shared": True}
    headers["If-Match"] = '"0"'
    saved = await app_client.put(PATH, json=payload, headers=headers)
    assert saved.status_code == 200, saved.text
    block["source"]["version"] = saved.json()["data"]["item"]
    block["text"] = "冲突写入"
    assert (await app_client.put(PATH, json=payload, headers=headers)).status_code == 412
    assert (await app_client.get(PATH)).json()["data"]["blocks"][0]["text"] == "正文"
    headers["If-Match"] = '"2"'
    response = await app_client.patch(
        "/api/v1/contents/" + node["content_id"], json={"markdown": "来自成长空间"}, headers=headers,
    )
    assert response.status_code == 200
    assert (await app_client.get(PATH)).json()["data"]["blocks"][0]["text"] == "来自成长空间"


async def test_knowledge_attachment_protection(app_client, monkeypatch, tmp_path):
    from backend.core.config import settings
    from backend.tests.test_v1_assets import upload

    monkeypatch.setattr(settings, "asset_storage_dir", str(tmp_path))
    headers = await register(app_client, "library-asset@example.com")
    asset = (await upload(app_client, headers)).json()["data"]
    payload = deepcopy(LIBRARY)
    payload["blocks"][0]["text"] = f'![原件]({asset["download_url"]})'
    saved = await app_client.put(PATH, json=payload, headers={**headers, "If-Match": '"0"'})
    assert saved.status_code == 200
    deleted = await app_client.delete("/api/v1/assets/" + asset["id"], headers=headers)
    assert deleted.status_code == 409
    assert (await app_client.get(asset["download_url"])).status_code == 200


async def test_formula_and_interactive_demo_blocks(app_client):
    headers = await register(app_client, "library-teaching@example.com")
    payload = deepcopy(LIBRARY)
    payload["blocks"][0].update({"kind": "formula", "formula": "\\frac{a}{b}"})
    payload["blocks"].append({
        "id": "demo", "page": "p", "place": "p", "text": "交互演示", "kind": "demo",
        "html": "<button>点我</button>", "css": "button{color:purple}", "js": "// demo",
        "canvas": BOX, "graph": BOX,
    })
    payload["blocks"].append({
        "id": "titled", "page": "p", "place": "p", "title": "信息论", "text": "正文", "autoSize": True,
        "canvas": BOX, "graph": BOX,
    })
    headers["If-Match"] = '"0"'
    saved = await app_client.put(PATH, json=payload, headers=headers)
    assert saved.status_code == 200, saved.text
    blocks = (await app_client.get(PATH)).json()["data"]["blocks"]
    assert blocks[0]["kind"] == "formula"
    assert blocks[0]["formula"] == "\\frac{a}{b}"
    assert blocks[1]["kind"] == "demo"
    assert blocks[1]["html"] == "<button>点我</button>"
    assert blocks[1]["css"] == "button{color:purple}"
    assert blocks[1]["js"] == "// demo"
    assert blocks[2]["title"] == "信息论"
    assert blocks[2]["autoSize"] is True
    assert blocks[2]["text"] == "正文"
    invalid = deepcopy(payload)
    invalid["blocks"][0]["kind"] = "video"
    headers["If-Match"] = '"1"'
    assert (await app_client.put(PATH, json=invalid, headers=headers)).status_code == 422


async def test_connection_labels_do_not_determine_hierarchy(app_client):
    headers = await register(app_client, "labels@example.com")
    payload = deepcopy(LIBRARY)
    child = dict(payload["blocks"][0], id="child", parent="item", parentLabel="例子")
    payload["blocks"].append(child)
    payload["links"] = [{"id": "edge", "start": "child", "end": "item", "label": "包含"}]
    headers["If-Match"] = '"0"'
    assert (await app_client.put(PATH, json=payload, headers=headers)).status_code == 200
    assert (await app_client.get(PATH)).json()["data"] == payload
    payload["blocks"][0]["parent"] = "child"
    headers["If-Match"] = '"1"'
    assert (await app_client.put(PATH, json=payload, headers=headers)).status_code == 422


async def test_empty_book_and_logical_connections(app_client):
    headers = await register(app_client, "empty-book@example.com")
    data = deepcopy(LIBRARY)
    data["blocks"].append(dict(data["blocks"][0], id="another"))
    data["links"] = [{"id": "l", "start": "item", "end": "another", "logical": True, "label": "递进"}]
    headers["If-Match"] = '"0"'
    assert (await app_client.put(PATH, json=data, headers=headers)).status_code == 200
    assert (await app_client.get(PATH)).json()["data"] == data
    headers["If-Match"] = '"1"'
    data["current"] = ""
    data["emptySection"] = "s"
    assert (await app_client.put(PATH, json=data, headers=headers)).status_code == 422
    data.update(pages=[], blocks=[], links=[])
    assert (await app_client.put(PATH, json=data, headers=headers)).status_code == 200
    assert (await app_client.get(PATH)).json()["data"] == data


async def test_nested_regions_share_notes_and_reject_cycles(app_client):
    headers = await register(app_client, "regions@example.com")
    headers["If-Match"] = '"0"'
    data = deepcopy(LIBRARY)
    regions = [{"id": "outer", "title": "数学"}, {"id": "inner", "title": "熵", "parent": "outer"}]
    data["pages"][0].update(regions=regions, activeRegion="inner", canvas={"x": 10, "y": 20, "zoom": 0.01})
    data["blocks"][0]["region"] = "inner"
    response = await app_client.put(PATH, json=data, headers=headers)
    assert (await app_client.get(PATH)).json()["data"] == data
    headers["If-Match"] = response.headers["etag"]
    regions[0]["parent"] = "inner"
    assert (await app_client.put(PATH, json=data, headers=headers)).status_code == 422


async def test_space_ownership_cycles_and_foreign_source(app_client):
    headers = await register(app_client, "space-validation@example.com")
    _, canvas = await create_space(app_client, headers, "原文")
    response = await app_client.post(
        f"/api/v1/canvases/{canvas}/nodes", json={"title": "私有", "markdown": "原文"},
        headers={**headers, "Idempotency-Key": "foreign", "If-Match": '"1"'},
    )
    node = response.json()["data"]["nodes"][0]
    app_client.cookies.clear()
    headers = await register(app_client, "other-space@example.com")
    headers["If-Match"] = '"0"'
    data = deepcopy(LIBRARY)
    item = data["blocks"][0]
    item["source"] = {"content": node["content_id"], "canvas": canvas, "node": node["id"],
                      "version": node["content_revision"], "shared": True}
    assert (await app_client.put(PATH, json=data, headers=headers)).status_code in (400, 422)
    del item["source"]
    data["pages"].append({"id": "w", "title": "W", "section": "s", "parent": "p",
                          "regions": [{"id": "r", "title": "内部"}]})
    item["region"] = "r"
    assert (await app_client.put(PATH, json=data, headers=headers)).status_code == 400
    item.update(place="w", spatial=True)
    data["blocks"].append(dict(item, id="win", place="p", region="", window="w"))
    item["window"] = "p"
    assert (await app_client.put(PATH, json=data, headers=headers)).status_code == 400
    del item["window"]
    saved = await app_client.put(PATH, json=data, headers=headers)
    assert saved.status_code == 200, saved.text
    assert (await app_client.get(PATH)).json()["data"] == data
