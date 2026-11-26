import math
import re
from typing import List, Dict, Optional, Any
import numpy as np
import pandas as pd
from scipy import stats
from sklearn.linear_model import LinearRegression
from sklearn.preprocessing import PolynomialFeatures


def is_control_ratio(value: Any) -> bool:
    """
    Check if a treatment ratio corresponds to the control group.
    Recognizes numeric 0, 0.0, and strings like "control", "ctrl", "c", "0", "0.0", "0%".
    """
    if value is None:
        return False

    if isinstance(value, (int, float)):
        try:
            return float(value) == 0.0
        except (ValueError, TypeError, OverflowError):
            return False

    s = str(value).strip().lower()
    if s in ("control", "ctrl", "c", "0", "0.0", "0%"):
        return True

    try:
        val = float(s.rstrip("%").strip())
        return val == 0.0
    except (ValueError, TypeError):
        return False


def parse_numeric_concentration(value: Any) -> Optional[float]:
    """Extract a numeric concentration if treatment_ratio is numeric or percentage (e.g., '25%', '50')."""
    if value is None:
        return None
    if is_control_ratio(value):
        return 0.0
    if isinstance(value, (int, float)):
        return float(value)
    s = str(value).strip()
    m = re.match(r"^([0-9]+(?:\.[0-9]+)?)\s*%?$", s)
    if m:
        return float(m.group(1))
    return None


def _safe_ci_95(values: List[float]) -> Optional[Dict[str, float]]:
    """Compute sample mean, SD, SEM, and 95% t-confidence interval for n >= 2."""
    n = len(values)
    if n == 0:
        return None
    arr = np.array(values, dtype=float)
    mean_val = float(np.mean(arr))
    if n == 1:
        return {
            "n": 1,
            "mean": round(mean_val, 4),
            "sd": 0.0,
            "sem": 0.0,
            "ci95_low": round(mean_val, 4),
            "ci95_high": round(mean_val, 4),
        }
    sd_val = float(np.std(arr, ddof=1))
    sem_val = sd_val / math.sqrt(n)
    t_crit = float(stats.t.ppf(0.975, df=n - 1))
    margin = t_crit * sem_val
    return {
        "n": n,
        "mean": round(mean_val, 4),
        "sd": round(sd_val, 4),
        "sem": round(sem_val, 4),
        "ci95_low": round(mean_val - margin, 4),
        "ci95_high": round(mean_val + margin, 4),
    }


def calculate_gi(
    control_seeds: float,
    test_seeds: float,
    control_length: float,
    test_length: float,
) -> dict:
    """
    Calculate Relative Seed Germination (RSG%), Relative Root Growth (RRG%),
    Germination Index (GI%), and Inhibition % using Zucconi et al. (1981):
      RSG (%) = (test_seeds / control_seeds) * 100
      RRG (%) = (test_length / control_length) * 100
      GI (%)  = (RSG * RRG) / 100
      Inhibition (%) = max(0.0, 100.0 - GI)
    """
    if (
        control_seeds is None or test_seeds is None or
        control_length is None or test_length is None or
        pd.isna(control_seeds) or pd.isna(test_seeds) or
        pd.isna(control_length) or pd.isna(test_length)
    ):
        return {
            "gi_index": 0.0,
            "inhibition_pct": 100.0,
            "rsg_pct": 0.0,
            "rrg_pct": 0.0,
            "phytotoxicity_pct": 100.0,
            "verdict": "INVALID",
        }

    if control_seeds <= 0 or control_length <= 0 or test_seeds < 0 or test_length < 0:
        return {
            "gi_index": 0.0,
            "inhibition_pct": 100.0,
            "rsg_pct": 0.0,
            "rrg_pct": 0.0,
            "phytotoxicity_pct": 100.0,
            "verdict": "INVALID",
        }

    rsg = (float(test_seeds) / float(control_seeds)) * 100.0
    rrg = (float(test_length) / float(control_length)) * 100.0
    gi = (rsg * rrg) / 100.0

    if gi >= 80.0:
        verdict = "SAFE"
    elif gi >= 50.0:
        verdict = "MARGINAL"
    else:
        verdict = "TOXIC"

    phytotoxicity = 100.0 - gi
    inhibition = max(0.0, phytotoxicity)

    return {
        "gi_index": round(gi, 2),
        "inhibition_pct": round(inhibition, 2),
        "rsg_pct": round(rsg, 2),
        "rrg_pct": round(rrg, 2),
        "phytotoxicity_pct": round(phytotoxicity, 2),
        "verdict": verdict,
    }


