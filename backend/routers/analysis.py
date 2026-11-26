from datetime import datetime, timezone
import json
from typing import List, Optional, Any
from fastapi import APIRouter, Depends, HTTPException, Body, Query
from fastapi.responses import Response
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from auth import get_current_user, get_authorized_batch
from database import get_db
from models import Batch, TrialData, ChemicalAnalysis, FinalReport, User
from schemas import GIResult, ReportOut
from services.phytotoxicity import (
    calculate_gi_from_trials,
    calculate_r_squared_from_trials,
    predict_future_gi,
    predict_optimal_treatment,
    is_control_ratio,
    calculate_gi,
)
from services.compliance import check_compliance
from services.certificate import generate_certificate
from services.predictions import TimeSeriesForecastService

router = APIRouter()


@router.post("/{batch_id}/calculate-gi", response_model=GIResult)
async def calculate_batch_gi(
    batch_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    batch = await get_authorized_batch(batch_id, db, current_user)
    result = await db.execute(select(TrialData).where(TrialData.batch_id == batch_id))
    trials = result.scalars().all()

    if not trials:
        raise HTTPException(status_code=404, detail="No trial data found for this batch")

    gi_result = calculate_gi_from_trials(trials)
    if gi_result["verdict"] in ("MISSING_CONTROL", "MISSING_SAME_DAY_CONTROL", "NO_DATA", "INVALID"):
        raise HTTPException(
            status_code=400,
            detail=f"Cannot compute Germination Index: {gi_result['verdict']}. Ensure valid same-day control and treatment trials exist.",
        )

    r_sq = calculate_r_squared_from_trials(trials)
    now_utc = datetime.now(timezone.utc)
    methodology_json = json.dumps(gi_result.get("methodology", {}))

    report_result = await db.execute(select(FinalReport).where(FinalReport.batch_id == batch_id))
    existing_report = report_result.scalar_one_or_none()

    if existing_report:
        existing_report.gi_index = gi_result["gi_index"]
        existing_report.inhibition_pct = gi_result["inhibition_pct"]
        existing_report.verdict = gi_result["verdict"]
        existing_report.r_squared = r_sq
        existing_report.generated_at = now_utc
        existing_report.methodology_notes = methodology_json
    else:
        report = FinalReport(
            batch_id=batch_id,
            gi_index=gi_result["gi_index"],
            inhibition_pct=gi_result["inhibition_pct"],
            verdict=gi_result["verdict"],
            r_squared=r_sq,
            generated_at=now_utc,
            methodology_notes=methodology_json,
        )
        db.add(report)

    batch.status = gi_result["verdict"]
    await db.commit()

    return GIResult(
        gi_index=gi_result["gi_index"],
        inhibition_pct=gi_result["inhibition_pct"],
        verdict=gi_result["verdict"],
        r_squared=r_sq,
        rsg_pct=gi_result.get("rsg_pct"),
        rrg_pct=gi_result.get("rrg_pct"),
        phytotoxicity_pct=gi_result.get("phytotoxicity_pct"),
        treatment_breakdown=gi_result.get("treatment_breakdown"),
        day_breakdown=gi_result.get("day_breakdown"),
        statistics=gi_result.get("statistics"),
        methodology=gi_result.get("methodology"),
    )


@router.get("/{batch_id}/compliance")
async def check_batch_compliance(
    batch_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await get_authorized_batch(batch_id, db, current_user)
    result = await db.execute(select(ChemicalAnalysis).where(ChemicalAnalysis.batch_id == batch_id))
    chem = result.scalar_one_or_none()

    if not chem:
        raise HTTPException(status_code=404, detail="No chemical analysis found")

    return check_compliance(
        chem.ph, chem.ec, chem.cn_ratio,
        chem.chromium_mg_kg, chem.ecoli_present, chem.salmonella_present
    )


@router.get("/{batch_id}/certificate")
async def get_certificate(
    batch_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    batch = await get_authorized_batch(batch_id, db, current_user)
    report_result = await db.execute(select(FinalReport).where(FinalReport.batch_id == batch_id))
    report = report_result.scalar_one_or_none()
    if not report:
        raise HTTPException(status_code=404, detail="Analysis report not found. Run Calculate GI first.")

    trials_result = await db.execute(
        select(TrialData)
        .where(TrialData.batch_id == batch_id)
        .order_by(TrialData.day_number.asc(), TrialData.treatment_ratio.asc())
    )
    trials = trials_result.scalars().all()
    gi_details = calculate_gi_from_trials(trials) if trials else None

    chem_result = await db.execute(select(ChemicalAnalysis).where(ChemicalAnalysis.batch_id == batch_id))
    chem = chem_result.scalar_one_or_none()
    chem_dict = None
    chem_comp = None
    if chem:
        chem_dict = {
            "ph": chem.ph,
            "ec": chem.ec,
            "cn_ratio": chem.cn_ratio,
            "chromium_mg_kg": chem.chromium_mg_kg,
            "ecoli_present": chem.ecoli_present,
            "salmonella_present": chem.salmonella_present,
        }
        chem_comp = check_compliance(
            chem.ph, chem.ec, chem.cn_ratio,
            chem.chromium_mg_kg, chem.ecoli_present, chem.salmonella_present,
        )

    trial_dicts = [
        {
            "day_number": t.day_number,
            "treatment_ratio": t.treatment_ratio,
            "replicate": getattr(t, "replicate", 1),
            "germ_count": t.germ_count,
            "root_length": t.root_length,
            "shoot_height": t.shoot_height,
        }
        for t in trials
    ]

    pdf_bytes = generate_certificate(
        batch_code=batch.batch_code,
        plant_species=batch.plant_species,
        gi_index=report.gi_index,
        inhibition_pct=report.inhibition_pct,
        verdict=report.verdict,
        r_squared=report.r_squared,
        start_date=str(batch.start_date) if batch.start_date else None,
        gi_details=gi_details,
        chemical_data=chem_dict,
        chemical_compliance=chem_comp,
        trials=trial_dicts,
    )

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=biophyto_report_{batch.batch_code}.pdf"},
    )


@router.get("/reports", response_model=List[ReportOut])
async def list_reports(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    stmt = (
        select(FinalReport, Batch)
        .join(Batch, FinalReport.batch_id == Batch.id)
        .order_by(FinalReport.id.desc())
    )
    if current_user.role != "ADMIN":
        stmt = stmt.where(Batch.user_id == current_user.id)

    result = await db.execute(stmt)
    reports_out = []
    for report, batch in result.all():
        reports_out.append(
            ReportOut(
                id=report.id,
                batch_id=report.batch_id,
                batch_code=batch.batch_code,
                plant_species=batch.plant_species,
                start_date=batch.start_date,
                gi_index=report.gi_index,
                inhibition_pct=report.inhibition_pct,
                r_squared=report.r_squared,
                verdict=report.verdict,
                generated_at=report.generated_at,
            )
        )
    return reports_out


@router.post("/{batch_id}/predict-future")
async def predict_future_analysis(
    batch_id: int,
    payload: Optional[Any] = Body(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await get_authorized_batch(batch_id, db, current_user)
    future_days = None
    if isinstance(payload, dict):
        future_days = payload.get("future_days")
    elif isinstance(payload, list):
        future_days = payload

    result = await db.execute(select(TrialData).where(TrialData.batch_id == batch_id))
    trials = result.scalars().all()
    if not trials:
        raise HTTPException(status_code=404, detail="No trial data found for predictions")

    return predict_future_gi(trials, future_days)


@router.post("/{batch_id}/predict-optimal-treatment")
async def predict_optimal_treatment_endpoint(
    batch_id: int,
    target_gi: Optional[float] = Query(None),
    payload: Optional[Any] = Body(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await get_authorized_batch(batch_id, db, current_user)
    target = 80.0
    if target_gi is not None:
        target = float(target_gi)
    elif isinstance(payload, dict) and "target_gi" in payload and payload["target_gi"] is not None:
        try:
            target = float(payload["target_gi"])
        except (ValueError, TypeError):
            target = 80.0
    elif isinstance(payload, (int, float)):
        target = float(payload)

    result = await db.execute(select(TrialData).where(TrialData.batch_id == batch_id))
    trials = result.scalars().all()
    if not trials:
        raise HTTPException(status_code=404, detail="No trial data found for treatment optimization")

    return predict_optimal_treatment(trials, target)


def _daily_gi_series(trials: list) -> list[dict]:
    """Compute day-matched mean GI and Inhibition % per observation day without mixing control/treatment."""
    by_day: dict[int, dict[str, list]] = {}
    for t in trials:
        d = int(t.day_number)
        bucket = by_day.setdefault(d, {"ctrl": [], "trt": []})
        if is_control_ratio(t.treatment_ratio):
            bucket["ctrl"].append(t)
        else:
            bucket["trt"].append(t)

    series = []
    for day in sorted(by_day.keys()):
        ctrl = by_day[day]["ctrl"]
        trt = by_day[day]["trt"]
        if not ctrl or not trt:
            continue
        c_germ = sum(x.germ_count for x in ctrl) / len(ctrl)
        c_root = sum(x.root_length for x in ctrl) / len(ctrl)
        t_germ = sum(x.germ_count for x in trt) / len(trt)
        t_root = sum(x.root_length for x in trt) / len(trt)
        res = calculate_gi(c_germ, t_germ, c_root, t_root)
        if res["verdict"] != "INVALID":
            series.append({"day": day, "growth": res["gi_index"], "toxicity": res["inhibition_pct"]})
    return series


@router.get("/{batch_id}/forecast-growth")
async def forecast_growth_trend(
    batch_id: int,
    days_ahead: int = Query(14, ge=1, le=90),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await get_authorized_batch(batch_id, db, current_user)
    result = await db.execute(
        select(TrialData).where(TrialData.batch_id == batch_id).order_by(TrialData.day_number)
    )
    trials = result.scalars().all()
    if not trials:
        raise HTTPException(status_code=400, detail="No trial data found for this batch")

    series = _daily_gi_series(trials)
    if len(series) < 2:
        raise HTTPException(
            status_code=400,
            detail="Need at least 2 distinct observation days with both control and treatment records to forecast growth.",
        )

    forecast = TimeSeriesForecastService.predict_growth_trend(series, days_ahead)
    if "error" in forecast:
        raise HTTPException(status_code=400, detail=forecast["error"])

    risk = TimeSeriesForecastService.calculate_risk_score(series)
    return {**forecast, "trend_risk": risk}


@router.get("/{batch_id}/forecast-toxicity")
async def forecast_toxicity_trend(
    batch_id: int,
    days_ahead: int = Query(14, ge=1, le=90),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await get_authorized_batch(batch_id, db, current_user)
    result = await db.execute(
        select(TrialData).where(TrialData.batch_id == batch_id).order_by(TrialData.day_number)
    )
    trials = result.scalars().all()
    if not trials:
        raise HTTPException(status_code=400, detail="No trial data found for this batch")

    series = _daily_gi_series(trials)
    if len(series) < 2:
        raise HTTPException(
            status_code=400,
            detail="Need at least 2 distinct observation days with both control and treatment records to forecast toxicity.",
        )

    forecast = TimeSeriesForecastService.predict_toxicity_trend(series, days_ahead)
    if "error" in forecast:
        raise HTTPException(status_code=400, detail=forecast["error"])

    return forecast
