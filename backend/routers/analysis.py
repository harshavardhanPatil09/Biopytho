from fastapi import APIRouter, Depends, HTTPException, Body
from fastapi.responses import Response
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from database import get_db
from models import Batch, TrialData, ChemicalAnalysis, FinalReport
from schemas import GIResult, ReportOut
from services.phytotoxicity import calculate_gi_from_trials, calculate_r_squared_from_trials, predict_future_gi, predict_optimal_treatment
from services.compliance import check_compliance
from services.certificate import generate_certificate
from services.predictions import TimeSeriesForecastService
from typing import List, Optional

router = APIRouter()


@router.post("/{batch_id}/calculate-gi", response_model=GIResult)
async def calculate_batch_gi(batch_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(TrialData).where(TrialData.batch_id == batch_id))
    trials = result.scalars().all()

    if not trials:
        raise HTTPException(status_code=404, detail="No trial data found for this batch")

    gi_result = calculate_gi_from_trials(trials)
    r_sq = calculate_r_squared_from_trials(trials) if len(trials) >= 3 else None

    report_result = await db.execute(select(FinalReport).where(FinalReport.batch_id == batch_id))
    existing_report = report_result.scalar_one_or_none()

    if existing_report:
        existing_report.gi_index = gi_result["gi_index"]
        existing_report.inhibition_pct = gi_result["inhibition_pct"]
        existing_report.verdict = gi_result["verdict"]
        existing_report.r_squared = r_sq
    else:
        report = FinalReport(
            batch_id=batch_id,
            gi_index=gi_result["gi_index"],
            inhibition_pct=gi_result["inhibition_pct"],
            verdict=gi_result["verdict"],
            r_squared=r_sq,
        )
        db.add(report)

    batch_result = await db.execute(select(Batch).where(Batch.id == batch_id))
    batch = batch_result.scalar_one_or_none()
    if batch:
        batch.status = gi_result["verdict"]

    await db.commit()

    return GIResult(
        gi_index=gi_result["gi_index"],
        inhibition_pct=gi_result["inhibition_pct"],
        verdict=gi_result["verdict"],
        r_squared=r_sq,
    )


@router.get("/{batch_id}/compliance")
async def check_batch_compliance(batch_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(ChemicalAnalysis).where(ChemicalAnalysis.batch_id == batch_id))
    chem = result.scalar_one_or_none()

    if not chem:
        raise HTTPException(status_code=404, detail="No chemical analysis found")

    return check_compliance(chem.ph, chem.ec, chem.cn_ratio, chem.chromium_mg_kg, chem.ecoli_present, chem.salmonella_present)


@router.get("/{batch_id}/certificate")
async def get_certificate(batch_id: int, db: AsyncSession = Depends(get_db)):
    batch_result = await db.execute(select(Batch).where(Batch.id == batch_id))
    batch = batch_result.scalar_one_or_none()
    report_result = await db.execute(select(FinalReport).where(FinalReport.batch_id == batch_id))
    report = report_result.scalar_one_or_none()

    if not batch or not report:
        raise HTTPException(status_code=404, detail="Batch or report not found")

    pdf_bytes = generate_certificate(
        batch.batch_code, batch.plant_species,
        report.gi_index, report.inhibition_pct,
        report.verdict, report.r_squared,
    )

    return Response(content=pdf_bytes, media_type="application/pdf",
                    headers={"Content-Disposition": f"attachment; filename=certificate_{batch.batch_code}.pdf"})


@router.get("/reports", response_model=List[ReportOut])
async def list_reports(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(FinalReport).order_by(FinalReport.id.desc()))
    return result.scalars().all()


@router.post("/{batch_id}/predict-future")
async def predict_future_analysis(
    batch_id: int,
    future_days: Optional[List[int]] = Body(None, embed=True),
    db: AsyncSession = Depends(get_db)
):
    """Predict future GI values based on current trial data trends."""
    result = await db.execute(select(TrialData).where(TrialData.batch_id == batch_id))
    trials = result.scalars().all()

    if not trials:
        raise HTTPException(status_code=404, detail="No trial data found for predictions")

    predictions = predict_future_gi(trials, future_days)
    return predictions


