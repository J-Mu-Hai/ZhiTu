"""Private local asset storage and content sniffing."""

from __future__ import annotations

from hashlib import sha256
from io import BytesIO
from pathlib import Path
from uuid import UUID, uuid4
from zipfile import BadZipFile, ZipFile

from backend.core.config import settings
from backend.services.errors import DomainError

_MAGIC = (
    (b"\x89PNG\r\n\x1a\n", "image/png", ".png"),
    (b"\xff\xd8\xff", "image/jpeg", ".jpg"),
    (b"GIF87a", "image/gif", ".gif"),
    (b"GIF89a", "image/gif", ".gif"),
    (b"%PDF-", "application/pdf", ".pdf"),
)
_OFFICE = {
    "word/document.xml": ("application/vnd.openxmlformats-officedocument.wordprocessingml.document", ".docx"),
    "xl/workbook.xml": ("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ".xlsx"),
    "ppt/presentation.xml": ("application/vnd.openxmlformats-officedocument.presentationml.presentation", ".pptx"),
}


class AssetTypeUnsupported(DomainError):
    code = "ASSET_TYPE_UNSUPPORTED"
    http_status = 415


class AssetTooLarge(DomainError):
    code = "ASSET_TOO_LARGE"
    http_status = 413


class AssetInUse(DomainError):
    code = "ASSET_IN_USE"
    http_status = 409


def detect_type(data: bytes) -> tuple[str, str]:
    for magic, mime, suffix in _MAGIC:
        if data.startswith(magic):
            return mime, suffix
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp", ".webp"
    if data.startswith(b"PK\x03\x04"):
        try:
            with ZipFile(BytesIO(data)) as package:
                names = set(package.namelist())
                formats = [value for entry, value in _OFFICE.items() if entry in names]
                if ("[Content_Types].xml" in names and len(formats) == 1
                        and not any(name.lower().endswith("vbaproject.bin") for name in names)):
                    return formats[0]
        except (BadZipFile, UnicodeDecodeError):
            pass
    raise AssetTypeUnsupported("只支持 PNG、JPEG、GIF、WebP、PDF、DOCX、XLSX 和 PPTX 文件。")


def safe_filename(name: str | None) -> str:
    base = Path(name or "").name.strip()
    return (base or "file")[:255]


def store(data: bytes) -> tuple[str, str, int, str, Path]:
    if len(data) > settings.asset_max_bytes:
        raise AssetTooLarge("文件超过允许的大小。")
    mime, suffix = detect_type(data)
    storage_key = f"{uuid4().hex}{suffix}"
    directory = settings.resolved_asset_storage_dir
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / storage_key
    path.write_bytes(data)
    return storage_key, mime, len(data), sha256(data).hexdigest(), path


def path_for(storage_key: str) -> Path:
    if "/" in storage_key or "\\" in storage_key or storage_key.startswith("."):
        raise ValueError("invalid storage key")
    return settings.resolved_asset_storage_dir / storage_key


def download_url(asset_id: UUID) -> str:
    return f"/api/v1/assets/{asset_id}/download"
