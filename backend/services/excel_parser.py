import pandas as pd
from io import BytesIO


def parse_excel(file_bytes: bytes) -> list[dict]:
    """
    Parse Excel file with flexible column name matching.
    Handles various column naming conventions.
    """
    df = pd.read_excel(BytesIO(file_bytes), engine="openpyxl")
    
    if df.empty:
        raise ValueError("Excel file is empty")
    
    # Normalize column names: lowercase and strip whitespace
    df.columns = df.columns.str.lower().str.strip()
    
    # Define flexible column mapping with multiple possible names
    column_mapping = {
        "day_number": ["day_number", "day", "day_num", "day number", "d"],
        "treatment_ratio": ["treatment_ratio", "treatment", "treatment ratio", "trt", "ratio", "t"],
        "germ_count": ["germ_count", "germ", "germ count", "germination count", "germ_count_percentage", "gc"],
        "root_length": ["root_length", "root", "root_length_cm", "root length", "root length (cm)", "rl"],
        "shoot_height": ["shoot_height", "shoot", "shoot_height_cm", "shoot height", "shoot height (cm)", "sh"],
    }
    
    # Find actual column names in the dataframe
    found_cols = {}
    for target_col, possible_names in column_mapping.items():
        for possible_name in possible_names:
            if possible_name in df.columns:
                found_cols[target_col] = possible_name
                break
        if target_col not in found_cols:
            found_cols[target_col] = None
    
    # Check for missing critical columns
    missing_cols = [col for col, found in found_cols.items() if found is None]
    if missing_cols:
        available_cols = ", ".join(df.columns.tolist())
        raise ValueError(
            f"Missing critical columns: {', '.join(missing_cols)}. "
            f"Available columns: {available_cols}. "
            f"Expected columns: {', '.join(column_mapping.keys())}"
        )
    
    records = []
    for idx, row in df.iterrows():
        try:
            # Safely extract and convert values
            day_num = row.get(found_cols["day_number"])
            treatment = row.get(found_cols["treatment_ratio"])
            germ = row.get(found_cols["germ_count"])
            root = row.get(found_cols["root_length"])
            shoot = row.get(found_cols["shoot_height"])
            
            # Handle NaN values
            day_num = int(day_num) if pd.notna(day_num) else 0
            treatment = str(treatment).strip() if pd.notna(treatment) else "control"
            germ = int(germ) if pd.notna(germ) else 0
            root = float(root) if pd.notna(root) else 0.0
            shoot = float(shoot) if pd.notna(shoot) else 0.0
            
            records.append({
                "day_number": day_num,
                "treatment_ratio": treatment,
                "germ_count": germ,
                "root_length": root,
                "shoot_height": shoot,
            })
        except (ValueError, TypeError) as e:
            raise ValueError(f"Error parsing row {idx + 1}: {str(e)}")
    
    if not records:
        raise ValueError("No valid data rows found in Excel file")
    
    return records
