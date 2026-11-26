from typing import List, Dict, Any
import numpy as np
from scipy import stats
from sklearn.linear_model import LinearRegression


class TimeSeriesForecastService:
    """
    Generate linear-regression time-series projections with 95% prediction intervals.
    Assumes daily aggregated observations (one summary value per day) and linear trend.
    """

    @staticmethod
    def _forecast_series(
        days: List[float],
        values: List[float],
        days_ahead: int = 14,
        confidence: float = 0.95,
        clip_min: float = 0.0,
        clip_max: float = 200.0,
    ) -> Dict[str, Any]:
        if len(days) < 2 or len(set(days)) < 2:
            return {"error": "Need observations across at least 2 distinct days to fit a time-series trend."}

        X = np.array(days, dtype=float).reshape(-1, 1)
        y = np.array(values, dtype=float)

        model = LinearRegression()
        model.fit(X, y)

        last_day = int(np.max(X))
        future_X = np.array([[last_day + i] for i in range(1, days_ahead + 1)], dtype=float)
        future_y = model.predict(future_X)

        n = len(X)
        residuals = y - model.predict(X)
        if n > 2:
            mse = float(np.sum(residuals ** 2) / (n - 2))
            std_err = float(np.sqrt(mse))
            t_val = float(stats.t.ppf((1.0 + confidence) / 2.0, n - 2))
        else:
            std_err = 0.0
            t_val = 0.0

        X_mean = float(np.mean(X))
        ss_x = float(np.sum((X - X_mean) ** 2))
        denom = ss_x if ss_x > 0 else 1.0

        forecast = []
        for x_future, pred in zip(future_X.flatten(), future_y):
            if n > 2 and std_err > 0:
                se_pred = std_err * float(np.sqrt(1.0 + 1.0 / n + ((x_future - X_mean) ** 2) / denom))
                margin = t_val * se_pred
            else:
                margin = 0.0
            forecast.append({
                "day": int(x_future),
                "predicted": round(float(np.clip(pred, clip_min, clip_max)), 2),
                "upper_bound": round(float(np.clip(pred + margin, clip_min, clip_max)), 2),
                "lower_bound": round(float(np.clip(pred - margin, clip_min, clip_max)), 2),
            })

        r_sq = float(model.score(X, y)) if not np.all(y == y[0]) else 0.0
        return {
            "forecast": forecast,
            "r_squared": round(max(0.0, r_sq), 4),
            "slope": round(float(model.coef_[0]), 4),
            "intercept": round(float(model.intercept_), 4),
            "confidence_level": confidence,
            "n_days_observed": len(set(days)),
            "note": (
                "95% prediction intervals require >= 3 distinct observation days; "
                "extrapolation assumes linear continuation of observed trend."
            ),
        }

    @staticmethod
    def predict_growth_trend(
        historical_data: List[Dict[str, Any]],
        days_ahead: int = 14,
        confidence: float = 0.95,
    ) -> Dict[str, Any]:
        if not historical_data or len(historical_data) < 2:
            return {"error": "Insufficient data (need at least 2 distinct observation days)"}
        days = [float(d["day"]) for d in historical_data]
        vals = [float(d["growth"]) for d in historical_data]
        return TimeSeriesForecastService._forecast_series(days, vals, days_ahead, confidence, 0.0, 200.0)

    @staticmethod
    def predict_toxicity_trend(
        historical_data: List[Dict[str, Any]],
        days_ahead: int = 14,
        confidence: float = 0.95,
    ) -> Dict[str, Any]:
        if not historical_data or len(historical_data) < 2:
            return {"error": "Insufficient data (need at least 2 distinct observation days)"}
        days = [float(d["day"]) for d in historical_data]
        vals = [float(d["toxicity"]) for d in historical_data]
        return TimeSeriesForecastService._forecast_series(days, vals, days_ahead, confidence, 0.0, 100.0)

    @staticmethod
    def calculate_risk_score(historical_data: List[Dict[str, Any]]) -> str:
        if not historical_data or len(historical_data) < 2:
            return "UNKNOWN"
        days = [float(d["day"]) for d in historical_data]
        if len(set(days)) < 2:
            return "UNKNOWN"
        X = np.array(days).reshape(-1, 1)
        y = np.array([float(d["growth"]) for d in historical_data])
        model = LinearRegression()
        model.fit(X, y)
        slope = float(model.coef_[0])
        if slope > 1.5:
            return "IMPROVING"
        elif slope < -1.5:
            return "DECLINING"
        return "STABLE"