def _trials_to_dataframe(trials: list) -> pd.DataFrame:
    records = []
    for t in trials:
        tr = getattr(t, "treatment_ratio", None) if not isinstance(t, dict) else t.get("treatment_ratio")
        gc = getattr(t, "germ_count", None) if not isinstance(t, dict) else t.get("germ_count")
        rl = getattr(t, "root_length", None) if not isinstance(t, dict) else t.get("root_length")
        sh = getattr(t, "shoot_height", 0.0) if not isinstance(t, dict) else t.get("shoot_height", 0.0)
        day = getattr(t, "day_number", 1) if not isinstance(t, dict) else t.get("day_number", 1)
        rep = getattr(t, "replicate", 1) if not isinstance(t, dict) else t.get("replicate", 1)
        st = getattr(t, "seeds_total", None) if not isinstance(t, dict) else t.get("seeds_total")
        records.append({
            "treatment_ratio": str(tr).strip() if tr is not None else "",
            "is_control": is_control_ratio(tr),
            "day_number": int(day) if day is not None and not pd.isna(day) else 1,
            "replicate": int(rep) if rep is not None and not pd.isna(rep) else 1,
            "seeds_total": int(st) if st is not None and not pd.isna(st) else None,
            "germ_count": float(gc) if gc is not None and not pd.isna(gc) else np.nan,
            "root_length": float(rl) if rl is not None and not pd.isna(rl) else np.nan,
            "shoot_height": float(sh) if sh is not None and not pd.isna(sh) else np.nan,
        })
    return pd.DataFrame(records)


def calculate_r_squared_from_trials(trials: list) -> Optional[float]:
    """
    Calculate Coefficient of Determination (R²) from a valid regression relationship:
    1) Dose-response regression (mean root_length vs numeric concentration) if >= 3 distinct concentrations exist.
    2) Otherwise time-trend regression (mean root_length vs day_number) if >= 3 distinct days exist.
    Never pairs unrelated control/treatment arrays by row position.
    Returns None if insufficient distinct predictor levels (< 3).
    """
    if not trials:
        return None

    df = _trials_to_dataframe(trials).dropna(subset=["root_length"])
    if df.empty:
        return None

    # 1. Try dose-response regression across distinct numeric concentration levels
    df["conc"] = df["treatment_ratio"].apply(parse_numeric_concentration)
    conc_df = df.dropna(subset=["conc"])
    if not conc_df.empty:
        grouped_conc = conc_df.groupby("conc", as_index=False)["root_length"].mean()
        if len(grouped_conc) >= 3:
            x = grouped_conc["conc"].values
            y = grouped_conc["root_length"].values
            if np.all(x == x[0]) or np.all(y == y[0]):
                return 0.0
            _, _, r_value, _, _ = stats.linregress(x, y)
            return None if np.isnan(r_value) else round(float(r_value ** 2), 4)

    # 2. Fallback: time-trend regression across distinct observation days (non-control if present)
    target_df = df[~df["is_control"]]
    if target_df.empty:
        target_df = df
    grouped_day = target_df.groupby("day_number", as_index=False)["root_length"].mean()
    if len(grouped_day) >= 3:
        x = grouped_day["day_number"].values
        y = grouped_day["root_length"].values
        if np.all(x == x[0]) or np.all(y == y[0]):
            return 0.0
        _, _, r_value, _, _ = stats.linregress(x, y)
        return None if np.isnan(r_value) else round(float(r_value ** 2), 4)

    return None


