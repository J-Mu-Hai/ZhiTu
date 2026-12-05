"""Private asset upload, authorised download, sniffing and reference protection."""

import base64
from io import BytesIO
from zipfile import ZipFile

from backend.core.config import settings
from backend.tests.test_v1_api import ACCOUNT, ORIGIN, reset_registration_throttle  # noqa: F401

PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nE8AAAAASUVORK5CYII="
)


async def register(app_client, email: str) -> dict[str, str]:
    response = await app_client.post(
        "/api/v1/auth/register", json={**ACCOUNT, "email": email}, headers=ORIGIN,
    )
    assert response.status_code == 201, response.text
    return {**ORIGIN, "X-CSRF-Token": response.json()["data"]["csrf_token"]}


async def upload(app_client, headers, filename: str = "photo.png", data: bytes = PNG, mime: str = "image/png"):
    return await app_client.post(
        "/api/v1/assets", files={"file": (filename, data, mime)}, headers=headers,
    )


async def test_office_document_download_is_an_attachment(app_client, monkeypatch, tmp_path):
    monkeypatch.setattr(settings, "asset_storage_dir", str(tmp_path))
    headers = await register(app_client, "office-owner@example.com")
    data = BytesIO()
    with ZipFile(data, "w") as package:
        package.writestr("[Content_Types].xml", "<Types/>")
        package.writestr("word/document.xml", "<document/>")
    uploaded = await upload(app_client, headers, "notes.docx", data.getvalue(), "application/octet-stream")
    assert uploaded.status_code == 201, uploaded.text
    asset = uploaded.json()["data"]
    assert asset["mime_type"].endswith(".wordprocessingml.document")
    result = await app_client.get(asset["download_url"])
    assert result.content == data.getvalue()
    assert result.headers["content-disposition"].startswith("attachment")
    assert result.headers["x-content-type-options"] == "nosniff"


async def test_asset_upload_download_validation_and_ownership(app_client, monkeypatch, tmp_path):
    monkeypatch.setattr(settings, "asset_storage_dir", str(tmp_path))
    headers = await register(app_client, "asset-owner@example.com")
    uploaded = await upload(app_client, headers, "../../evil.png")
    assert uploaded.status_code == 201, uploaded.text
    asset = uploaded.json()["data"]
    assert asset["file_name"] == "evil.png"
    assert asset["mime_type"] == "image/png"
    assert asset["size_bytes"] == len(PNG)
    assert asset["download_url"] == f"/api/v1/assets/{asset['id']}/download"

    metadata = await app_client.get(f"/api/v1/assets/{asset['id']}")
    assert metadata.json()["data"] == asset
    download = await app_client.get(asset["download_url"])
    assert download.status_code == 200
    assert download.content == PNG
    assert download.headers["content-type"].startswith("image/png")
    assert "inline" in download.headers["content-disposition"].lower()

    unsupported = await upload(app_client, headers, "note.txt", b"hello", "text/plain")
    assert unsupported.status_code == 415
    assert unsupported.json()["error"]["code"] == "ASSET_TYPE_UNSUPPORTED"

    monkeypatch.setattr(settings, "asset_max_bytes", 10)
    too_large = await upload(app_client, headers)
    assert too_large.status_code == 413
    assert too_large.json()["error"]["code"] == "ASSET_TOO_LARGE"
    monkeypatch.setattr(settings, "asset_max_bytes", 20 * 1024 * 1024)

    unused = await upload(app_client, headers)
    unused_id = unused.json()["data"]["id"]
    assert (await app_client.delete(f"/api/v1/assets/{unused_id}", headers=headers)).status_code == 204
    assert (await app_client.get(f"/api/v1/assets/{unused_id}")).status_code == 404

    other_headers = await register(app_client, "asset-other@example.com")
    assert (await app_client.get(f"/api/v1/assets/{asset['id']}")).status_code == 404
    assert (await app_client.get(asset["download_url"])).status_code == 404
    assert (await app_client.delete(f"/api/v1/assets/{asset['id']}", headers=other_headers)).status_code == 404


