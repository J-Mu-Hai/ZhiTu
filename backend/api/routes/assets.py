"""Private asset upload, authorised download and reference-aware deletion."""

from __future__ import annotations

from urllib.parse import quote
from uuid import UUID

from fastapi import APIRouter, File, Response, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import or_, select

from backend.api.routes.web_auth import Db, WebAuth
from backend.contracts.v1 import AssetEntry, Data
from backend.db.models import Asset, CanvasContent, Diary, KnowledgeLibrary
from backend.services import asset_service
from backend.services.errors import NotFound

router = APIRouter(prefix="/assets")


def _entry(asset: Asset) -> AssetEntry:
    return AssetEntry(
        id=asset.id, file_name=asset.filename, mime_type=asset.mime_type,
        size_bytes=asset.size_bytes, created_at=asset.created_at,
        download_url=asset_service.download_url(asset.id),
    )


async def _read(db: Db, user_id: UUID, asset_id: UUID) -> Asset:
    asset = await db.scalar(select(Asset).where(Asset.id == asset_id, Asset.user_id == user_id))
    if asset is None:
        raise NotFound("没有找到该文件。")
    return asset


@router.post("", status_code=201)
async def upload_asset(
    db: Db, context: WebAuth, file: UploadFile = File(...),
) -> Data[AssetEntry]:
    data = await file.read()
    storage_key, mime, size, checksum, path = asset_service.store(data)
    asset = Asset(
        user_id=context.user.user_id, filename=asset_service.safe_filename(file.filename),
        mime_type=mime, size_bytes=size, storage_key=storage_key, checksum=checksum,
    )
    db.add(asset)
    try:
        await db.commit()
    except BaseException:
        path.unlink(missing_ok=True)
        await db.rollback()
        raise
    return Data(data=_entry(asset))


@router.get("/{asset_id}")
async def read_asset(asset_id: UUID, db: Db, context: WebAuth) -> Data[AssetEntry]:
    return Data(data=_entry(await _read(db, context.user.user_id, asset_id)))


@router.get("/{asset_id}/download")
async def download_asset(asset_id: UUID, db: Db, context: WebAuth) -> FileResponse:
    asset = await _read(db, context.user.user_id, asset_id)
    path = asset_service.path_for(asset.storage_key)
    if not path.is_file():
        raise NotFound("文件内容已不存在。")
    disposition = "inline" if asset.mime_type.startswith("image/") or asset.mime_type == "application/pdf" else "attachment"
    return FileResponse(
        path, media_type=asset.mime_type,
        headers={"Content-Disposition": f"{disposition}; filename*=UTF-8''{quote(asset.filename)}",
                 "X-Content-Type-Options": "nosniff"},
    )


@router.delete("/{asset_id}", status_code=204)
async def delete_asset(asset_id: UUID, db: Db, context: WebAuth) -> Response:
    asset = await _read(db, context.user.user_id, asset_id)
    url = asset_service.download_url(asset.id)
    diary_reference = await db.scalar(
        select(Diary.id).where(Diary.user_id == asset.user_id, Diary.content.contains(url)),
    )
    content_reference = await db.scalar(
        select(CanvasContent.id).where(
            CanvasContent.user_id == asset.user_id,
            or_(CanvasContent.asset_id == asset.id, CanvasContent.markdown.contains(url)),
        ),
    )
    library = await db.get(KnowledgeLibrary, asset.user_id)
    if library and any(url in block["text"] for block in library.state["blocks"]):
        raise asset_service.AssetInUse("文件仍被知识库引用。")
    if diary_reference is not None or content_reference is not None:
        raise asset_service.AssetInUse("文件仍被日记或画布内容引用。")
    await db.delete(asset)
    await db.commit()
    asset_service.path_for(asset.storage_key).unlink(missing_ok=True)
    return Response(status_code=204)
