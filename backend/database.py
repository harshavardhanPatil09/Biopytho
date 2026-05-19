from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import DeclarativeBase, sessionmaker
import os

# Use SQLite for development (easy, no setup)
# Set DATABASE_URL env var to use PostgreSQL: postgresql+asyncpg://user:pass@localhost/db
USE_SQLITE = os.getenv("DATABASE_URL", "").strip() == ""

if USE_SQLITE:
    # SQLite with aiosqlite driver
    DATABASE_URL = "sqlite+aiosqlite:///./biophyto.db"
else:
    DATABASE_URL = os.getenv("DATABASE_URL", "postgresql+asyncpg://postgres:postgres@localhost:5432/biophyto")

engine = create_async_engine(
    DATABASE_URL,
    echo=False,
    connect_args={"timeout": 10} if "sqlite" in DATABASE_URL else {}
)

async_session = sessionmaker(
    engine, class_=AsyncSession, expire_on_commit=False
)


class Base(DeclarativeBase):
    pass


async def get_db():
    async with async_session() as session:
        yield session