def calculate_gi_from_trials(trials: list) -> dict:
    """
    Calculate Germination Index (GI%) and statistical breakdown from trial records.
    Matches each treatment group to the control group on the SAME observation day
    (never combining unrelated days into a single control denominator).
    """
    if not trials:
        return {
            "gi_index": 0.0,
            "inhibition_pct": 100.0,
            "rsg_pct": 0.0,
            "rrg_pct": 0.0,
            "phytotoxicity_pct": 100.0,
            "verdict": "NO_DATA",
            "treatment_breakdown": [],
            "day_breakdown": [],
            "statistics": {},
            "methodology": _methodology_metadata(),
        }

    df = _trials_to_dataframe(trials)
    control_df = df[df["is_control"]]
    test_df = df[~df["is_control"]]

    if control_df.empty:
        return {
            "gi_index": 0.0,
            "inhibition_pct": 100.0,
            "rsg_pct": 0.0,
            "rrg_pct": 0.0,
            "phytotoxicity_pct": 100.0,
            "verdict": "MISSING_CONTROL",
            "treatment_breakdown": [],
            "day_breakdown": [],
            "statistics": {},
            "methodology": _methodology_metadata(),
        }

    if test_df.empty:
        return {
            "gi_index": 0.0,
            "inhibition_pct": 100.0,
            "rsg_pct": 0.0,
            "rrg_pct": 0.0,
            "phytotoxicity_pct": 100.0,
            "verdict": "NO_DATA",
            "treatment_breakdown": [],
            "day_breakdown": [],
            "statistics": {},
            "methodology": _methodology_metadata(),
        }

    day_breakdown: List[Dict[str, Any]] = []
    valid_pair_gis: List[float] = []
    valid_pair_rsgs: List[float] = []
    valid_pair_rrgs: List[float] = []
    unmatched_days: List[int] = []

    for day in sorted(test_df["day_number"].unique()):
        day_ctrl = control_df[control_df["day_number"] == day]
        day_tests = test_df[test_df["day_number"] == day]

        if day_ctrl.empty:
            unmatched_days.append(int(day))
            continue

        ctrl_seeds = day_ctrl["germ_count"].mean()
        ctrl_length = day_ctrl["root_length"].mean()

        if pd.isna(ctrl_seeds) or pd.isna(ctrl_length) or ctrl_seeds <= 0 or ctrl_length <= 0:
            continue

        for treatment_name in sorted(day_tests["treatment_ratio"].unique()):
            trt_rows = day_tests[day_tests["treatment_ratio"] == treatment_name]
            test_seeds = trt_rows["germ_count"].mean()
            test_length = trt_rows["root_length"].mean()

            if pd.isna(test_seeds) or pd.isna(test_length):
                continue

            res = calculate_gi(float(ctrl_seeds), float(test_seeds), float(ctrl_length), float(test_length))
            valid_pair_gis.append(res["gi_index"])
            valid_pair_rsgs.append(res["rsg_pct"])
            valid_pair_rrgs.append(res["rrg_pct"])

            day_breakdown.append({
                "day_number": int(day),
                "treatment_ratio": treatment_name,
                "n_replicates": int(len(trt_rows)),
                "n_control_replicates": int(len(day_ctrl)),
                "control_germ_mean": round(float(ctrl_seeds), 3),
                "control_root_mean": round(float(ctrl_length), 3),
                "treatment_germ_mean": round(float(test_seeds), 3),
                "treatment_root_mean": round(float(test_length), 3),
                "germ_stats": _safe_ci_95(trt_rows["germ_count"].dropna().tolist()),
                "root_stats": _safe_ci_95(trt_rows["root_length"].dropna().tolist()),
                **res,
            })

    if not day_breakdown:
        return {
            "gi_index": 0.0,
            "inhibition_pct": 100.0,
            "rsg_pct": 0.0,
            "rrg_pct": 0.0,
            "phytotoxicity_pct": 100.0,
            "verdict": "INVALID" if not unmatched_days else "MISSING_SAME_DAY_CONTROL",
            "treatment_breakdown": [],
            "day_breakdown": [],
            "statistics": {"unmatched_days": unmatched_days},
            "methodology": _methodology_metadata(),
        }

    # Treatment-level summary across matched days
    treatment_breakdown: List[Dict[str, Any]] = []
    for treatment_name in sorted({row["treatment_ratio"] for row in day_breakdown}):
        rows = [r for r in day_breakdown if r["treatment_ratio"] == treatment_name]
        gi_vals = [r["gi_index"] for r in rows]
        rsg_vals = [r["rsg_pct"] for r in rows]
        rrg_vals = [r["rrg_pct"] for r in rows]
        mean_gi = float(np.mean(gi_vals))
        verdict = "SAFE" if mean_gi >= 80.0 else "MARGINAL" if mean_gi >= 50.0 else "TOXIC"
        treatment_breakdown.append({
            "treatment_ratio": treatment_name,
            "days_evaluated": [r["day_number"] for r in rows],
            "mean_gi": round(mean_gi, 2),
            "mean_rsg_pct": round(float(np.mean(rsg_vals)), 2),
            "mean_rrg_pct": round(float(np.mean(rrg_vals)), 2),
            "mean_inhibition_pct": round(max(0.0, 100.0 - mean_gi), 2),
            "gi_stats": _safe_ci_95(gi_vals),
            "verdict": verdict,
        })

    # Overall summary across matched day-treatment pairs
    overall_gi = round(float(np.mean(valid_pair_gis)), 2)
    overall_rsg = round(float(np.mean(valid_pair_rsgs)), 2)
    overall_rrg = round(float(np.mean(valid_pair_rrgs)), 2)
    phytotoxicity = round(100.0 - overall_gi, 2)
    inhibition = round(max(0.0, phytotoxicity), 2)
    overall_verdict = "SAFE" if overall_gi >= 80.0 else "MARGINAL" if overall_gi >= 50.0 else "TOXIC"

    return {
        "gi_index": overall_gi,
        "inhibition_pct": inhibition,
        "rsg_pct": overall_rsg,
        "rrg_pct": overall_rrg,
        "phytotoxicity_pct": phytotoxicity,
        "verdict": overall_verdict,
        "treatment_breakdown": treatment_breakdown,
        "day_breakdown": day_breakdown,
        "statistics": {
            "control_germ_stats": _safe_ci_95(control_df["germ_count"].dropna().tolist()),
            "control_root_stats": _safe_ci_95(control_df["root_length"].dropna().tolist()),
            "treatment_germ_stats": _safe_ci_95(test_df["germ_count"].dropna().tolist()),
            "treatment_root_stats": _safe_ci_95(test_df["root_length"].dropna().tolist()),
            "gi_stats": _safe_ci_95(valid_pair_gis),
            "unmatched_days": unmatched_days,
        },
        "methodology": _methodology_metadata(),
    }


