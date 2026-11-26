from typing import List
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from auth import get_current_user, get_authorized_batch
from config import settings
from database import get_db
from models import Batch, TrialData, ChemicalAnalysis, User
from schemas import (
    BatchCreate,
    BatchUpdate,
    BatchOut,
    TrialDataCreate,
    TrialDataOut,
    ChemicalCreate,
    ChemicalOut,
)
from services.excel_parser import parse_excel, validate_upload_metadata, validate_excel_signature

router = APIRouter()


@router.get("/", response_model=List[BatchOut])
async def list_batches(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    stmt = select(Batch).order_by(Batch.id.desc())
    if current_user.role != "ADMIN":
        stmt = stmt.where(Batch.user_id == current_user.id)
    result = await db.execute(stmt)
    return result.scalars().all()


@router.get("/{batch_id}", response_model=BatchOut)
async def get_batch(
    batch_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return await get_authorized_batch(batch_id, db, current_user)


@router.post("/", response_model=BatchOut, status_code=status.HTTP_201_CREATED)
async def create_batch(
    data: BatchCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    existing = await db.execute(select(Batch).where(Batch.batch_code == data.batch_code))
    if existing.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Batch code '{data.batch_code}' already exists",
        )

    batch = Batch(**data.model_dump(), user_id=current_user.id)
    db.add(batch)
    await db.commit()
    await db.refresh(batch)
    return batch


@router.put("/{batch_id}", response_model=BatchOut)
async def update_batch(
    batch_id: int,
    data: BatchUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    batch = await get_authorized_batch(batch_id, db, current_user)
    updates = data.model_dump(exclude_unset=True)

    if "batch_code" in updates and updates["batch_code"] != batch.batch_code:
        existing = await db.execute(
            select(Batch).where(Batch.batch_code == updates["batch_code"], Batch.id != batch_id)
        )
        if existing.scalar_one_or_none():
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Batch code '{updates['batch_code']}' already exists",
            )

    for key, value in updates.items():
        setattr(batch, key, value)

    await db.commit()
    await db.refresh(batch)
    return batch


@router.delete("/{batch_id}")
async def delete_batch(
    batch_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    batch = await get_authorized_batch(batch_id, db, current_user)
    await db.delete(batch)
    await db.commit()
    return {"message": "Batch and all associated data deleted successfully"}


@router.get("/{batch_id}/trials", response_model=List[TrialDataOut])
async def get_trials(
    batch_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await get_authorized_batch(batch_id, db, current_user)
    result = await db.execute(
        select(TrialData)
        .where(TrialData.batch_id == batch_id)
        .order_by(TrialData.day_number.asc(), TrialData.treatment_ratio.asc(), TrialData.replicate.asc())
    )
    return result.scalars().all()


@router.post("/trials", response_model=TrialDataOut, status_code=status.HTTP_201_CREATED)
async def add_trial(
    data: TrialDataCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await get_authorized_batch(data.batch_id, db, current_user)
    trial = TrialData(**data.model_dump())
    db.add(trial)
    await db.commit()
    await db.refresh(trial)
    return trial


@router.put("/trials/{trial_id}", response_model=TrialDataOut)
async def update_trial(
    trial_id: int,
    data: TrialDataCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(select(TrialData).where(TrialData.id == trial_id))
    trial = result.scalar_one_or_none()
    if not trial:
        raise HTTPException(status_code=404, detail="Trial not found")

    await get_authorized_batch(trial.batch_id, db, current_user)
    if data.batch_id != trial.batch_id:
        await get_authorized_batch(data.batch_id, db, current_user)

    for key, value in data.model_dump().items():
        setattr(trial, key, value)

    await db.commit()
    await db.refresh(trial)
    return trial


@router.delete("/trials/{trial_id}")
async def delete_trial(
    trial_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(select(TrialData).where(TrialData.id == trial_id))
    trial = result.scalar_one_or_none()
    if not trial:
        raise HTTPException(status_code=404, detail="Trial not found")

    await get_authorized_batch(trial.batch_id, db, current_user)
    await db.delete(trial)
    await db.commit()
    return {"message": "Trial deleted successfully"}


@router.post("/{batch_id}/upload-excel")
async def upload_excel(
    batch_id: int,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await get_authorized_batch(batch_id, db, current_user)

    max_bytes = settings.max_upload_size_bytes
    chunks: list[bytes] = []
    total_size = 0
    chunk_size = 64 * 1024
    while True:
        chunk = await file.read(chunk_size)
        if not chunk:
            break
        total_size += len(chunk)
        if total_size > max_bytes:
            max_mb = max_bytes / (1024 * 1024)
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"File exceeds maximum allowed size of {max_mb:.1f} MB.",
            )
        chunks.append(chunk)

    contents = b"".join(chunks)
    try:
        validate_upload_metadata(
            filename=file.filename,
            content_type=file.content_type,
            size_bytes=len(contents),
            max_bytes=max_bytes,
        )
        validate_excel_signature(contents, filename=file.filename)
        records = parse_excel(contents)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    created = []
    try:
        for rec in records:
            trial = TrialData(batch_id=batch_id, **rec)
            db.add(trial)
            created.append(rec)

        await db.commit()
        return {"message": f"Imported {len(created)} records", "records": created}
    except Exception:
        await db.rollback()
        raise HTTPException(status_code=400, detail="Failed to save imported trial records")


@router.post("/chemical", response_model=ChemicalOut, status_code=status.HTTP_201_CREATED)
async def add_or_update_chemical(
    data: ChemicalCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await get_authorized_batch(data.batch_id, db, current_user)

    result = await db.execute(select(ChemicalAnalysis).where(ChemicalAnalysis.batch_id == data.batch_id))
    existing = result.scalar_one_or_none()
    if existing:
        for key, value in data.model_dump(exclude={"batch_id"}).items():
            setattr(existing, key, value)
        await db.commit()
        await db.refresh(existing)
        return existing

    chem = ChemicalAnalysis(**data.model_dump())
    db.add(chem)
    await db.commit()
    await db.refresh(chem)
    return chem


@router.get("/{batch_id}/chemical", response_model=ChemicalOut)
async def get_chemical(
    batch_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await get_authorized_batch(batch_id, db, current_user)
    result = await db.execute(select(ChemicalAnalysis).where(ChemicalAnalysis.batch_id == batch_id))
    chem = result.scalar_one_or_none()
    if not chem:
        raise HTTPException(status_code=404, detail="No chemical analysis found")
    return chem
