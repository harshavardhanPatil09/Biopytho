from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy import event, text
from config import settings

DATABASE_URL = settings.DATABASE_URL

engine = create_async_engine(
    DATABASE_URL,
    echo=False,
    connect_args={"timeout": 15} if "sqlite" in DATABASE_URL else {},
)

if "sqlite" in DATABASE_URL:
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
    """Safely create tables and add missing columns/indexes without destroying existing data."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

        if "sqlite" in DATABASE_URL:
            async def _existing_cols(table_name: str) -> set[str]:
                res = await conn.execute(text(f"PRAGMA table_info({table_name})"))
                return {row[1] for row in res.fetchall()}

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

            # Ensure helpful indexes exist
            await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_batches_user_id ON batches (user_id)"))
            await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_batches_start_date ON batches (start_date)"))
            await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_trial_data_batch_id ON trial_data (batch_id)"))
            await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_trial_data_day_number ON trial_data (day_number)"))
