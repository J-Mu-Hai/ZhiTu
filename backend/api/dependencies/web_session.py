"""Cookie credentials and CSRF enforcement for the same-origin Web API."""

from __future__ import annotations

import hmac
from typing import Annotated

from fastapi import Depends, Request, Security
from fastapi.security import APIKeyCookie
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.dependencies.auth import AuthContext, resolve_auth_context
from backend.core.config import settings
from backend.db.session import get_db
from backend.services.errors import DomainError, Unauthenticated

SESSION_COOKIE = "zhitu_v1_session"
COOKIE_PATH = "/api/v1"
_SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}
_cookie = APIKeyCookie(name=SESSION_COOKIE, auto_error=False)


class BrowserRequestForbidden(DomainError):
    code = "BROWSER_REQUEST_FORBIDDEN"
    http_status = 403


def csrf_token(session_token: str) -> str:
    return hmac.digest(session_token.encode("utf-8"), b"zhitu-v1-csrf", "sha256").hex()


def require_web_origin(request: Request) -> None:
    if request.headers.get("origin") not in settings.v1_web_origin_list:
        raise BrowserRequestForbidden("此请求来自未允许的页面来源。")


def require_csrf(request: Request, session_token: str) -> None:
    supplied = request.headers.get("x-csrf-token", "")
    if not hmac.compare_digest(supplied.encode("utf-8"), csrf_token(session_token).encode("ascii")):
        raise BrowserRequestForbidden("安全校验已失效，请刷新页面后重试。")


async def get_web_auth_context(
    request: Request,
    token: Annotated[str | None, Security(_cookie)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> AuthContext:
    if not token:
        raise Unauthenticated("需要登录。")
    if request.method not in _SAFE_METHODS:
        require_web_origin(request)
        require_csrf(request, token)
    return await resolve_auth_context(db, token, web_session=True)