def _methodology_metadata() -> Dict[str, Any]:
    return {
        "formula": "GI (%) = (RSG * RRG) / 100, where RSG = (G_treatment / G_control) * 100 and RRG = (L_treatment / L_control) * 100 (Zucconi et al., 1981).",
        "control_matching": "Treatments are matched strictly against control observations recorded on the same day_number.",
        "verdict_thresholds": "SAFE: GI >= 80%; MARGINAL: 50% <= GI < 80%; TOXIC: GI < 50%.",
        "units": {"root_length": "cm", "shoot_height": "cm", "gi_index": "%", "inhibition_pct": "%"},
        "r_squared_note": "R² is the Coefficient of Determination of the dose-response or time-trend linear regression (not a probability or confidence score).",
    }


def predict_future_gi(trials: list, future_days: Optional[List[int]] = None) -> Dict:
    """
    Forecast future GI values per treatment using day-matched GI time series.
    Clearly reports R² as goodness-of-fit (not confidence) and documents model limitations.
    """
    if not trials or len(trials) < 3:
        return {
            "predictions": [],
            "r_squared": None,
            "confidence_score": 0.0,
            "trend": "insufficient_data",
            "recommendations": ["Need at least 3 trial observations across multiple days for trend projection."],
            "model_info": {"limitation": "Insufficient data points"},
        }

    df = _trials_to_dataframe(trials)
    control_data = df[df["is_control"]]
    treatment_data = df[~df["is_control"]]

    if control_data.empty or treatment_data.empty:
        return {
            "predictions": [],
            "r_squared": None,
            "confidence_score": 0.0,
            "trend": "missing_control_or_treatment",
            "recommendations": ["Both control and treatment observations are required."],
            "model_info": {"limitation": "Missing control or treatment group"},
        }

    if future_days is None:
        max_observed = int(df["day_number"].max())
        horizon_end = max(max_observed + 7, 14)
        future_days = list(range(max_observed + 1, horizon_end + 1))

    predictions = []
    r_squared_values = []

    for treatment_name in sorted(treatment_data["treatment_ratio"].unique()):
        treatment_subset = treatment_data[treatment_data["treatment_ratio"] == treatment_name]
        gi_values = []
        days = []

        for day in sorted(treatment_subset["day_number"].unique()):
            day_data = treatment_subset[treatment_subset["day_number"] == day]
            control_at_day = control_data[control_data["day_number"] == day]
            if control_at_day.empty:
                continue

            ctrl_seeds = control_at_day["germ_count"].mean()
            ctrl_length = control_at_day["root_length"].mean()
            test_seeds = day_data["germ_count"].mean()
            test_length = day_data["root_length"].mean()

            if pd.isna(ctrl_seeds) or pd.isna(ctrl_length) or ctrl_seeds <= 0 or ctrl_length <= 0:
                continue

            gi_res = calculate_gi(float(ctrl_seeds), float(test_seeds), float(ctrl_length), float(test_length))
            gi_values.append(gi_res["gi_index"])
            days.append(int(day))

        if len(days) < 2:
            continue

        degree = 1 if len(days) < 4 else 2
        poly = PolynomialFeatures(degree=degree)
        X_poly = poly.fit_transform(np.array(days).reshape(-1, 1))
        model = LinearRegression()
        model.fit(X_poly, gi_values)

        r_sq = float(model.score(X_poly, gi_values))
        if not np.isnan(r_sq):
            r_squared_values.append(max(0.0, min(1.0, r_sq)))

        for future_day in future_days:
            future_X = poly.transform(np.array([[future_day]]))
            pred_val = float(model.predict(future_X)[0])
            predicted_gi = max(0.0, min(200.0, pred_val))
            verdict = "SAFE" if predicted_gi >= 80 else "MARGINAL" if predicted_gi >= 50 else "TOXIC"
            predictions.append({
                "day": int(future_day),
                "treatment": treatment_name,
                "predicted_gi": round(predicted_gi, 2),
                "predicted_inhibition": round(max(0.0, 100.0 - predicted_gi), 2),
                "predicted_verdict": verdict,
            })

    predictions.sort(key=lambda x: (x["day"], x["treatment"]))
    mean_r2 = round(float(np.mean(r_squared_values)), 4) if r_squared_values else 0.0

    if not predictions:
        trend = "no_predictions"
        recommendations = ["Need at least 2 day-matched control/treatment observation days per treatment to project trends."]
    else:
        first_gi = predictions[0]["predicted_gi"]
        last_gi = predictions[-1]["predicted_gi"]
        delta = last_gi - first_gi
        if delta > 5:
            trend = "improving"
            recommendations = ["Projected GI shows an upward trend; verify with direct follow-up measurements."]
        elif delta < -5:
            trend = "worsening"
            recommendations = ["Projected GI shows a declining trend; inspect treatment toxicity."]
        else:
            trend = "stable"
            recommendations = ["Projected GI remains relatively stable over the forecast horizon."]

    return {
        "predictions": predictions,
        "r_squared": mean_r2,
        "confidence_score": mean_r2,
        "trend": trend,
        "recommendations": recommendations,
        "model_info": {
            "data_points_used": len(trials),
            "treatments_analyzed": len(treatment_data["treatment_ratio"].unique()),
            "prediction_horizon": f"Days {min(future_days)}-{max(future_days)}" if future_days else "N/A",
            "metric_note": "R² measures in-sample regression fit (Coefficient of Determination), not prediction probability.",
            "limitation": "Extrapolation beyond observed days assumes continuous trend and should not replace empirical bioassays.",
        },
    }


