from sklearn.linear_model import LinearRegression
import numpy as np
from scipy import stats
from typing import List, Dict, Any, Tuple

class TimeSeriesForecastService:
    """Generate time-series predictions with 95% confidence intervals using Linear Regression."""

    @staticmethod
    def predict_growth_trend(
        historical_data: List[Dict[str, Any]], 
        days_ahead: int = 14, 
        confidence: float = 0.95
    ) -> Dict[str, Any]:
        """
        Forecast growth trend using linear regression.
        
        Args:
            historical_data: List of dicts with 'day' and 'growth' keys
            days_ahead: Number of days to forecast
            confidence: Confidence level (default 95%)
        
        Returns:
            Dict with forecast, confidence bands, and metadata
        """
        if not historical_data or len(historical_data) < 2:
            return {"error": "Insufficient data (need at least 2 data points)"}

        # Extract historical values
        X = np.array([[d.get("day", i)] for i, d in enumerate(historical_data)])
        y = np.array([d.get("growth", 0) for d in historical_data])

        # Fit linear regression
        model = LinearRegression()
        model.fit(X, y)

        # Generate future days
        last_day = X[-1][0]
        future_X = np.array([[last_day + i] for i in range(1, days_ahead + 1)])
        future_y = model.predict(future_X)

        # Calculate confidence interval (95%)
        n = len(X)
        residuals = y - model.predict(X)
        mse = np.sum(residuals ** 2) / (n - 2)
        std_err = np.sqrt(mse)

        # Calculate prediction standard error for each future point
        X_mean = X.mean()
        ss_x = np.sum((X - X_mean) ** 2)
        
        t_val = stats.t.ppf((1 + confidence) / 2, n - 2)
        
        ci_bands = []
        for x_future in future_X:
            se_pred = std_err * np.sqrt(1 + 1/n + (x_future[0] - X_mean) ** 2 / ss_x)
            margin = t_val * se_pred
            ci_bands.append(margin)

        # Build forecast response
        forecast = []
        for i, (day, pred) in enumerate(zip(future_X.flatten(), future_y)):
            forecast.append({
                "day": int(day),
                "predicted": float(np.clip(pred, 0, 100)),  # Clip to 0-100 range
                "upper_bound": float(np.clip(pred + ci_bands[i], 0, 100)),
                "lower_bound": float(np.clip(pred - ci_bands[i], 0, 100))
            })

        return {
            "forecast": forecast,
            "r_squared": float(model.score(X, y)),
            "slope": float(model.coef_[0]),
            "intercept": float(model.intercept_),
            "confidence_level": confidence
        }

    @staticmethod
    def predict_toxicity_trend(
        historical_data: List[Dict[str, Any]], 
        days_ahead: int = 14,
        confidence: float = 0.95
    ) -> Dict[str, Any]:
        """
        Forecast toxicity trend using linear regression.
        
        Args:
            historical_data: List of dicts with 'day' and 'toxicity' keys
            days_ahead: Number of days to forecast
            confidence: Confidence level (default 95%)
        
        Returns:
            Dict with forecast, confidence bands, and metadata
        """
        if not historical_data or len(historical_data) < 2:
            return {"error": "Insufficient data (need at least 2 data points)"}

        # Extract historical values
        X = np.array([[d.get("day", i)] for i, d in enumerate(historical_data)])
        y = np.array([d.get("toxicity", 0) for d in historical_data])

        # Fit linear regression
        model = LinearRegression()
        model.fit(X, y)

        # Generate future days
        last_day = X[-1][0]
        future_X = np.array([[last_day + i] for i in range(1, days_ahead + 1)])
        future_y = model.predict(future_X)

        # Calculate confidence interval
        n = len(X)
        residuals = y - model.predict(X)
        mse = np.sum(residuals ** 2) / (n - 2) if n > 2 else np.var(residuals)
        std_err = np.sqrt(mse)

        X_mean = X.mean()
        ss_x = np.sum((X - X_mean) ** 2)
        
        t_val = stats.t.ppf((1 + confidence) / 2, max(n - 2, 1))
        
        ci_bands = []
        for x_future in future_X:
            se_pred = std_err * np.sqrt(1 + 1/n + (x_future[0] - X_mean) ** 2 / ss_x)
            margin = t_val * se_pred
            ci_bands.append(margin)

        # Build forecast response
        forecast = []
        for i, (day, pred) in enumerate(zip(future_X.flatten(), future_y)):
            forecast.append({
                "day": int(day),
                "predicted": float(np.clip(pred, 0, 100)),
                "upper_bound": float(np.clip(pred + ci_bands[i], 0, 100)),
                "lower_bound": float(np.clip(pred - ci_bands[i], 0, 100))
            })

        return {
            "forecast": forecast,
            "r_squared": float(model.score(X, y)),
            "slope": float(model.coef_[0]),
            "intercept": float(model.intercept_),
            "confidence_level": confidence
        }

    @staticmethod
    def calculate_risk_score(historical_data: List[Dict[str, Any]]) -> str:
        """
        Assess future risk based on historical trend slope.
        
        Returns: "IMPROVING", "STABLE", or "DECLINING"
        """
        if not historical_data or len(historical_data) < 2:
            return "UNKNOWN"

        X = np.array([[d.get("day", i)] for i, d in enumerate(historical_data)])
        y = np.array([d.get("growth", 0) for d in historical_data])

        model = LinearRegression()
        model.fit(X, y)
        slope = model.coef_[0]

        if slope > 5:
            return "IMPROVING"
        elif slope < -5:
            return "DECLINING"
        else:
            return "STABLE"
