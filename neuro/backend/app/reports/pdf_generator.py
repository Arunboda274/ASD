"""Automated PDF report generation."""

import os
import uuid
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import Image, PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.core.config import settings
from app.fmri.image_store import resolve_image_path

PLANES = ("sagittal", "coronal", "axial")


def _fmt(v, nd=3, suffix=""):
    if v is None:
        return "n/a"
    if isinstance(v, float):
        return f"{v:.{nd}f}{suffix}"
    return f"{v}{suffix}"


def _kv_table(rows, col=(5.5 * cm, 11.5 * cm)):
    t = Table([[Paragraph(f"<b>{escape(str(k))}</b>", _S["Small"]), Paragraph(escape(str(v)), _S["Small"])]
               for k, v in rows], colWidths=col)
    t.setStyle(TableStyle([
        ("GRID", (0, 0), (-1, -1), 0.4, colors.lightgrey),
        ("BACKGROUND", (0, 0), (0, -1), colors.whitesmoke),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]))
    return t


_S = getSampleStyleSheet()
_S.add(ParagraphStyle("Small", parent=_S["Normal"], fontSize=8.5, leading=11))
_S.add(ParagraphStyle("Caption", parent=_S["Normal"], fontSize=7.5, leading=9, alignment=1, textColor=colors.grey))


def _image_row(doc, plane):
    cells, caps = [], []
    for kind, label in (("original", "Original"), ("heatmap", "Grad-CAM"), ("overlay", "Overlay")):
        path = resolve_image_path((doc.get(f"{kind}_refs") or {}).get(plane))
        if path:
            from PIL import Image as PILImage  # reportlab depends on Pillow
            with PILImage.open(path) as im:
                w, h = im.size
            width = 5.2 * cm
            cells.append(Image(path, width=width, height=width * h / w))
        else:
            cells.append(Paragraph("not available", _S["Small"]))
        caps.append(Paragraph(label, _S["Caption"]))
    t = Table([cells, caps], colWidths=[5.6 * cm] * 3)
    t.setStyle(TableStyle([("ALIGN", (0, 0), (-1, -1), "CENTER"), ("VALIGN", (0, 0), (-1, 0), "MIDDLE")]))
    return t