def predict_optimal_treatment(trials: list, target_gi: float = 80.0) -> Dict:
    """Rank observed treatments by proximity to target GI using day-matched control comparisons."""
    if not trials or len(trials) < 2:
        return {
            "optimal_treatments": [],
            "target_gi": target_gi,
            "recommendations": ["Insufficient data for treatment comparison."],
        }

    gi_summary = calculate_gi_from_trials(trials)
    treatment_breakdown = gi_summary.get("treatment_breakdown", [])
    if not treatment_breakdown:
        return {
            "optimal_treatments": [],
            "target_gi": target_gi,
            "recommendations": ["No day-matched treatment/control pairs available."],
        }

    ranked = []
    for item in treatment_breakdown:
        avg_gi = item["mean_gi"]
        ranked.append({
            "treatment": item["treatment_ratio"],
            "average_gi": avg_gi,
            "distance_from_target": round(abs(avg_gi - target_gi), 2),
            "performance_rating": "excellent" if avg_gi >= 80 else "good" if avg_gi >= 50 else "poor",
        })

    ranked.sort(key=lambda x: x["distance_from_target"])
    best = ranked[0]
    recommendations = []
    if best["average_gi"] >= target_gi:
        recommendations.append(
            f"Treatment '{best['treatment']}' achieved mean GI {best['average_gi']}% (>= target {target_gi}%)."
        )
    else:
        recommendations.append(
            f"Closest treatment '{best['treatment']}' achieved mean GI {best['average_gi']}% (target: {target_gi}%)."
        )

    return {
        "optimal_treatments": ranked[:5],
        "target_gi": target_gi,
        "recommendations": recommendations,
    }
