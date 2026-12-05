"""HTTP precondition and idempotency headers for versioned resource routes."""

import re
from typing import Annotated

from fastapi import Header

from backend.services.errors import DomainError, InvalidInput


class PreconditionRequired(DomainError):
    code = "PRECONDITION_REQUIRED"
    http_status = 428


def revision_etag(revision: int) -> str:
    return f'"{revision}"'


def expected_revision(if_match: Annotated[str | None, Header()] = None) -> int:
    if if_match is None:
        raise PreconditionRequired("保存时需要提供当前记录的版本。")
    match = re.fullmatch(r'"(0|[1-9][0-9]{0,9})"', if_match.strip())
    if match is None:
        raise InvalidInput('If-Match 必须包含一个强版本标记，例如 "12"。')
    return int(match[1])


def idempotency_key(
    idempotency_key: Annotated[str, Header(min_length=1, max_length=128, pattern=r"^[!-~]+$")],
) -> str:
    return idempotency_key
