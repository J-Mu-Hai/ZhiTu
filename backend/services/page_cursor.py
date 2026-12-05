"""Signed keyset cursors bound to the requesting user and query filters."""

import base64
import binascii
import hmac
import json
from collections.abc import Callable

from backend.contracts.v1 import Page
from backend.core.config import settings
from backend.services.errors import InvalidInput


def _signature(content: bytes) -> bytes:
    secret = settings.app_secret_key.encode("utf-8")
    if not settings.is_development and len(secret) < 32:
        raise RuntimeError("APP_SECRET_KEY must contain at least 32 bytes for signed cursors")
    return hmac.digest(secret, b"zhitu-v1-cursor:" + content, "sha256")


def encode_cursor(*, scope: str, position: list[str]) -> str:
    content = json.dumps([scope, position], separators=(",", ":")).encode("utf-8")
    return base64.urlsafe_b64encode(_signature(content) + content).decode("ascii").rstrip("=")


def decode_cursor(cursor: str, *, scope: str) -> list[str]:
    try:
        if len(cursor) > 4096:
            raise ValueError
        raw = base64.b64decode(cursor + "=" * (-len(cursor) % 4), altchars=b"-_", validate=True)
        signature, content = raw[:32], raw[32:]
        if not hmac.compare_digest(signature, _signature(content)):
            raise ValueError
        saved_scope, position = json.loads(content)
        if saved_scope != scope or not isinstance(position, list):
            raise ValueError
        if not position or not all(isinstance(item, str) for item in position):
            raise ValueError
    except (TypeError, ValueError, binascii.Error) as exc:
        raise InvalidInput("分页游标无效或与当前查询条件不匹配。") from exc
    return position


def build_keyset_page[T](
    rows: list[T], *, limit: int, scope: str, position_of: Callable[[T], list[str]],
) -> Page[T]:
    """The caller reads up to limit + 1 rows in a stable order with a unique tie-breaker."""
    items = rows[:limit]
    next_cursor = None
    if len(rows) > limit:
        next_cursor = encode_cursor(scope=scope, position=position_of(items[-1]))
    return Page(items=items, next_cursor=next_cursor)
