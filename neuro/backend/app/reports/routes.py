from bson import ObjectId
from bson.errors import InvalidId
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse

from app.auth.dependencies import get_current_user
from app.db.mongo import get_db
from app.db.schemas import ReportDocument, ReportOut
from app.reports.pdf_generator import generate_prediction_pdf

router = APIRouter(prefix="/reports", tags=["reports"])


@router.post("/generate/{prediction_id}", response_model=ReportOut)
async def generate_report(prediction_id: str, current_user: dict = Depends(get_current_user)):
    db = get_db()
    try:
        oid = ObjectId(prediction_id)
    except (InvalidId, TypeError):
        raise HTTPException(status_code=404, detail="Prediction not found") from None
    prediction = await db.predictions.find_one({"_id": oid, "user_id": current_user["id"]})
    if prediction is None:
        raise HTTPException(status_code=404, detail="Prediction not found")

    pdf_path = generate_prediction_pdf(prediction)

    report_doc = ReportDocument(
        prediction_id=prediction_id,
        user_id=current_user["id"],
        file_ref=pdf_path,
    )
    result = await db.reports.update_one(
        {"prediction_id": prediction_id},
        {"$set": report_doc.model_dump()},
        upsert=True,
    )
    report_record = await db.reports.find_one({"prediction_id": prediction_id})

    return ReportOut(
        id=str(report_record["_id"]),
        prediction_id=prediction_id,
        generated_at=report_record["generated_at"],
        download_url=f"/reports/{prediction_id}/download",
    )


@router.get("/{prediction_id}/download")
async def download_report(prediction_id: str, current_user: dict = Depends(get_current_user)):
    db = get_db()
    report_record = await db.reports.find_one(
        {"prediction_id": prediction_id, "user_id": current_user["id"]}
    )
    if report_record is None:
        raise HTTPException(status_code=404, detail="Report not found. Generate it first.")

    return FileResponse(
        path=report_record["file_ref"],
        media_type="application/pdf",
        filename=f"neurovision_report_{prediction_id}.pdf",
    )
