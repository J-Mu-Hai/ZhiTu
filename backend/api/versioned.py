"""Application boundary for /api/v1, including a separate OpenAPI document."""

from __future__ import annotations

import logging
from uuid import uuid4

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from backend.api.errors import register_exception_handlers
from backend.api.routes import (
    assets,
    diaries,
    growth_spaces,
    knowledge,
    memories,
    personal_plans,
    tags,
    v1_conversations,
    web_auth,
)
from backend.contracts.v1 import ApiFailure

logger = logging.getLogger(__name__)
v1 = FastAPI(title="知途 API V1", version="1.0", docs_url=None, redoc_url=None)
register_exception_handlers(v1, versioned=True)
_error_responses = {
    422: {"model": ApiFailure, "description": "请求字段不符合契约"},
    "default": {"model": ApiFailure, "description": "请求失败"},
}
v1.include_router(web_auth.router, responses=_error_responses)
v1.include_router(diaries.router, responses=_error_responses)
v1.include_router(growth_spaces.router, responses=_error_responses)
v1.include_router(knowledge.router, responses=_error_responses)
v1.include_router(personal_plans.router, responses=_error_responses)
v1.include_router(personal_plans.relations_router, responses=_error_responses)
v1.include_router(tags.router, responses=_error_responses)
v1.include_router(assets.router, responses=_error_responses)
v1.include_router(v1_conversations.router, responses=_error_responses)
v1.include_router(memories.router, responses=_error_responses)
v1.include_router(memories.options_router, responses=_error_responses)


def _error(request: Request, status: int, code: str, message: str, headers=None) -> JSONResponse:
    return JSONResponse(
        status_code=status,
        content={"error": {
            "code": code, "message": message, "request_id": request.state.request_id,
        }},
        headers=headers,
    )


@v1.middleware("http")
async def request_metadata(request: Request, call_next):
    request.state.request_id = uuid4().hex
    try:
        response = await call_next(request)
    except Exception:
        logger.exception("v1 request failed: %s", request.state.request_id)
        response = _error(request, 500, "INTERNAL_ERROR", "请求处理失败，请稍后重试。")
    response.headers["X-Request-ID"] = request.state.request_id
    response.headers["Cache-Control"] = "no-store"
    return response


@v1.exception_handler(HTTPException)
async def http_error(request: Request, exc: HTTPException) -> JSONResponse:
    code = "NOT_FOUND" if exc.status_code == 404 else f"HTTP_{exc.status_code}"
    return _error(request, exc.status_code, code, str(exc.detail), headers=exc.headers)
