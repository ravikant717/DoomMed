from fastapi import APIRouter, HTTPException, status
from sqlmodel import select

from app.db.session import SessionDep
from app.models.hospital import Clinic
from app.schemas.booking import ClinicPublic

router = APIRouter(prefix="/clinics", tags=["clinics"])


@router.get("")
def list_clinics(session: SessionDep) -> list[ClinicPublic]:
    clinics = session.exec(
        select(Clinic)
        .where(Clinic.is_active == True)  # noqa: E712
        .order_by(Clinic.name)
    ).all()
    return [ClinicPublic.model_validate(clinic) for clinic in clinics]


@router.get("/{clinic_id}")
def get_clinic(clinic_id: int, session: SessionDep) -> ClinicPublic:
    clinic = session.get(Clinic, clinic_id)
    if clinic is None or not clinic.is_active:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Clinic not found.",
        )
    return ClinicPublic.model_validate(clinic)
