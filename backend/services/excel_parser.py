from io import BytesIO
import zipfile
from typing import Optional
import openpyxl
import pandas as pd

ALLOWED_EXTENSIONS = (".xlsx",)
ALLOWED_MIME_TYPES = {
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/octet-stream",
    "",
}
XLSX_MAGIC = b"PK\x03\x04"

MAX_ZIP_ENTRIES = 200
MAX_DECOMPRESSED_BYTES = 25 * 1024 * 1024  # 25 MB
MAX_COMPRESSION_RATIO = 100.0
MAX_WORKSHEET_ROWS = 5000
MAX_WORKSHEET_COLUMNS = 50


def validate_excel_signature(file_bytes: bytes, filename: Optional[str] = None) -> None:
    if len(file_bytes) < 4:
        raise ValueError("Uploaded Excel file is empty or corrupted.")
    header = file_bytes[:4]
    lower_name = (filename or "").lower()
    if lower_name.endswith(".xls"):
        raise ValueError("Legacy .xls files are not supported. Please convert and upload an .xlsx workbook.")
    if header != XLSX_MAGIC:
        raise ValueError("File content does not match a valid .xlsx Excel workbook.")


def validate_xlsx_archive_and_dimensions(file_bytes: bytes) -> None:
    """Validate OOXML ZIP structure, protect against ZIP bombs, and bound worksheet dimensions."""
    try:
        with zipfile.ZipFile(BytesIO(file_bytes), "r") as zf:
            infos = zf.infolist()
            if len(infos) == 0:
                raise ValueError("Uploaded .xlsx archive is empty.")
            if len(infos) > MAX_ZIP_ENTRIES:
                raise ValueError(f"Workbook contains too many archive entries (max {MAX_ZIP_ENTRIES}).")

            names = set(zf.namelist())
            if "[Content_Types].xml" not in names or not any(n.startswith("xl/workbook") for n in names):
                raise ValueError("Archive is not a valid .xlsx Excel workbook.")

            total_uncompressed = 0
            for info in infos:
                if info.file_size < 0 or info.compress_size < 0:
                    raise ValueError("Malformed ZIP entry sizes in .xlsx workbook.")
                total_uncompressed += info.file_size
                if total_uncompressed > MAX_DECOMPRESSED_BYTES:
                    raise ValueError("Decompressed .xlsx workbook exceeds the 25 MB safety limit.")
                if info.compress_size > 0 and info.file_size > 1024 * 1024:
                    ratio = info.file_size / info.compress_size
                    if ratio > MAX_COMPRESSION_RATIO:
                        raise ValueError("Suspicious compression ratio detected in .xlsx workbook.")
    except zipfile.BadZipFile:
        raise ValueError("Malformed or corrupted .xlsx ZIP archive.")

    wb = None
    try:
        wb = openpyxl.load_workbook(BytesIO(file_bytes), read_only=True, data_only=True)
        if not wb.sheetnames:
            raise ValueError("Excel workbook contains no worksheets.")
        ws = wb[wb.sheetnames[0]]
        max_row = ws.max_row or 0
        max_col = ws.max_column or 0
        if max_row > MAX_WORKSHEET_ROWS:
            raise ValueError(f"Worksheet exceeds maximum allowed {MAX_WORKSHEET_ROWS} rows (found {max_row}).")
        if max_col > MAX_WORKSHEET_COLUMNS:
            raise ValueError(f"Worksheet exceeds maximum allowed {MAX_WORKSHEET_COLUMNS} columns (found {max_col}).")
    except ValueError:
        raise
    except Exception:
        raise ValueError("Malformed or unreadable .xlsx workbook.")
    finally:
        if wb is not None:
            wb.close()


def validate_upload_metadata(filename: Optional[str], content_type: Optional[str], size_bytes: int, max_bytes: int) -> None:
    if not filename or not filename.lower().endswith(ALLOWED_EXTENSIONS):
        raise ValueError("Invalid file type. Only .xlsx Excel workbooks are supported.")
    if content_type and content_type.lower() not in ALLOWED_MIME_TYPES:
        raise ValueError(f"Unsupported MIME type '{content_type}'. Please upload a valid .xlsx Excel workbook.")
    if size_bytes == 0:
        raise ValueError("Uploaded file is empty.")
    if size_bytes > max_bytes:
        max_mb = max_bytes / (1024 * 1024)
        raise ValueError(f"File exceeds maximum allowed size of {max_mb:.1f} MB.")


def parse_excel(file_bytes: bytes) -> list[dict]:
    """
    Parse and strictly validate an .xlsx spreadsheet of trial observations.
    Rejects non-.xlsx files, ZIP bombs, excessive dimensions, missing required columns,
    blank/NaN required values, negative measurements, impossible germ_count > seeds_total,
    and duplicate (day, treatment, replicate) rows.
    """
    if not file_bytes:
        raise ValueError("Uploaded Excel file is empty.")

    validate_excel_signature(file_bytes)
    validate_xlsx_archive_and_dimensions(file_bytes)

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
