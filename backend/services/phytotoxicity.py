import pandas as pd
import numpy as np
from scipy import stats
from sklearn.linear_model import LinearRegression
from sklearn.preprocessing import PolynomialFeatures
from typing import List, Dict, Optional
import warnings
warnings.filterwarnings('ignore')

def calculate_gi(control_seeds: int, test_seeds: int, control_length: float, test_length: float) -> dict:
    if control_seeds == 0 or control_length == 0:
        return {"gi_index": 0.0, "inhibition_pct": 100.0, "verdict": "INVALID"}

    gi = (test_seeds / control_seeds) * (test_length / control_length) * 100

    if gi >= 80:
        verdict = "SAFE"
    elif gi >= 50:
        verdict = "MARGINAL"
    else:
        verdict = "TOXIC"

    inhibition = max(0.0, 100.0 - gi)

    return {
        "gi_index": round(gi, 2),
        "inhibition_pct": round(inhibition, 2),
        "verdict": verdict,
    }


def calculate_r_squared_from_trials(trials: list) -> float:
    """Calculate R² from control vs treatment root length relationship"""
    if not trials:
        return None

    df = pd.DataFrame([{
        "treatment_ratio": t.treatment_ratio,
        "root_length": t.root_length,
    } for t in trials])

    # Separate control and test data
    control = df[df["treatment_ratio"].str.lower() == "control"]
    test = df[df["treatment_ratio"].str.lower() != "control"]

    if control.empty or test.empty or len(control) < 2 or len(test) < 2:
        return None

    # Create paired observations for regression
    control_lengths = control["root_length"].values
    test_lengths = test["root_length"].values

    # Use control as X and test as Y for regression
    min_len = min(len(control_lengths), len(test_lengths))
    if min_len < 2:
        return None

    x = control_lengths[:min_len]
    y = test_lengths[:min_len]

    slope, intercept, r_value, p_value, std_err = stats.linregress(x, y)
    return round(r_value ** 2, 4)


def calculate_gi_from_trials(trials: list) -> dict:
    if not trials:
        return {"gi_index": 0.0, "inhibition_pct": 100.0, "verdict": "NO_DATA"}

    df = pd.DataFrame([{
        "treatment_ratio": t.treatment_ratio,
        "germ_count": t.germ_count,
        "root_length": t.root_length,
    } for t in trials])

    control = df[df["treatment_ratio"].str.lower() == "control"]
    test = df[df["treatment_ratio"].str.lower() != "control"]

    if control.empty or test.empty:
        return {"gi_index": 0.0, "inhibition_pct": 100.0, "verdict": "MISSING_CONTROL"}

    ctrl_seeds = control["germ_count"].mean()
    ctrl_length = control["root_length"].mean()
    test_seeds = test["germ_count"].mean()
    test_length = test["root_length"].mean()

    return calculate_gi(int(ctrl_seeds), int(test_seeds), ctrl_length, test_length)


