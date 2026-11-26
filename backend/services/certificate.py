from datetime import datetime, timezone
from io import BytesIO
from typing import Optional, Dict, Any, List
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import cm


def generate_certificate(
    batch_code: str,
    plant_species: str,
    gi_index: float,
    inhibition_pct: float,
    verdict: str,
    r_squared: Optional[float] = None,
    start_date: Optional[str] = None,
    gi_details: Optional[Dict[str, Any]] = None,
    chemical_data: Optional[Dict[str, Any]] = None,
    chemical_compliance: Optional[Dict[str, Any]] = None,
    trials: Optional[List[Dict[str, Any]]] = None,
) -> bytes:
    """
    Generate the BioPhyto Analytical Test Report PDF.
    Includes batch metadata, calculated indicators, treatment vs control breakdown,
    statistical summary, chemical screening (if present), methodology/units,
    generation timestamp, and non-accreditation disclaimer.
    """
    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, topMargin=1.8 * cm, bottomMargin=1.8 * cm)
    styles = getSampleStyleSheet()

    title_style = ParagraphStyle(
        "Title", parent=styles["Title"], fontSize=20, textColor=colors.HexColor("#005545"), spaceAfter=4
    )
    subtitle_style = ParagraphStyle(
        "Subtitle", parent=styles["Normal"], fontSize=10, textColor=colors.HexColor("#475569")
    )
    heading_style = ParagraphStyle(
        "Heading", parent=styles["Heading2"], fontSize=12, textColor=colors.HexColor("#005545"), spaceBefore=10, spaceAfter=6
    )
    body_style = ParagraphStyle("Body", parent=styles["Normal"], fontSize=9.5, leading=13)
    small_style = ParagraphStyle("Small", parent=styles["Normal"], fontSize=8.5, leading=11, textColor=colors.HexColor("#475569"))

    elements = []
    generated_ts = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")

    # Header
    elements.append(Paragraph("BioPhyto Analytical Test Report", title_style))
    elements.append(Paragraph(f"Phytotoxicity & Germination Index Summary • Generated: {generated_ts}", subtitle_style))
    elements.append(Spacer(1, 0.5 * cm))

    # Batch & Summary Results Table
    rsg_val = gi_details.get("rsg_pct") if gi_details else None
    rrg_val = gi_details.get("rrg_pct") if gi_details else None

    summary_rows = [
        ["Parameter", "Measured / Calculated Value"],
        ["Batch Code", str(batch_code)],
        ["Test Plant Species", str(plant_species)],
        ["Experiment Start Date", str(start_date or "Not specified")],
        ["Germination Index (GI)", f"{gi_index:.2f}%" if gi_index is not None else "N/A"],
        ["Relative Seed Germination (RSG)", f"{rsg_val:.2f}%" if rsg_val is not None else "N/A"],
        ["Relative Root Growth (RRG)", f"{rrg_val:.2f}%" if rrg_val is not None else "N/A"],
        ["Inhibition %", f"{inhibition_pct:.2f}%" if inhibition_pct is not None else "N/A"],
        ["Coefficient of Determination (R²)", f"{r_squared:.4f}" if r_squared is not None else "N/A (< 3 distinct levels)"],
        ["Analytical Classification", str(verdict)],
    ]

    table = Table(summary_rows, colWidths=[8 * cm, 8.5 * cm])
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#005545")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 9.5),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 1), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 1), (-1, -1), 6),
    ]))
    elements.append(table)
    elements.append(Spacer(1, 0.4 * cm))

    # Verdict Callout
    verdict_color = "#065f46" if verdict == "SAFE" else "#b45309" if verdict in ("MARGINAL", "UNCERTAIN") else "#b91c1c"
    elements.append(Paragraph(
        f'<font color="{verdict_color}" size="13"><b>CLASSIFICATION: {verdict}</b></font>',
        styles["Normal"]
    ))
    elements.append(Spacer(1, 0.3 * cm))

    # Treatment vs Control Breakdown
    day_breakdown = (gi_details or {}).get("day_breakdown") or []
    if day_breakdown:
        elements.append(Paragraph("Treatment vs. Same-Day Control Breakdown", heading_style))
        bd_rows = [["Day", "Treatment", "Ctrl Germ", "Trt Germ", "Ctrl Root (cm)", "Trt Root (cm)", "RSG %", "RRG %", "GI %"]]
        for row in day_breakdown[:20]:
            bd_rows.append([
                str(row["day_number"]),
                str(row["treatment_ratio"]),
                f"{row['control_germ_mean']:.1f}",
                f"{row['treatment_germ_mean']:.1f}",
                f"{row['control_root_mean']:.2f}",
                f"{row['treatment_root_mean']:.2f}",
                f"{row['rsg_pct']:.1f}",
                f"{row['rrg_pct']:.1f}",
                f"{row['gi_index']:.1f}",
            ])
        bd_table = Table(bd_rows, colWidths=[1.2*cm, 2.8*cm, 1.8*cm, 1.8*cm, 2.1*cm, 2.1*cm, 1.5*cm, 1.5*cm, 1.7*cm])
        bd_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f766e")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 8),
            ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
            ("ALIGN", (2, 1), (-1, -1), "RIGHT"),
        ]))
        elements.append(bd_table)
        elements.append(Spacer(1, 0.3 * cm))

    # Statistical Summary
    stats_info = (gi_details or {}).get("statistics") or {}
    gi_stats = stats_info.get("gi_stats")
    if gi_stats:
        elements.append(Paragraph("Statistical Summary (Matched Day-Treatment Pairs)", heading_style))
        elements.append(Paragraph(
            f"n = {gi_stats['n']} | Mean GI = {gi_stats['mean']:.2f}% | "
            f"SD = {gi_stats['sd']:.2f}% | SEM = {gi_stats['sem']:.2f}% | "
            f"95% CI = [{gi_stats['ci95_low']:.2f}%, {gi_stats['ci95_high']:.2f}%]",
            body_style,
        ))
        elements.append(Spacer(1, 0.2 * cm))

    # Chemical Screening (if recorded)
    if chemical_data:
        elements.append(Paragraph("Chemical & Pathogen Screening", heading_style))
        chem_rows = [
            ["Parameter", "Measured Value", "Threshold / Status"],
            ["pH", f"{chemical_data['ph']:.2f}", "5.5 - 8.5"],
            ["Electrical Conductivity (EC)", f"{chemical_data['ec']:.2f} dS/m", "<= 4.0 dS/m"],
            ["C:N Ratio", f"{chemical_data['cn_ratio']:.2f}", "<= 25:1"],
            ["Chromium", f"{chemical_data['chromium_mg_kg']:.2f} mg/kg", "<= 50 mg/kg"],
            ["E. coli", "Detected" if chemical_data["ecoli_present"] else "Not Detected", "Absent"],
            ["Salmonella", "Detected" if chemical_data["salmonella_present"] else "Not Detected", "Absent"],
        ]
        chem_table = Table(chem_rows, colWidths=[6 * cm, 5 * cm, 5.5 * cm])
        chem_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#334155")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 8.5),
            ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
        ]))
        elements.append(chem_table)
        if chemical_compliance:
            flags = chemical_compliance.get("flags") or []
            status_txt = "PASSED internal parameter thresholds." if chemical_compliance.get("passed") else (
                "FLAGS: " + "; ".join(flags)
            )
            elements.append(Spacer(1, 0.15 * cm))
            elements.append(Paragraph(status_txt, body_style))
        elements.append(Spacer(1, 0.3 * cm))

    # Raw Observations (up to 30 rows)
    if trials:
        elements.append(Paragraph(f"Recorded Trial Observations ({len(trials)} total)", heading_style))
        raw_rows = [["Day", "Treatment", "Rep", "Germ Count", "Root (cm)", "Shoot (cm)"]]
        for t in trials[:30]:
            raw_rows.append([
                str(t["day_number"]),
                str(t["treatment_ratio"]),
                str(t.get("replicate", 1)),
                str(t["germ_count"]),
                f"{t['root_length']:.2f}",
                f"{t['shoot_height']:.2f}",
            ])
        raw_table = Table(raw_rows, colWidths=[1.8*cm, 4.5*cm, 1.5*cm, 2.7*cm, 3*cm, 3*cm])
        raw_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#475569")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 8),
            ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
        ]))
        elements.append(raw_table)
        elements.append(Spacer(1, 0.3 * cm))

    # Methodology & Assumptions
    elements.append(Paragraph("Calculation Methodology, Units & Assumptions", heading_style))
    elements.append(Paragraph(
        "• <b>Germination Index (Zucconi et al., 1981):</b> GI (%) = (RSG × RRG) / 100, where "
        "RSG (%) = (Mean Treatment Germination / Mean Same-Day Control Germination) × 100 and "
        "RRG (%) = (Mean Treatment Root Length / Mean Same-Day Control Root Length) × 100.<br/>"
        "• <b>Inhibition (%):</b> max(0, 100 − GI).<br/>"
        "• <b>Classification Thresholds:</b> SAFE (GI &ge; 80%), MARGINAL (50% &le; GI &lt; 80%), TOXIC (GI &lt; 50%).<br/>"
        "• <b>R² (Coefficient of Determination):</b> Linear regression goodness-of-fit across &ge; 3 distinct concentration "
        "or observation-day levels; it is not a confidence probability.<br/>"
        "• <b>Units:</b> Root length and shoot height in centimeters (cm); EC in dS/m; Chromium in mg/kg.",
        small_style,
    ))
    elements.append(Spacer(1, 0.4 * cm))

    # Disclaimer
    elements.append(Paragraph(
        "<b>Disclaimer:</b> This report is generated by BioPhyto Analytics for internal laboratory analysis and research "
        "documentation. It does not constitute ISO/IEC 17025 accreditation, Good Laboratory Practice (GLP) certification, "
        "or official regulatory approval unless independently verified by an accredited laboratory.",
        small_style,
    ))

    doc.build(elements)
    return buffer.getvalue()