@router.post("/{batch_id}/predict-optimal-treatment")
async def predict_optimal_treatment_endpoint(batch_id: int, target_gi: Optional[float] = 80.0, db: AsyncSession = Depends(get_db)):
    """Predict optimal treatment ratios for achieving target GI."""
    result = await db.execute(select(TrialData).where(TrialData.batch_id == batch_id))
    trials = result.scalars().all()

    if not trials:
        raise HTTPException(status_code=404, detail="No trial data found for treatment optimization")

    optimization = predict_optimal_treatment(trials, target_gi)
    return optimization


@router.get("/{batch_id}/forecast-growth")
async def forecast_growth_trend(batch_id: int, days_ahead: int = 14, db: AsyncSession = Depends(get_db)):
    """Forecast growth trend with 95% confidence intervals using linear regression."""
    try:
        result = await db.execute(select(TrialData).where(TrialData.batch_id == batch_id).order_by(TrialData.day_number))
        trials = result.scalars().all()

        if not trials:
            raise HTTPException(status_code=400, detail="No trial data found for this batch")
        
        if len(trials) < 2:
            raise HTTPException(status_code=400, detail=f"Need at least 2 trial records to forecast. You have {len(trials)}.")

        # Convert ORM objects to dicts - calculate growth as normalized metric
        historical_data = []
        for trial in trials:
            # Growth score: 40% germ_count + 30% root + 30% shoot development
            germ_normalized = min(100, (trial.germ_count or 0) * 5)
            root_dev = min(100, (trial.root_length or 0) * 10)
            shoot_dev = min(100, (trial.shoot_height or 0) * 10)
            growth = (germ_normalized * 0.4 + root_dev * 0.3 + shoot_dev * 0.3)
            
            historical_data.append({
                "day": trial.day_number,
                "growth": max(0, min(100, growth))
            })

        forecast = TimeSeriesForecastService.predict_growth_trend(historical_data, days_ahead)
        if "error" in forecast:
            raise HTTPException(status_code=400, detail=forecast["error"])
        
        risk = TimeSeriesForecastService.calculate_risk_score(historical_data)
        return {**forecast, "trend_risk": risk}
    
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error forecasting growth: {str(e)}")


@router.get("/{batch_id}/forecast-toxicity")
async def forecast_toxicity_trend(batch_id: int, days_ahead: int = 14, db: AsyncSession = Depends(get_db)):
    """Forecast toxicity trend with 95% confidence intervals using linear regression."""
    try:
        result = await db.execute(select(TrialData).where(TrialData.batch_id == batch_id).order_by(TrialData.day_number))
        trials = result.scalars().all()

        if not trials:
            raise HTTPException(status_code=400, detail="No trial data found for this batch")
        
        if len(trials) < 2:
            raise HTTPException(status_code=400, detail=f"Need at least 2 trial records to forecast. You have {len(trials)}.")

        # Convert ORM objects to dicts - toxicity is inverse of growth
        historical_data = []
        for trial in trials:
            germ_normalized = min(100, (trial.germ_count or 0) * 5)
            root_dev = min(100, (trial.root_length or 0) * 10)
            shoot_dev = min(100, (trial.shoot_height or 0) * 10)
            growth = (germ_normalized * 0.4 + root_dev * 0.3 + shoot_dev * 0.3)
            toxicity = 100 - max(0, min(100, growth))
            
            historical_data.append({
                "day": trial.day_number,
                "toxicity": max(0, min(100, toxicity))
            })

        forecast = TimeSeriesForecastService.predict_toxicity_trend(historical_data, days_ahead)
        if "error" in forecast:
            raise HTTPException(status_code=400, detail=forecast["error"])
        
        return forecast
    
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error forecasting toxicity: {str(e)}")