def predict_future_gi(trials: list, future_days: List[int] = None) -> Dict:
    """
    Predict future GI values based on current trial data trends.
    Uses polynomial regression to forecast germination index over time.
    """
    if not trials or len(trials) < 3:
        return {
            "predictions": [],
            "confidence_score": 0.0,
            "trend": "insufficient_data",
            "recommendations": ["Need at least 3 trial data points for reliable predictions"]
        }

    # Prepare data
    df = pd.DataFrame([{
        "day": t.day_number,
        "treatment": t.treatment_ratio,
        "germ_count": t.germ_count,
        "root_length": t.root_length,
        "shoot_height": t.shoot_height
    } for t in trials])

    # Separate control and treatment data
    control_data = df[df["treatment"].str.lower() == "control"]
    treatment_data = df[df["treatment"].str.lower() != "control"]

    if control_data.empty or treatment_data.empty:
        return {
            "predictions": [],
            "confidence_score": 0.0,
            "trend": "missing_control_or_treatment",
            "recommendations": ["Both control and treatment data required for predictions"]
        }

    # Default future days if not provided
    if future_days is None:
        max_day = max(int(df["day"].max()), 14)  # Default to 14 days max
        future_days = list(range(int(df["day"].max()) + 1, max_day + 1))

    predictions = []
    confidence_scores = []

    # Predict for each treatment type
    for treatment_name in df["treatment"].unique():
        treatment_subset = df[df["treatment"] == treatment_name]

        if len(treatment_subset) < 2:
            continue

        # Calculate GI over time for this treatment
        gi_values = []
        days = []

        for day in sorted(treatment_subset["day"].unique()):
            day_data = treatment_subset[treatment_subset["day"] == day]

            if treatment_name.lower() == "control":
                # For control, GI is always 100% by definition
                gi_values.append(100.0)
            else:
                # Calculate GI relative to control at same day
                control_at_day = control_data[control_data["day"] == day]
                if not control_at_day.empty:
                    ctrl_seeds = control_at_day["germ_count"].mean()
                    ctrl_length = control_at_day["root_length"].mean()
                    test_seeds = day_data["germ_count"].mean()
                    test_length = day_data["root_length"].mean()

                    gi_result = calculate_gi(int(ctrl_seeds), int(test_seeds), ctrl_length, test_length)
                    gi_values.append(gi_result["gi_index"])
                else:
                    continue

            days.append(day)

        if len(days) < 2:
            continue

        # Fit polynomial regression model
        try:
            # Use polynomial features for better curve fitting
            poly = PolynomialFeatures(degree=min(2, len(days)-1))
            X_poly = poly.fit_transform(np.array(days).reshape(-1, 1))

            model = LinearRegression()
            model.fit(X_poly, gi_values)

            # Calculate R² for confidence
            r_squared = model.score(X_poly, gi_values)
            confidence_scores.append(r_squared)

            # Predict future values
            for future_day in future_days:
                future_X = poly.transform(np.array([[future_day]]))
                predicted_gi = max(0, min(100, model.predict(future_X)[0]))  # Clamp to 0-100%

                predictions.append({
                    "day": future_day,
                    "treatment": treatment_name,
                    "predicted_gi": round(predicted_gi, 2),
                    "predicted_inhibition": round(max(0, 100 - predicted_gi), 2),
                    "predicted_verdict": "SAFE" if predicted_gi >= 50 else "TOXIC" if predicted_gi < 20 else "UNCERTAIN"
                })

        except Exception as e:
            continue

    # Sort predictions by day
    predictions.sort(key=lambda x: (x["day"], x["treatment"]))

    # Determine overall trend
    if not predictions:
        trend = "no_predictions"
        recommendations = ["Unable to generate predictions with current data"]
    else:
        avg_confidence = np.mean(confidence_scores) if confidence_scores else 0.0

        # Analyze trend direction
        recent_predictions = [p for p in predictions if p["treatment"].lower() != "control"][-3:]  # Last 3 predictions
        if recent_predictions:
            gi_trend = recent_predictions[-1]["predicted_gi"] - recent_predictions[0]["predicted_gi"]
            if gi_trend > 5:
                trend = "improving"
                recommendations = ["GI showing positive trend - continue monitoring", "Consider extending trial duration"]
            elif gi_trend < -5:
                trend = "worsening"
                recommendations = ["GI declining - investigate treatment effects", "Consider treatment adjustment"]
            else:
                trend = "stable"
                recommendations = ["GI stable - maintain current conditions", "Ready for final assessment"]
        else:
            trend = "stable"
            recommendations = ["Predictions generated successfully"]

        confidence_score = round(avg_confidence, 4)

    return {
        "predictions": predictions,
        "confidence_score": confidence_score,
        "trend": trend,
        "recommendations": recommendations,
        "model_info": {
            "data_points_used": len(trials),
            "treatments_analyzed": len(df["treatment"].unique()),
            "prediction_horizon": f"Days {min(future_days)}-{max(future_days)}" if future_days else "N/A"
        }
    }


def predict_optimal_treatment(trials: list, target_gi: float = 80.0) -> Dict:
    """
    Predict optimal treatment ratios for achieving target GI.
    Analyzes current data to recommend treatment adjustments.
    """
    if not trials or len(trials) < 3:
        return {
            "optimal_treatments": [],
            "recommendations": ["Insufficient data for treatment optimization"]
        }

    df = pd.DataFrame([{
        "day": t.day_number,
        "treatment": t.treatment_ratio,
        "germ_count": t.germ_count,
        "root_length": t.root_length
    } for t in trials])

    # Calculate current GI for each treatment
    treatment_performance = []

    for treatment in df["treatment"].unique():
        if treatment.lower() == "control":
            continue

        treatment_data = df[df["treatment"] == treatment]
        gi_scores = []

        for day in treatment_data["day"].unique():
            day_treatment = treatment_data[treatment_data["day"] == day]
            day_control = df[(df["treatment"].str.lower() == "control") & (df["day"] == day)]

            if not day_control.empty and not day_treatment.empty:
                ctrl_seeds = day_control["germ_count"].mean()
                ctrl_length = day_control["root_length"].mean()
                test_seeds = day_treatment["germ_count"].mean()
                test_length = day_treatment["root_length"].mean()

                gi_result = calculate_gi(int(ctrl_seeds), int(test_seeds), ctrl_length, test_length)
                gi_scores.append(gi_result["gi_index"])

        if gi_scores:
            avg_gi = np.mean(gi_scores)
            treatment_performance.append({
                "treatment": treatment,
                "average_gi": round(avg_gi, 2),
                "distance_from_target": abs(avg_gi - target_gi),
                "performance_rating": "excellent" if avg_gi >= 80 else "good" if avg_gi >= 60 else "poor"
            })

    # Sort by closest to target
    treatment_performance.sort(key=lambda x: x["distance_from_target"])

    recommendations = []
    if treatment_performance:
        best_treatment = treatment_performance[0]
        if best_treatment["average_gi"] >= target_gi:
            recommendations.append(f"Current treatment '{best_treatment['treatment']}' achieves target GI")
        else:
            recommendations.append(f"Adjust treatment towards '{best_treatment['treatment']}' pattern")
            recommendations.append(f"Target GI: {target_gi}%, Current best: {best_treatment['average_gi']}%")

    return {
        "optimal_treatments": treatment_performance[:3],  # Top 3 recommendations
        "target_gi": target_gi,
        "recommendations": recommendations
    }
