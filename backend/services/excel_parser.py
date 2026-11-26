from io import BytesIO
from typing import Optional
import pandas as pd

ALLOWED_EXTENSIONS = (".xlsx", ".xls")
ALLOWED_MIME_TYPES = {
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-excel",
    "application/octet-stream",
    "",
}
XLSX_MAGIC = b"PK\x03\x04"
XLS_MAGIC = b"\xd0\xcf\x11\xe0"


def validate_excel_signature(file_bytes: bytes, filename: Optional[str] = None) -> None:
    if len(file_bytes) < 4:
        raise ValueError("Uploaded Excel file is empty or corrupted.")
    header = file_bytes[:4]
    lower_name = (filename or "").lower()
    if lower_name.endswith(".xlsx") and header != XLSX_MAGIC:
        raise ValueError("File content does not match a valid .xlsx Excel workbook.")
    if lower_name.endswith(".xls") and header != XLS_MAGIC:
        raise ValueError("File content does not match a valid .xls Excel workbook.")
    if header not in (XLSX_MAGIC, XLS_MAGIC):
        raise ValueError("Unsupported file signature. Please upload a valid .xlsx or .xls Excel file.")


def validate_upload_metadata(filename: Optional[str], content_type: Optional[str], size_bytes: int, max_bytes: int) -> None:
    if not filename or not filename.lower().endswith(ALLOWED_EXTENSIONS):
        raise ValueError("Invalid file type. Only .xlsx and .xls Excel files are supported.")
    if content_type and content_type.lower() not in ALLOWED_MIME_TYPES:
        raise ValueError(f"Unsupported MIME type '{content_type}'. Please upload a valid Excel spreadsheet.")
    if size_bytes == 0:
        raise ValueError("Uploaded file is empty.")
    if size_bytes > max_bytes:
        max_mb = max_bytes / (1024 * 1024)
        raise ValueError(f"File exceeds maximum allowed size of {max_mb:.1f} MB.")


