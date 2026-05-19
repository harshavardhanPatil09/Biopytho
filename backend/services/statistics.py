import numpy as np
from scipy import stats


def calculate_r_squared(root_lengths: list[float]) -> float:
    if len(root_lengths) < 3:
        return 0.0

    x = np.arange(len(root_lengths))
    y = np.array(root_lengths)

    slope, intercept, r_value, p_value, std_err = stats.linregress(x, y)
    return round(r_value ** 2, 4)
