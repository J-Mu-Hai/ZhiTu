"""User-defined diary tags: normalization, assignment, filtering and deletion."""

from backend.tests.test_v1_api import ACCOUNT, ORIGIN, reset_registration_throttle  # noqa: F401


async def register(app_client, email: str) -> dict[str, str]:
    response = await app_client.post(
        "/api/v1/auth/register", json={**ACCOUNT, "email": email}, headers=ORIGIN,
    )
    assert response.status_code == 201, response.text
    return {**ORIGIN, "X-CSRF-Token": response.json()["data"]["csrf_token"]}


async def create_tag(app_client, headers, name: str, color: str | None = None) -> dict:
    response = await app_client.post(
        "/api/v1/tags", json={"name": name, "color": color}, headers=headers,
    )
    assert response.status_code == 201, response.text
    return response.json()["data"]


async def create_diary(app_client, headers, key: str, **body) -> dict:
    response = await app_client.post(
        "/api/v1/diaries", json={"title": key, "content": "", "diary_date": "2026-12-04", **body},
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()["data"]


def ids(response) -> set[str]:
    return {item["id"] for item in response.json()["data"]["items"]}


async def test_tags_are_normalized_assigned_filtered_and_deleted(app_client):
    headers = await register(app_client, "tag-owner@example.com")
    study = await create_tag(app_client, headers, "学习", "#336699")
    life = await create_tag(app_client, headers, "生活")
    duplicate = await app_client.post("/api/v1/tags", json={"name": " 学习 "}, headers=headers)
    assert duplicate.status_code == 409
    assert duplicate.json()["error"]["code"] == "TAG_EXISTS"

    first = await create_diary(
        app_client, headers, "diary-one", content="## 学习笔记", tag_ids=[study["id"], life["id"]],
    )
    second = await create_diary(app_client, headers, "diary-two", content="生活随笔", tag_ids=[study["id"]])
    third = await create_diary(app_client, headers, "diary-three", content="无关正文", title="无关标题")
    assert {tag["name"] for tag in first["tags"]} == {"学习", "生活"}

    by_study = await app_client.get("/api/v1/diaries", params={"tag_ids": [study["id"]]})
    assert ids(by_study) == {first["id"], second["id"]}
    by_both = await app_client.get("/api/v1/diaries", params={"tag_ids": [study["id"], life["id"]]})
    assert ids(by_both) == {first["id"]}
    by_content = await app_client.get("/api/v1/diaries", params={"q": "随笔"})
    assert ids(by_content) == {second["id"]}
    by_tag_name = await app_client.get("/api/v1/diaries", params={"q": "生活"})
    assert ids(by_tag_name) == {first["id"], second["id"]}
    assert third["id"] not in ids(by_tag_name)

    count_page = (await app_client.get("/api/v1/tags")).json()["data"]["items"]
    counts = {tag["name"]: tag["diary_count"] for tag in count_page}
    assert counts["学习"] == 2
    assert counts["生活"] == 1

    path = f"/api/v1/diaries/{first['id']}"
    replaced = await app_client.patch(
        path, json={"tag_ids": [life["id"]]}, headers={**headers, "If-Match": '"1"'},
    )
    assert replaced.status_code == 200, replaced.text
    assert {tag["name"] for tag in replaced.json()["data"]["tags"]} == {"生活"}
    cleared = await app_client.patch(
        path, json={"tag_ids": []}, headers={**headers, "If-Match": '"2"'},
    )
    assert cleared.status_code == 200
    assert cleared.json()["data"]["tags"] == []

    renamed = await app_client.patch(
        f"/api/v1/tags/{study['id']}", json={"name": "学习计划", "color": "#112233"}, headers=headers,
    )
    assert renamed.status_code == 200
    reread_second = await app_client.get(f"/api/v1/diaries/{second['id']}")
    assert [tag["name"] for tag in reread_second.json()["data"]["tags"]] == ["学习计划"]

    removed = await app_client.delete(f"/api/v1/tags/{life['id']}", headers=headers)
    assert removed.status_code == 204
    assert (await app_client.get(f"/api/v1/diaries/{first['id']}")).json()["data"]["tags"] == []
    assert (await app_client.get(f"/api/v1/diaries/{second['id']}")).status_code == 200
    assert (await app_client.delete(f"/api/v1/tags/{life['id']}", headers=headers)).status_code == 404

    other_headers = await register(app_client, "tag-other@example.com")
    assert (await app_client.get(f"/api/v1/diaries/{first['id']}")).status_code == 404
    denied = await app_client.post(
        "/api/v1/diaries",
        json={"title": "越权标签", "content": "", "diary_date": "2026-12-04", "tag_ids": [study["id"]]},
        headers={**other_headers, "Idempotency-Key": "foreign-tag"},
    )
    assert denied.status_code == 404


async def test_diary_search_can_match_a_tag_name_that_is_not_in_the_body(app_client):
    headers = await register(app_client, "tag-search@example.com")
    tag = await create_tag(app_client, headers, "标签检索")
    diary = await create_diary(
        app_client, headers, "tag-search-diary", title="无关标题", content="无关正文",
        tag_ids=[tag["id"]],
    )
    found = await app_client.get("/api/v1/diaries", params={"q": "标签检索"})
    assert ids(found) == {diary["id"]}
    missing = await app_client.get("/api/v1/diaries", params={"q": "不存在的词"})
    assert ids(missing) == set()