def parse_excel(file_bytes: bytes) -> list[dict]:
    """
    Parse and strictly validate an Excel spreadsheet of trial observations.
    Rejects missing required columns, blank/NaN required values, negative measurements,
    impossible germ_count > seeds_total, and duplicate (day, treatment, replicate) rows.
    """
    if not file_bytes:
        raise ValueError("Uploaded Excel file is empty.")

    validate_excel_signature(file_bytes)

    try:
        df = pd.read_excel(BytesIO(file_bytes), engine="openpyxl")
    except Exception:
        raise ValueError("Malformed or unreadable Excel workbook. Ensure the file is a valid .xlsx spreadsheet.")

    if df.empty:
        raise ValueError("Excel file contains no data rows.")

    # Drop completely empty rows
    df = df.dropna(how="all")
    if df.empty:
        raise ValueError("Excel file contains only blank rows.")

    # Normalize column names: lowercase and strip whitespace
    df.columns = [str(c).lower().strip() for c in df.columns]

    required_mapping = {
        "day_number": ["day_number", "day", "day_num", "day number", "d"],
        "treatment_ratio": ["treatment_ratio", "treatment", "treatment ratio", "trt", "ratio", "t"],
        "germ_count": ["germ_count", "germ", "germ count", "germination count", "gc"],
        "root_length": ["root_length", "root", "root_length_cm", "root length", "root length (cm)", "rl"],
        "shoot_height": ["shoot_height", "shoot", "shoot_height_cm", "shoot height", "shoot height (cm)", "sh"],
    }

    optional_mapping = {
        "replicate": ["replicate", "rep", "replicate_no", "rep_no"],
        "seeds_total": ["seeds_total", "total_seeds", "seeds", "n_seeds"],
    }

    found_cols: dict[str, Optional[str]] = {}
    for target_col, possible_names in required_mapping.items():
        found_cols[target_col] = next((name for name in possible_names if name in df.columns), None)

    missing_cols = [col for col, found in found_cols.items() if found is None]
    if missing_cols:
        available_cols = ", ".join(df.columns.tolist())
        raise ValueError(
            f"Missing required columns: {', '.join(missing_cols)}. "
            f"Available columns: [{available_cols}]. "
            f"Required: day_number, treatment_ratio, germ_count, root_length, shoot_height."
        )

    for target_col, possible_names in optional_mapping.items():
        found_cols[target_col] = next((name for name in possible_names if name in df.columns), None)

    records: list[dict] = []
    seen_keys: dict[tuple, int] = {}

    for idx, row in df.iterrows():
        excel_row = int(idx) + 2  # +2 accounts for 0-index and header row

        raw_day = row.get(found_cols["day_number"])
        raw_treatment = row.get(found_cols["treatment_ratio"])
        raw_germ = row.get(found_cols["germ_count"])
        raw_root = row.get(found_cols["root_length"])
        raw_shoot = row.get(found_cols["shoot_height"])

        # Reject missing values in required fields
        missing_fields = []
        if pd.isna(raw_day):
            missing_fields.append("day_number")
        if pd.isna(raw_treatment) or str(raw_treatment).strip() == "":
            missing_fields.append("treatment_ratio")
        if pd.isna(raw_germ):
            missing_fields.append("germ_count")
        if pd.isna(raw_root):
            missing_fields.append("root_length")
        if pd.isna(raw_shoot):
            missing_fields.append("shoot_height")
        if missing_fields:
            raise ValueError(f"Row {excel_row}: missing required value(s) for {', '.join(missing_fields)}.")

        try:
            day_float = float(raw_day)
            if not day_float.is_integer():
                raise ValueError("day_number must be an integer")
            day_num = int(day_float)

            treatment = str(raw_treatment).strip()

            germ_float = float(raw_germ)
            if not germ_float.is_integer():
                raise ValueError("germ_count must be an integer")
            germ = int(germ_float)

            root = float(raw_root)
            shoot = float(raw_shoot)
        except (ValueError, TypeError) as exc:
            raise ValueError(f"Row {excel_row}: invalid data type ({exc}).")

        if day_num < 0 or day_num > 365:
            raise ValueError(f"Row {excel_row}: day_number ({day_num}) must be between 0 and 365.")
        if germ < 0:
            raise ValueError(f"Row {excel_row}: germ_count ({germ}) cannot be negative.")
        if root < 0:
            raise ValueError(f"Row {excel_row}: root_length ({root}) cannot be negative.")
        if shoot < 0:
            raise ValueError(f"Row {excel_row}: shoot_height ({shoot}) cannot be negative.")

        replicate = 1
        if found_cols["replicate"] and pd.notna(row.get(found_cols["replicate"])):
            try:
                rep_val = float(row.get(found_cols["replicate"]))
                if not rep_val.is_integer() or int(rep_val) < 1:
                    raise ValueError("replicate must be a positive integer")
                replicate = int(rep_val)
            except (ValueError, TypeError) as exc:
                raise ValueError(f"Row {excel_row}: invalid replicate ({exc}).")

        seeds_total = None
        if found_cols["seeds_total"] and pd.notna(row.get(found_cols["seeds_total"])):
            try:
                st_val = float(row.get(found_cols["seeds_total"]))
                if not st_val.is_integer() or int(st_val) < 1:
                    raise ValueError("seeds_total must be a positive integer")
                seeds_total = int(st_val)
            except (ValueError, TypeError) as exc:
                raise ValueError(f"Row {excel_row}: invalid seeds_total ({exc}).")
            if germ > seeds_total:
                raise ValueError(
                    f"Row {excel_row}: germ_count ({germ}) cannot exceed seeds_total ({seeds_total})."
                )

        dup_key = (day_num, treatment.lower(), replicate)
        if dup_key in seen_keys:
            raise ValueError(
                f"Row {excel_row}: duplicate record for day={day_num}, treatment='{treatment}', "
                f"replicate={replicate} (first seen at row {seen_keys[dup_key]})."
            )
        seen_keys[dup_key] = excel_row

        records.append({
            "day_number": day_num,
            "treatment_ratio": treatment,
            "replicate": replicate,
            "seeds_total": seeds_total,
            "germ_count": germ,
            "root_length": root,
            "shoot_height": shoot,
        })

    if not records:
        raise ValueError("No valid data rows found in Excel file.")

    return records
