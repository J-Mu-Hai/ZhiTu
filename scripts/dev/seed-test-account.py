"""开发用:直接播种一个测试账号(绕过注册接口的邮箱/密码强度校验)。

仅供本地 `data/zhitu_dev.db` 使用,绝不要在线上库上跑。

用法:
    python scripts/dev/seed-test-account.py                 # 默认 test / 123
    python scripts/dev/seed-test-account.py --login me --password 12345678

登录标识走 users.email 字段 —— 注册/登录接口只接受**邮箱**或**11 位大陆手机号**,
像 "test" 这样的短标识接口层是注册不进来的,所以测试账号只能这样直接写库。
"""

from __future__ import annotations

import argparse
import asyncio
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from sqlalchemy import select  # noqa: E402

from backend.core.security import hash_password, normalize_email  # noqa: E402
from backend.db.models.user import User  # noqa: E402
from backend.db.session import SessionLocal  # noqa: E402


async def upsert(login: str, password: str, display_name: str) -> str:
    email = normalize_email(login)
    async with SessionLocal() as session:
        existing = (
            await session.execute(select(User).where(User.email == email))
        ).scalar_one_or_none()
        if existing is not None:
            existing.password_hash = hash_password(password)
            existing.display_name = display_name
            existing.is_active = True
            await session.commit()
            return f"已更新既有账号:{email}"

        session.add(
            User(
                email=email,
                password_hash=hash_password(password),
                display_name=display_name,
                timezone="Asia/Shanghai",
            )
        )
        await session.commit()
        return f"已创建账号:{email}"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--login", default="test", help="登录标识(邮箱或手机号)")
    parser.add_argument("--password", default="123")
    parser.add_argument("--name", default="测试账号")
    args = parser.parse_args()

    result = asyncio.run(upsert(args.login, args.password, args.name))
    print(result)
    print(f"登录标识:{args.login}")
    print(f"密码:{args.password}")


if __name__ == "__main__":
    main()
