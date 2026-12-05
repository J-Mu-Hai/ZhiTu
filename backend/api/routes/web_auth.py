"""Session entry points for the first versioned browser client."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.dependencies.auth import AuthContext, client_ip
from backend.api.dependencies.web_session import (
    COOKIE_PATH,
    SESSION_COOKIE,
    csrf_token,
    get_web_auth_context,
    require_csrf,
    require_web_origin,
)
from backend.contracts.v1 import (
    CsrfToken,
    Data,
    ProfilePatch,
    SettingsPatch,
    WebLogin,
    WebRegister,
    WebSession,
    WebSettings,
    WebUser,
)
from backend.core.config import settings
from backend.core.throttle import FailureThrottle
from backend.db.models import User
from backend.db.session import get_db
from backend.services import auth_service
from backend.services.auth_service import IssuedSession
from backend.services.errors import RateLimited

router = APIRouter()
Db = Annotated[AsyncSession, Depends(get_db)]
WebAuth = Annotated[AuthContext, Depends(get_web_auth_context)]
REGISTER_THROTTLE = FailureThrottle(
    limit=settings.register_throttle_limit, window_seconds=15 * 60,
)


def _session_response(response: Response, issued: IssuedSession) -> Data[WebSession]:
    response.set_cookie(
        SESSION_COOKIE,
        issued.token,
        expires=issued.session.expires_at,
        path=COOKIE_PATH,
        httponly=True,
        secure=not settings.is_development,
        samesite="lax",
    )
    return Data(data=WebSession(
        user=WebUser.model_validate(issued.user),
        csrf_token=csrf_token(issued.token),
    ))


@router.post("/auth/register", status_code=201, dependencies=[Depends(require_web_origin)])
async def register(
    payload: WebRegister, request: Request, response: Response, db: Db,
) -> Data[WebSession]:
    ip = client_ip(request)
    throttle_key = f"register:{ip or '-'}"
    retry_after = REGISTER_THROTTLE.retry_after(throttle_key)
    if retry_after is not None:
        raise RateLimited("注册尝试过于频繁，请稍后再试。", retryAfterSeconds=round(retry_after, 1))
    REGISTER_THROTTLE.record_failure(throttle_key)
    issued = await auth_service.register(
        db, email=payload.email, password=payload.password, display_name=payload.display_name,
        timezone="Asia/Shanghai", user_agent=request.headers.get("user-agent"), ip=ip,
        web_session=True,
    )
    return _session_response(response, issued)


@router.post("/auth/login", dependencies=[Depends(require_web_origin)])
async def login(
    payload: WebLogin, request: Request, response: Response, db: Db,
) -> Data[WebSession]:
    issued = await auth_service.login_with_throttle(
        db, email=payload.email, password=payload.password,
        user_agent=request.headers.get("user-agent"), ip=client_ip(request), web_session=True,
    )
    return _session_response(response, issued)


@router.get("/auth/csrf")
async def read_csrf(request: Request, _context: WebAuth) -> Data[CsrfToken]:
    return Data(data=CsrfToken(csrf_token=csrf_token(request.cookies[SESSION_COOKIE])))


@router.post("/auth/logout", status_code=204, dependencies=[Depends(require_web_origin)])
async def logout(request: Request, db: Db) -> Response:
    response = Response(status_code=204)
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        require_csrf(request, token)
        await auth_service.logout_by_token(db, token, web_session=True)
    response.delete_cookie(
        SESSION_COOKIE, path=COOKIE_PATH, httponly=True,
        secure=not settings.is_development, samesite="lax",
    )
    return response


@router.get("/me")
async def me(context: WebAuth) -> Data[WebUser]:
    return Data(data=WebUser.model_validate(context.account))


@router.patch("/me")
async def patch_me(payload: ProfilePatch, context: WebAuth, db: Db) -> Data[WebUser]:
    user = await auth_service.update_profile(db, context.account, payload.model_dump())
    return Data(data=WebUser.model_validate(user))


def _settings_for(user: User) -> WebSettings:
    return WebSettings.model_validate({**(user.web_settings or {}), "timezone": user.timezone})


@router.get("/me/settings")
async def read_settings(context: WebAuth) -> Data[WebSettings]:
    return Data(data=_settings_for(context.account))


@router.patch("/me/settings")
async def patch_settings(payload: SettingsPatch, context: WebAuth, db: Db) -> Data[WebSettings]:
    user = await auth_service.update_web_settings(
        db, context.account, payload.model_dump(exclude_unset=True),
    )
    return Data(data=_settings_for(user))