def generate_prediction_pdf(prediction_doc: dict) -> str:
    os.makedirs(settings.REPORT_DIR, exist_ok=True)
    safe_pid = "".join(c for c in str(prediction_doc["patient_id"]) if c.isalnum() or c in "-_")[:40] or "patient"
    output_path = os.path.join(settings.REPORT_DIR, f"report_{safe_pid}_{uuid.uuid4().hex[:8]}.pdf")

    d = prediction_doc
    probs = d.get("probabilities") or {}
    asd_p = d.get("asd_probability", probs.get("ASD"))
    ctl_p = d.get("control_probability", None if asd_p is None else 1 - asd_p)
    label = "ASD" if d["prediction"] in ("ASD", "ASD Detected") else "TD / Control"
    meta = d.get("scan_metadata") or {}
    pre = d.get("preprocessing") or {}
    qc = d.get("qc_metrics") or {}
    inf = d.get("inference") or {}
    gc = d.get("gradcam") or {}
    stats = inf.get("sample_stats") or {}
    rep = (inf.get("representative_sample") or {})

    story = []
    story.append(Paragraph("NeuroVision AI — Explainable ASD Classification Report", _S["Title"]))
    story.append(Paragraph("Research / clinical decision-support prototype. Not an independently validated "
                           "diagnostic device.", _S["Italic"]))
    story.append(Spacer(1, 0.4 * cm))

    story.append(Paragraph("1. Patient information", _S["Heading2"]))
    story.append(_kv_table([("Patient ID", d["patient_id"]), ("Prediction ID", str(d.get("_id", ""))),
                            ("Scan date", d.get("scan_date") or "Not provided"),
                            ("Processed", str(d.get("processing_date") or d.get("timestamp")))]))

    story.append(Paragraph("2. Scan information", _S["Heading2"]))
    story.append(_kv_table([
        ("Dimensions (x, y, z, t)", meta.get("shape", "n/a")),
        ("Voxel size (mm)", meta.get("voxel_size", "n/a")),
        ("TR (s)", meta.get("tr", "n/a")),
        ("Orientation", meta.get("orientation", "n/a")),
    ]))

    story.append(Paragraph("3. Classification result", _S["Heading2"]))
    story.append(_kv_table([
        ("Predicted class", label),
        ("ASD probability (mean of samples)", _fmt(asd_p)),
        ("Control probability", _fmt(ctl_p)),
        ("Classification threshold", _fmt(d.get("threshold", 0.5), 2)),
        ("Samples evaluated", d.get("n_samples", "n/a")),
        ("Sample-level ASD probability (min / median / max)",
         f"{_fmt(stats.get('min'))} / {_fmt(stats.get('median'))} / {_fmt(stats.get('max'))}"),
    ]))
    story.append(Paragraph(
        "Probabilities are raw model outputs; calibration has not been evaluated and they must not be read "
        "as clinical confidence scores.", _S["Small"]))

    story.append(Paragraph("4. Preprocessing summary", _S["Heading2"]))
    rows = [("Mode", pre.get("mode", "n/a")),
            ("Equivalent to training data", pre.get("equivalent_to_training_data", "n/a"))]
    for key, st in (pre.get("stages") or {}).items():
        rows.append((key, f"{st.get('status')}: {st.get('detail')}"))
    for n in pre.get("notes") or []:
        rows.append(("Note", n))
    story.append(_kv_table(rows))

    story.append(Paragraph("5. Quality-control summary", _S["Heading2"]))
    story.append(_kv_table([
        ("QC passed", qc.get("passed")),
        ("Motion assessed", qc.get("motion_assessed")),
        ("Mean / max FD (mm)", f"{_fmt(qc.get('frame_wise_displacement_mean'))} / "
                               f"{_fmt(qc.get('frame_wise_displacement_max'))}"),
        ("Median temporal SNR", _fmt(qc.get("temporal_snr_median"), 1)),
        ("Non-finite voxel fraction", _fmt(qc.get("nonfinite_fraction"), 4)),
        ("Warnings", "; ".join(qc.get("warnings") or []) or "none"),
    ]))

    story.append(PageBreak())
    story.append(Paragraph("6. Explainability — Grad-CAM (Sagittal, Coronal, Axial)", _S["Heading2"]))
    story.append(Paragraph(
        f"Grad-CAM was computed for one representative sample (timepoint {rep.get('timepoint', 'n/a')}, axial "
        f"slice {rep.get('z_index', 'n/a')}; ASD output {_fmt(rep.get('asd_probability'))}) on layer "
        f"{escape(str(gc.get('layer', 'conv5_block3_out')))}. It explains that sample, not the aggregated "
        "subject-level prediction, and highlights regions that raised this model's ASD output. It is "
        "explanatory evidence, not a validated biomarker.", _S["Small"]))
    for i, plane in enumerate(PLANES):
        story.append(Paragraph(plane.capitalize(), _S["Heading3"]))
        story.append(_image_row(d, plane))
        story.append(Spacer(1, 0.3 * cm))

    story.append(Paragraph("7. Model information", _S["Heading2"]))
    story.append(_kv_table([
        ("Model", "Tri-Planar shared ResNet50 (Keras), 3 inputs 128×128×3, sigmoid output"),
        ("Version", d.get("model_version", "n/a")),
        ("Labels", "0 = TD / Control, 1 = ASD"),
        ("Sampling", f"{(inf.get('sampling') or {}).get('samples_per_subject', 'n/a')} deterministic samples, "
                     f"seed {(inf.get('sampling') or {}).get('seed', 'n/a')}"),
        ("Training validation note", "Exported checkpoint had a subject-level validation AUC of about 0.62 "
                                     "(training notebook, Cell 17 comment)."),
    ]))

    story.append(Paragraph("8. Research and clinical-use limitations", _S["Heading2"]))
    for line in (
        "This is a research prototype. It is not a validated diagnostic device and must not be used as the "
        "sole basis for any clinical decision.",
        "Binary classification only (ASD vs TD/Control); it does not estimate severity.",
        "The model was trained on ABIDE-I resting-state scans (ages 6–18, 12 sites); performance on other "
        "scanners, protocols, ages or populations is unknown.",
        "Reported probabilities are not calibrated. The 0.5 threshold is the training notebook's default.",
        "Grad-CAM heatmaps explain model behaviour for one sample and are not validated neuro-anatomical biomarkers.",
        "Results depend on how closely the uploaded scan resembles the training data (see preprocessing summary).",
    ):
        story.append(Paragraph("• " + escape(line), _S["Small"]))

    SimpleDocTemplate(output_path, pagesize=A4, leftMargin=2 * cm, rightMargin=2 * cm,
                      topMargin=1.8 * cm, bottomMargin=1.8 * cm).build(story)
    return output_path
