from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from typing import List
from database import get_db
from models import Batch, TrialData, ChemicalAnalysis
from schemas import BatchCreate, BatchOut, TrialDataCreate, TrialDataOut, ChemicalCreate, ChemicalOut
from services.excel_parser import parse_excel

router = APIRouter()


@router.get("/", response_model=List[BatchOut])
async def list_batches(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Batch).order_by(Batch.id.desc()))
    return result.scalars().all()


@router.get("/{batch_id}", response_model=BatchOut)
async def get_batch(batch_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Batch).where(Batch.id == batch_id))
    batch = result.scalar_one_or_none()
    if not batch:
        raise HTTPException(status_code=404, detail="Batch not found")
    return batch


@router.post("/", response_model=BatchOut)
async def create_batch(data: BatchCreate, db: AsyncSession = Depends(get_db)):
    batch = Batch(**data.model_dump())
    db.add(batch)
    await db.commit()
    await db.refresh(batch)
    return batch


@router.get("/{batch_id}/trials", response_model=List[TrialDataOut])
async def get_trials(batch_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(TrialData).where(TrialData.batch_id == batch_id))
    return result.scalars().all()


@router.post("/trials", response_model=TrialDataOut)
async def add_trial(data: TrialDataCreate, db: AsyncSession = Depends(get_db)):
    trial = TrialData(**data.model_dump())
    db.add(trial)
    await db.commit()
    await db.refresh(trial)
    return trial


@router.put("/trials/{trial_id}", response_model=TrialDataOut)
async def update_trial(trial_id: int, data: TrialDataCreate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(TrialData).where(TrialData.id == trial_id))
    trial = result.scalar_one_or_none()
    if not trial:
        raise HTTPException(status_code=404, detail="Trial not found")

    for key, value in data.model_dump().items():
        setattr(trial, key, value)

    await db.commit()
    await db.refresh(trial)
    return trial


@router.delete("/trials/{trial_id}")
async def delete_trial(trial_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(TrialData).where(TrialData.id == trial_id))
    trial = result.scalar_one_or_none()
    if not trial:
        raise HTTPException(status_code=404, detail="Trial not found")

    await db.delete(trial)
    await db.commit()
    return {"message": "Trial deleted successfully"}


@router.delete("/{batch_id}")
async def delete_batch(batch_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Batch).where(Batch.id == batch_id))
    batch = result.scalar_one_or_none()
    if not batch:
        raise HTTPException(status_code=404, detail="Batch not found")

    # Delete all trials associated with this batch
    await db.execute(select(TrialData).where(TrialData.batch_id == batch_id))
    trials = result.scalars().all()
    for trial in trials:
        await db.delete(trial)

    # Delete chemical analysis if exists
    result = await db.execute(select(ChemicalAnalysis).where(ChemicalAnalysis.batch_id == batch_id))
    chem = result.scalar_one_or_none()
    if chem:
        await db.delete(chem)

    # Delete batch
    await db.delete(batch)
    await db.commit()
    return {"message": "Batch and all associated data deleted successfully"}


@router.post("/{batch_id}/upload-excel")
async def upload_excel(batch_id: int, file: UploadFile = File(...), db: AsyncSession = Depends(get_db)):
    try:
        contents = await file.read()
        records = parse_excel(contents)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to parse Excel file: {str(e)}")

    created = []
    try:
        for rec in records:
            trial = TrialData(batch_id=batch_id, **rec)
            db.add(trial)
            created.append(rec)

        await db.commit()
        return {"message": f"Imported {len(created)} records", "records": created}
    except Exception as e:
        await db.rollback()
        raise HTTPException(status_code=400, detail=f"Failed to save records: {str(e)}")


@router.post("/chemical", response_model=ChemicalOut)
async def add_chemical(data: ChemicalCreate, db: AsyncSession = Depends(get_db)):
    chem = ChemicalAnalysis(**data.model_dump())
    db.add(chem)
    await db.commit()
    await db.refresh(chem)
    return chem


@router.get("/{batch_id}/chemical", response_model=ChemicalOut)
async def get_chemical(batch_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(ChemicalAnalysis).where(ChemicalAnalysis.batch_id == batch_id))
    chem = result.scalar_one_or_none()
    if not chem:
        raise HTTPException(status_code=404, detail="No chemical analysis found")
    return chem
