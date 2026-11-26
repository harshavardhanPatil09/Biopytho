from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy import event, text
from config import settings

DATABASE_URL = settings.async_database_url
IS_SQLITE = "sqlite" in DATABASE_URL.lower()

_engine_kwargs = {
    "echo": False,
}
if IS_SQLITE:
    _engine_kwargs["connect_args"] = {"timeout": 15}
else:
    _engine_kwargs.update(
        {
            "pool_pre_ping": True,
            "pool_size": 5,
            "max_overflow": 10,
            "pool_recycle": 1800,
        }
    )

engine = create_async_engine(DATABASE_URL, **_engine_kwargs)

if IS_SQLITE:
    @event.listens_for(engine.sync_engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

async_session = async_sessionmaker(
    engine, class_=AsyncSession, expire_on_commit=False
)


class Base(DeclarativeBase):
    pass


async def get_db():
    async with async_session() as session:
        yield session


async def run_migrations():
    """
    Development-only helper to initialize local SQLite schema.
    In production, Alembic (`alembic upgrade head`) is the sole authoritative schema migration mechanism.
    """
    if settings.is_production:
        return

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

        if IS_SQLITE:
            async def _existing_cols(table_name: str) -> set[str]:
                res = await conn.execute(text(f"PRAGMA table_info({table_name})"))
                return {row[1] for row in res.fetchall()}

            user_cols = await _existing_cols("users")
            if "is_active" not in user_cols:
                await conn.execute(text("ALTER TABLE users ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT 1"))

            batch_cols = await _existing_cols("batches")
            if "user_id" not in batch_cols:
                await conn.execute(text("ALTER TABLE batches ADD COLUMN user_id INTEGER REFERENCES users(id)"))
            if "notes" not in batch_cols:
                await conn.execute(text("ALTER TABLE batches ADD COLUMN notes TEXT"))
            if "created_at" not in batch_cols:
                await conn.execute(text("ALTER TABLE batches ADD COLUMN created_at DATETIME"))
            if "updated_at" not in batch_cols:
                await conn.execute(text("ALTER TABLE batches ADD COLUMN updated_at DATETIME"))

            trial_cols = await _existing_cols("trial_data")
            if "replicate" not in trial_cols:
                await conn.execute(text("ALTER TABLE trial_data ADD COLUMN replicate INTEGER DEFAULT 1"))
            if "seeds_total" not in trial_cols:
                await conn.execute(text("ALTER TABLE trial_data ADD COLUMN seeds_total INTEGER"))
            if "observation_date" not in trial_cols:
                await conn.execute(text("ALTER TABLE trial_data ADD COLUMN observation_date DATE"))
            if "created_at" not in trial_cols:
                await conn.execute(text("ALTER TABLE trial_data ADD COLUMN created_at DATETIME"))

            report_cols = await _existing_cols("final_reports")
            if "generated_at" not in report_cols:
                await conn.execute(text("ALTER TABLE final_reports ADD COLUMN generated_at DATETIME"))
            if "methodology_notes" not in report_cols:
                await conn.execute(text("ALTER TABLE final_reports ADD COLUMN methodology_notes TEXT"))

            # Backfill NULL batch ownership to first ADMIN user so legacy records remain manageable
            await conn.execute(text(
                "UPDATE batches SET user_id = (SELECT id FROM users WHERE role = 'ADMIN' ORDER BY id ASC LIMIT 1) "
                "WHERE user_id IS NULL"
            ))

            await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_batches_user_id ON batches (user_id)"))
            await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_batches_start_date ON batches (start_date)"))
            await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_trial_data_batch_id ON trial_data (batch_id)"))
            await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_trial_data_day_number ON trial_data (day_number)"))
