"""Development-only sample data seeder. Refuses to run in production."""
import asyncio
from datetime import date
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from config import settings
from database import DATABASE_URL, Base
from models import User, Batch, TrialData, ChemicalAnalysis, FinalReport
from auth import hash_password


async def seed():
    if settings.is_production:
        raise RuntimeError(
            "seed.py is for local development only and cannot run in production. "
            "Use create_admin.py to provision an administrator securely."
        )

    engine = create_async_engine(DATABASE_URL)
    async_session = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    async with async_session() as db:
        from sqlalchemy import select
        existing = await db.execute(select(User))
        if existing.scalars().first():
            print("Database already seeded. Skipping.")
            await engine.dispose()
            return

        admin = User(username="admin@biophyto.test", hashed_password=hash_password("password123"), role="ADMIN")
        db.add(admin)
        await db.flush()

        batch1 = Batch(
            batch_code="PHY-2024-09",
            plant_species="Lactuca sativa",
            start_date=date(2024, 9, 1),
            status="SAFE",
            user_id=admin.id,
        )
        batch2 = Batch(
            batch_code="PHY-X9",
            plant_species="Brassica rapa",
            start_date=date(2024, 10, 15),
            status="TOXIC",
            user_id=admin.id,
        )
        db.add_all([batch1, batch2])
        await db.flush()

        trials = [
            TrialData(batch_id=batch1.id, treatment_ratio="Control", day_number=5, germ_count=100, root_length=12.0, shoot_height=15.2),
            TrialData(batch_id=batch1.id, treatment_ratio="100% Compost", day_number=5, germ_count=96, root_length=11.5, shoot_height=14.8),
            TrialData(batch_id=batch1.id, treatment_ratio="Control", day_number=10, germ_count=100, root_length=14.2, shoot_height=18.1),
            TrialData(batch_id=batch1.id, treatment_ratio="100% Compost", day_number=10, germ_count=98, root_length=13.8, shoot_height=17.5),
            TrialData(batch_id=batch2.id, treatment_ratio="Control", day_number=5, germ_count=100, root_length=12.1, shoot_height=14.5),
            TrialData(batch_id=batch2.id, treatment_ratio="100% Compost", day_number=5, germ_count=20, root_length=2.1, shoot_height=4.5),
        ]
        db.add_all(trials)

        chem1 = ChemicalAnalysis(batch_id=batch1.id, ph=6.8, ec=2.1, cn_ratio=15.5, chromium_mg_kg=12.0, ecoli_present=False, salmonella_present=False)
        chem2 = ChemicalAnalysis(batch_id=batch2.id, ph=8.5, ec=4.2, cn_ratio=35.0, chromium_mg_kg=85.0, ecoli_present=True, salmonella_present=True)
        db.add_all([chem1, chem2])

        report1 = FinalReport(batch_id=batch1.id, gi_index=92.0, inhibition_pct=8.0, r_squared=0.942, verdict="SAFE")
        report2 = FinalReport(batch_id=batch2.id, gi_index=3.5, inhibition_pct=96.5, r_squared=0.12, verdict="TOXIC")
        db.add_all([report1, report2])

        await db.commit()
        print("Development database seeded successfully.")

    await engine.dispose()


if __name__ == "__main__":
    asyncio.run(seed())
