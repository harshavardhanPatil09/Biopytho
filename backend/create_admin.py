"""
Secure one-time administrator provisioning CLI.

Usage:
    ADMIN_USERNAME=admin@example.com ADMIN_PASSWORD='StrongPassword123' python create_admin.py
Or run interactively without ADMIN_PASSWORD to be prompted safely.
"""
import asyncio
import getpass
import os
import sys
from sqlalchemy import select
from database import async_session, engine
from models import User
from auth import hash_password


def _validate_password(password: str) -> None:
    if len(password) < 8 or not any(c.isalpha() for c in password) or not any(c.isdigit() for c in password):
        raise ValueError("Password must be at least 8 characters and include at least one letter and one number.")


async def provision_admin(username: str, password: str) -> None:
    _validate_password(password)

    async with async_session() as db:
        result = await db.execute(select(User).where(User.username == username))
        user = result.scalar_one_or_none()
        if user:
            user.hashed_password = hash_password(password)
            user.role = "ADMIN"
            user.is_active = True
            print(f"Updated existing user '{username}' with active ADMIN role.")
        else:
            user = User(username=username, hashed_password=hash_password(password), role="ADMIN", is_active=True)
            db.add(user)
            print(f"Created new ADMIN user '{username}'.")
        await db.commit()

    await engine.dispose()


def main() -> int:
    username = os.environ.get("ADMIN_USERNAME", "").strip()
    if not username:
        username = input("Admin username/email: ").strip()
    if len(username) < 3:
        print("Error: username must be at least 3 characters.", file=sys.stderr)
        return 1

    password = os.environ.get("ADMIN_PASSWORD", "")
    if not password:
        password = getpass.getpass("Admin password (min 8 chars, letter + digit): ")
        confirm = getpass.getpass("Confirm admin password: ")
        if password != confirm:
            print("Error: passwords do not match.", file=sys.stderr)
            return 1

    try:
        asyncio.run(provision_admin(username, password))
    except ValueError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
