def check_compliance(ph: float, ec: float, cn_ratio: float, chromium_mg_kg: float,
                      ecoli_present: bool, salmonella_present: bool) -> dict:
    flags = []
    passed = True

    if not (5.5 <= ph <= 8.5):
        flags.append(f"pH {ph} outside safe range (5.5–8.5)")
        passed = False

    if ec > 4.0:
        flags.append(f"EC {ec} exceeds threshold (4.0 dS/m)")
        passed = False

    if cn_ratio > 25:
        flags.append(f"C:N ratio {cn_ratio} exceeds limit (25:1)")
        passed = False

    if chromium_mg_kg > 50:
        flags.append(f"Chromium {chromium_mg_kg} mg/kg exceeds FCO limit (50)")
        passed = False

    if ecoli_present:
        flags.append("E. coli detected — sanitization failure")
        passed = False

    if salmonella_present:
        flags.append("Salmonella detected — sanitization failure")
        passed = False

    return {
        "passed": passed,
        "flags": flags,
        "grade": "COMPLIANT" if passed else "NON-COMPLIANT"
    }
