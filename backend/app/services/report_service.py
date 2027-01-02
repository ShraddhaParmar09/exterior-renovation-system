
from collections import defaultdict
from datetime import datetime
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.platypus import (
    Image,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.models.project import Project, Region
from app.models.design import DesignVersion, MaterialAssignment
from app.models.estimate import Estimate


BACKEND_DIR = Path(__file__).resolve().parents[2]
UPLOAD_DIR = BACKEND_DIR / "uploads"
GENERATED_DIR = BACKEND_DIR / "generated"
REPORT_DIR = BACKEND_DIR / "reports"

APPLICATION_NAME = "Exterior Renovation Studio"


def safe_text(value):
    if value is None or value == "":
        return "Not available"
    return escape(str(value))


def number(value, decimals=2):
    try:
        return f"{float(value):,.{decimals}f}"
    except (TypeError, ValueError):
        return "Not available"


def currency(value):
    try:
        return f"₹{float(value):,.2f}"
    except (TypeError, ValueError):
        return "Not available"


def paragraph(value, style):
    return Paragraph(safe_text(value), style)


def make_table(rows, widths, header=True):
    table = Table(
        rows,
        colWidths=widths,
        repeatRows=1 if header else 0,
        hAlign="LEFT",
    )

    commands = [
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#D5DCE5")),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]

    if header:
        commands.extend([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#243247")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ])

    table.setStyle(TableStyle(commands))
    return table


def resolve_project_images(project, design_version_id):
    original_path = (UPLOAD_DIR / Path(project.image_filename).name).resolve()

    if (
        not original_path.is_file()
        or UPLOAD_DIR.resolve() not in original_path.parents
    ):
        raise FileNotFoundError(
            "The original uploaded house photograph could not be found."
        )

    project_id = str(project.project_id)
    design_version_id = str(design_version_id)

    if (
        Path(project_id).name != project_id
        or project_id in {"", ".", ".."}
        or Path(design_version_id).name != design_version_id
        or design_version_id in {"", ".", ".."}
    ):
        raise FileNotFoundError("The saved design version image path is invalid.")

    # Each design version has its own generated preview:
    # backend/generated/{project_id}/{design_version_id}.png
    preview_path = (
        GENERATED_DIR / project_id / f"{design_version_id}.png"
    ).resolve()

    if (
        GENERATED_DIR.resolve() not in preview_path.parents
        or not preview_path.is_file()
    ):
        raise FileNotFoundError(
            "The redesigned preview for the saved estimate's design version "
            "could not be found. Please generate that design version's preview "
            "again before downloading the report."
        )

    return original_path, preview_path


def get_confirmed_dimensions(region):
    dimensions = region.estimated_dimensions or {}

    if not region.is_confirmed or not dimensions.get("is_confirmed", False):
        return None

    return dimensions


def calculate_measurement_summary(regions):
    summary = {
        "Wall area": 0.0,
        "Balcony area": 0.0,
        "Pillar area": 0.0,
        "Railing length": 0.0,
        "Cladding area": 0.0,
    }

    for region in regions:
        dimensions = get_confirmed_dimensions(region)

        if not dimensions:
            continue

        area = dimensions.get("area_sq_ft")
        railing_length = dimensions.get("railing_length_ft")
        region_type = (region.region_type or "").strip().lower()

        try:
            area = float(area) if area is not None else 0.0
        except (TypeError, ValueError):
            area = 0.0

        try:
            railing_length = (
                float(railing_length)
                if railing_length is not None
                else 0.0
            )
        except (TypeError, ValueError):
            railing_length = 0.0

        if region_type in {"main wall", "parapet wall", "roof edge"}:
            summary["Wall area"] += area
        elif region_type == "balcony":
            summary["Balcony area"] += area
        elif region_type == "pillar":
            summary["Pillar area"] += area
        elif region_type == "railing":
            summary["Railing length"] += railing_length

        if dimensions.get("is_cladding"):
            summary["Cladding area"] += area

    return summary


def get_result_rows(estimate):
    result_data = estimate.result_data or {}

    if not isinstance(result_data, dict):
        return []

    results = result_data.get("results", [])
    return results if isinstance(results, list) else []


def get_category_costs(result_rows):
    totals = defaultdict(
        lambda: {
            "material_cost": 0.0,
            "labour_cost": 0.0,
            "total_cost": 0.0,
        }
    )

    for result in result_rows:
        category = result.get("category") or "Uncategorized"

        for field in ("material_cost", "labour_cost", "total_cost"):
            try:
                totals[category][field] += float(result.get(field) or 0)
            except (TypeError, ValueError):
                continue

    return totals


def generate_project_report(db: Session, project_id: str):
    project = db.query(Project).filter(
        Project.project_id == project_id
    ).first()

    if not project:
        raise ValueError("Project not found.")

    estimate = (
        db.query(Estimate)
        .filter(Estimate.project_id == project_id)
        .order_by(
            desc(Estimate.updated_at),
            desc(Estimate.created_at),
        )
        .first()
    )

    if not estimate:
        raise ValueError(
            "No saved cost estimation exists for this project. "
            "Generate and save an estimation before downloading the report."
        )

    design_version = (
        db.query(DesignVersion)
        .filter(
            DesignVersion.design_version_id == estimate.design_version_id,
            DesignVersion.project_id == project_id,
        )
        .first()
    )

    if not design_version:
        raise ValueError(
            "The design version associated with the saved estimate was not found."
        )

    # Resolve the preview belonging to the exact design version
    # associated with the latest saved estimate.
    original_image, redesigned_image = resolve_project_images(
        project,
        estimate.design_version_id,
    )

    regions = (
        db.query(Region)
        .filter(Region.project_id == project_id)
        .all()
    )

    assignments = (
        db.query(MaterialAssignment)
        .filter(
            MaterialAssignment.project_id == project_id,
            MaterialAssignment.design_version_id == estimate.design_version_id,
        )
        .all()
    )

    region_lookup = {region.region_id: region for region in regions}
    result_rows = get_result_rows(estimate)
    measurement_summary = calculate_measurement_summary(regions)
    category_costs = get_category_costs(result_rows)

    REPORT_DIR.mkdir(parents=True, exist_ok=True)

    report_path = (
        REPORT_DIR
        / f"{project_id}_{estimate.design_version_id}_renovation_report.pdf"
    )

    styles = getSampleStyleSheet()

    styles.add(ParagraphStyle(
        name="ReportTitle",
        parent=styles["Title"],
        fontName="Helvetica-Bold",
        fontSize=21,
        leading=26,
        textColor=colors.HexColor("#17263C"),
        alignment=TA_CENTER,
        spaceAfter=12,
    ))

    styles.add(ParagraphStyle(
        name="SectionTitle",
        parent=styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=17,
        leading=21,
        textColor=colors.HexColor("#17263C"),
        spaceAfter=12,
    ))

    styles.add(ParagraphStyle(
        name="SubTitle",
        parent=styles["Heading2"],
        fontSize=11,
        leading=14,
        textColor=colors.HexColor("#33445C"),
        spaceBefore=8,
        spaceAfter=6,
    ))

    styles.add(ParagraphStyle(
        name="BodySmall",
        parent=styles["BodyText"],
        fontSize=8.5,
        leading=12,
        alignment=TA_LEFT,
    ))

    styles.add(ParagraphStyle(
        name="TableText",
        parent=styles["BodyText"],
        fontSize=7.5,
        leading=9,
    ))

    styles.add(ParagraphStyle(
        name="NoticeText",
        parent=styles["BodyText"],
        fontSize=9,
        leading=14,
        spaceAfter=9,
    ))

    doc = SimpleDocTemplate(
        str(report_path),
        pagesize=A4,
        rightMargin=0.55 * inch,
        leftMargin=0.55 * inch,
        topMargin=0.62 * inch,
        bottomMargin=0.58 * inch,
        title=f"{project.project_name} - Renovation Report",
        author=APPLICATION_NAME,
    )

    story = []

    def add_heading(text):
        story.append(Paragraph(text, styles["SectionTitle"]))

    def add_subheading(text):
        story.append(Paragraph(text, styles["SubTitle"]))

    def add_image(path, width, height):
        return Image(
            str(path),
            width=width,
            height=height,
            kind="proportional",
        )

    def draw_page_number(canvas, document):
        canvas.saveState()
        canvas.setFont("Helvetica", 8)
        canvas.setFillColor(colors.HexColor("#64748B"))
        canvas.drawString(
            0.55 * inch,
            0.32 * inch,
            APPLICATION_NAME,
        )
        canvas.drawRightString(
            A4[0] - 0.55 * inch,
            0.32 * inch,
            f"Page {document.page}",
        )
        canvas.restoreState()

    # ---------------------------------------------------------
    # PAGE 1 - PROJECT OVERVIEW
    # ---------------------------------------------------------

    story.append(Spacer(1, 0.25 * inch))
    story.append(Paragraph(APPLICATION_NAME, styles["ReportTitle"]))
    story.append(Paragraph("Exterior Renovation Project Report", styles["Heading2"]))
    story.append(Spacer(1, 0.2 * inch))

    overview_rows = [
        ["Project detail", "Saved project information"],
        ["Project name", paragraph(project.project_name, styles["BodySmall"])],
        ["Report generated", datetime.now().astimezone().strftime("%d %B %Y, %I:%M %p %Z")],
        ["Project ID", paragraph(project.project_id, styles["BodySmall"])],
        ["Project status", paragraph(project.status, styles["BodySmall"])],
    ]

    story.append(make_table(
        overview_rows,
        [1.65 * inch, 5.25 * inch],
    ))

    story.append(Spacer(1, 0.2 * inch))
    add_subheading("Original House Photograph")
    story.append(add_image(original_image, 6.4 * inch, 4.1 * inch))

    story.append(PageBreak())

    # ---------------------------------------------------------
    # PAGE 2 - REDESIGNED PREVIEW
    # ---------------------------------------------------------

    add_heading("Redesigned Preview")

    story.append(Paragraph(
        "Before-and-after comparison",
        styles["SubTitle"],
    ))

    comparison = Table(
        [[
            add_image(original_image, 3.1 * inch, 2.15 * inch),
            add_image(redesigned_image, 3.1 * inch, 2.15 * inch),
        ], [
            Paragraph("<b>Before</b> - Original photograph", styles["BodySmall"]),
            Paragraph("<b>After</b> - Conceptual redesigned preview", styles["BodySmall"]),
        ]],
        colWidths=[3.25 * inch, 3.25 * inch],
    )

    comparison.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("LEFTPADDING", (0, 0), (-1, -1), 4),
        ("RIGHTPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))

    story.append(comparison)
    story.append(Spacer(1, 0.12 * inch))

    design_rows = [
        ["Design detail", "Saved value"],
        ["Selected design version", paragraph(design_version.name, styles["BodySmall"])],
        ["Version number", str(design_version.version_number)],
        ["Assigned material regions", str(len(assignments))],
    ]

    story.append(make_table(
        design_rows,
        [2.0 * inch, 4.9 * inch],
    ))

    add_subheading("Material Selection Summary")

    assignment_rows = [[
        "Region",
        "Material",
        "Category",
        "Unit",
        "Material rate",
    ]]

    for assignment in assignments:
        region = region_lookup.get(assignment.region_id)
        region_label = (
            f"{region.region_type} ({assignment.region_id})"
            if region
            else assignment.region_id
        )

        assignment_rows.append([
            paragraph(region_label, styles["TableText"]),
            paragraph(assignment.material_name_snapshot, styles["TableText"]),
            paragraph(assignment.category_snapshot, styles["TableText"]),
            paragraph(assignment.unit_snapshot, styles["TableText"]),
            currency(assignment.material_rate_snapshot),
        ])

    if not assignments:
        assignment_rows.append(["No material assignments", "", "", "", ""])

    story.append(make_table(
        assignment_rows,
        [1.55 * inch, 1.55 * inch, 1.15 * inch, 0.65 * inch, 1.95 * inch],
    ))

    story.append(PageBreak())

    # ---------------------------------------------------------
    # PAGE 3 - AREA AND QUANTITY ESTIMATION
    # ---------------------------------------------------------

    add_heading("Area and Quantity Estimation")

    story.append(Paragraph(
        "Confirmed measurements saved for this project",
        styles["BodySmall"],
    ))

    measurement_rows = [["Measurement", "Confirmed value", "Unit"]]

    for label, value in measurement_summary.items():
        unit = "ft" if label == "Railing length" else "sq ft"
        measurement_rows.append([
            label,
            number(value),
            unit,
        ])

    story.append(make_table(
        measurement_rows,
        [3.1 * inch, 2.0 * inch, 1.8 * inch],
    ))

    add_subheading("Region Measurement Details")

    region_rows = [[
        "Region type",
        "Region ID",
        "Area (sq ft)",
        "Railing (ft)",
        "Measurement method",
    ]]

    for region in regions:
        dimensions = get_confirmed_dimensions(region)

        if not dimensions:
            continue

        region_rows.append([
            paragraph(region.region_type, styles["TableText"]),
            paragraph(region.region_id, styles["TableText"]),
            number(dimensions.get("area_sq_ft")),
            number(dimensions.get("railing_length_ft")),
            paragraph(
                dimensions.get("measurement_method", "Not available"),
                styles["TableText"],
            ),
        ])

    if len(region_rows) == 1:
        region_rows.append(["No confirmed measurements", "", "", "", ""])

    story.append(make_table(
        region_rows,
        [1.15 * inch, 1.05 * inch, 1.0 * inch, 1.0 * inch, 2.7 * inch],
    ))

    add_subheading("Calculated Material Quantities")

    quantity_rows = [[
        "Region",
        "Material",
        "Base quantity",
        "Wastage",
        "Final quantity",
    ]]

    for result in result_rows:
        quantity = result

        region_label = (
            result.get("region_type")
            or result.get("region_id")
            or "Not available"
        )

        quantity_rows.append([
            paragraph(region_label, styles["TableText"]),
            paragraph(result.get("material_name"), styles["TableText"]),
            number(quantity.get("base_quantity")),
            number(quantity.get("wastage_quantity")),
            (
                f"{number(quantity.get('final_quantity'))} "
                f"{safe_text(quantity.get('unit'))}"
            ),
        ])

    if len(quantity_rows) == 1:
        quantity_rows.append(["No saved quantity results", "", "", "", ""])

    story.append(make_table(
        quantity_rows,
        [1.15 * inch, 1.45 * inch, 1.15 * inch, 1.0 * inch, 2.15 * inch],
    ))

    story.append(PageBreak())

    # ---------------------------------------------------------
    # PAGE 4 - COST ESTIMATION
    # ---------------------------------------------------------

    add_heading("Cost Estimation")

    cost_rows = [[
        "Region",
        "Material",
        "Material cost",
        "Labour cost",
        "Total",
    ]]

    for result in result_rows:
        cost_rows.append([
            paragraph(
                result.get("region_type") or result.get("region_id"),
                styles["TableText"],
            ),
            paragraph(result.get("material_name"), styles["TableText"]),
            currency(result.get("material_cost")),
            currency(result.get("labour_cost")),
            currency(result.get("total_cost")),
        ])

    if len(cost_rows) == 1:
        cost_rows.append(["No saved cost results", "", "", "", ""])

    story.append(make_table(
        cost_rows,
        [1.15 * inch, 1.45 * inch, 1.35 * inch, 1.35 * inch, 1.6 * inch],
    ))

    add_subheading("Category-wise Cost Summary")

    category_rows = [[
        "Category",
        "Material cost",
        "Labour cost",
        "Category total",
    ]]

    for category, values in sorted(category_costs.items()):
        category_rows.append([
            paragraph(category, styles["TableText"]),
            currency(values["material_cost"]),
            currency(values["labour_cost"]),
            currency(values["total_cost"]),
        ])

    if len(category_rows) == 1:
        category_rows.append(["No category totals available", "", "", ""])

    story.append(make_table(
        category_rows,
        [2.0 * inch, 1.6 * inch, 1.6 * inch, 1.7 * inch],
    ))

    add_subheading("Saved Project Cost Totals")

    total_rows = [
        ["Cost component", "Saved amount"],
        ["Total material cost", currency(estimate.total_material_cost)],
        ["Total labour cost", currency(estimate.total_labour_cost)],
        ["Grand total", currency(estimate.grand_total)],
    ]

    totals_table = make_table(
        total_rows,
        [3.4 * inch, 3.5 * inch],
    )

    totals_table.setStyle(TableStyle([
        ("BACKGROUND", (0, -1), (-1, -1), colors.HexColor("#E7EEF7")),
        ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"),
    ]))

    story.append(totals_table)

    add_subheading("Rate and Calculation Assumptions")

    rate_rows = [[
        "Region",
        "Material rate",
        "Labour rate",
        "Wastage",
        "Coverage",
    ]]

    for result in result_rows:
        rate_rows.append([
            paragraph(
                result.get("region_type") or result.get("region_id"),
                styles["TableText"],
            ),
            currency(result.get("material_rate")),
            currency(result.get("labour_rate")),
            (
                f"{number(result.get('wastage_percentage'))}%"
                if result.get("wastage_percentage") is not None
                else "Not available"
            ),
            number(result.get("coverage_per_unit")),
        ])

    if len(rate_rows) == 1:
        rate_rows.append(["No saved rate details", "", "", "", ""])

    story.append(make_table(
        rate_rows,
        [1.45 * inch, 1.3 * inch, 1.3 * inch, 1.0 * inch, 1.45 * inch],
    ))

    story.append(PageBreak())

    # ---------------------------------------------------------
    # PAGE 5 - ASSUMPTIONS AND LIMITATIONS
    # ---------------------------------------------------------

    add_heading("Assumptions and Limitations")

    limitations = [
        (
            "Approximate measurements",
            "Measurements and calculated areas are estimates based on the "
            "dimensions saved for the identified building regions. Actual "
            "site measurements may differ.",
        ),
        (
            "Reference dimensions",
            "Reference dimensions or assumed measurements may have been used "
            "where direct measurements were unavailable. Refer to the saved "
            "measurement method, confidence and assumption details.",
        ),
        (
            "Sample rates",
            "Material and labour rates are configurable sample rates unless "
            "they have been independently verified with suppliers or "
            "contractors. Actual prices may vary by location, supplier, "
            "availability and project conditions.",
        ),
        (
            "Conceptual generated preview",
            "The redesigned house image is a conceptual visual preview "
            "generated by the application. It is not a construction drawing "
            "or a guarantee of the final built appearance.",
        ),
        (
            "Advisory report only",
            "This report is intended to support preliminary renovation "
            "planning and discussion. It is not a contractor quotation, "
            "structural engineering document, architectural drawing, "
            "or substitute for a professional site inspection.",
        ),
    ]

    for title, description in limitations:
        story.append(Paragraph(
            f"<b>{escape(title)}</b>",
            styles["SubTitle"],
        ))
        story.append(Paragraph(
            escape(description),
            styles["NoticeText"],
        ))

    story.append(Spacer(1, 0.2 * inch))
    story.append(Paragraph(
        "Homeowners should confirm measurements, material specifications, "
        "local rates and construction requirements with qualified "
        "professionals before beginning renovation work.",
        styles["BodySmall"],
    ))

    doc.build(
        story,
        onFirstPage=draw_page_number,
        onLaterPages=draw_page_number,
    )

    return report_path
