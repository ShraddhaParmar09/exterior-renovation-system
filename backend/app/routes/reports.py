
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.services.report_service import generate_project_report


router = APIRouter(
    prefix="/api/projects",
    tags=["Reports"],
)


@router.get("/{project_id}/report")
def download_project_report(
    project_id: str,
    db: Session = Depends(get_db),
):
    try:
        report_path = generate_project_report(db, project_id)

    except ValueError as error:
        raise HTTPException(
            status_code=404,
            detail=str(error),
        )

    except FileNotFoundError as error:
        raise HTTPException(
            status_code=404,
            detail=str(error),
        )

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to generate the project PDF report.",
        )

    return FileResponse(
        path=Path(report_path),
        media_type="application/pdf",
        filename=f"exterior_renovation_{project_id}.pdf",
    )