async def test_canvas_image_and_file_nodes_reference_assets(app_client, monkeypatch, tmp_path):
    monkeypatch.setattr(settings, "asset_storage_dir", str(tmp_path))
    headers = await register(app_client, "asset-node@example.com")
    image_asset = (await upload(app_client, headers)).json()["data"]
    pdf_asset = (await upload(app_client, headers, "doc.pdf", b"%PDF-1.4\n%%EOF\n", "application/pdf")).json()["data"]
    space = await app_client.post(
        "/api/v1/workspaces", json={"name": "资产节点空间"},
        headers={**headers, "Idempotency-Key": "asset-node-space"},
    )
    canvas_id = space.json()["data"]["root_canvas_id"]
    path = f"/api/v1/canvases/{canvas_id}"
    etag = (await app_client.get(path)).headers["ETag"]

    image_node = await app_client.post(
        path + "/nodes",
        json={"title": "图片节点", "type": "image", "asset_id": image_asset["id"]},
        headers={**headers, "Idempotency-Key": "image-node", "If-Match": etag},
    )
    assert image_node.status_code == 201, image_node.text
    image_entry = image_node.json()["data"]["nodes"][0]
    assert image_entry["node_type"] == "image"
    assert image_entry["asset_id"] == image_asset["id"]

    file_node = await app_client.post(
        path + "/nodes",
        json={"title": "文件节点", "type": "file", "asset_id": pdf_asset["id"]},
        headers={**headers, "Idempotency-Key": "file-node", "If-Match": image_node.headers["ETag"]},
    )
    assert file_node.status_code == 201, file_node.text
    file_entry = next(node for node in file_node.json()["data"]["nodes"] if node["title"] == "文件节点")
    assert file_entry["node_type"] == "file"
    assert file_entry["asset_id"] == pdf_asset["id"]

    wrong_type = await app_client.post(
        path + "/nodes",
        json={"title": "假图片", "type": "image", "asset_id": pdf_asset["id"]},
        headers={**headers, "Idempotency-Key": "wrong-type", "If-Match": file_node.headers["ETag"]},
    )
    assert wrong_type.status_code == 400
    missing_asset = await app_client.post(
        path + "/nodes",
        json={"title": "没有文件", "type": "file"},
        headers={**headers, "Idempotency-Key": "missing-asset", "If-Match": file_node.headers["ETag"]},
    )
    assert missing_asset.status_code == 400

    in_use = await app_client.delete(f"/api/v1/assets/{image_asset['id']}", headers=headers)
    assert in_use.status_code == 409
    assert in_use.json()["error"]["code"] == "ASSET_IN_USE"
    assert (await app_client.delete(
        f"/api/v1/nodes/{image_entry['id']}", headers={**headers, "If-Match": '"1"'},
    )).status_code == 204
    assert (await app_client.delete(f"/api/v1/assets/{image_asset['id']}", headers=headers)).status_code == 204
    assert (await app_client.delete(
        f"/api/v1/nodes/{file_entry['id']}", headers={**headers, "If-Match": '"1"'},
    )).status_code == 204
    assert (await app_client.delete(f"/api/v1/assets/{pdf_asset['id']}", headers=headers)).status_code == 204


async def test_asset_in_use_is_protected_until_diary_reference_is_removed(app_client, monkeypatch, tmp_path):
    monkeypatch.setattr(settings, "asset_storage_dir", str(tmp_path))
    headers = await register(app_client, "asset-reference@example.com")
    asset = (await upload(app_client, headers)).json()["data"]
    diary = await app_client.post(
        "/api/v1/diaries",
        json={
            "title": "引用文件", "content": f"![图片]({asset['download_url']})",
            "diary_date": "2026-12-04",
        },
        headers={**headers, "Idempotency-Key": "asset-diary"},
    )
    assert diary.status_code == 201, diary.text

    protected = await app_client.delete(f"/api/v1/assets/{asset['id']}", headers=headers)
    assert protected.status_code == 409
    assert protected.json()["error"]["code"] == "ASSET_IN_USE"

    removed = await app_client.delete(
        f"/api/v1/diaries/{diary.json()['data']['id']}", headers={**headers, "If-Match": '"1"'},
    )
    assert removed.status_code == 204
    assert (await app_client.delete(f"/api/v1/assets/{asset['id']}", headers=headers)).status_code == 204
