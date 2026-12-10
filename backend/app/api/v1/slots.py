from datetime import date
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status
from sqlmodel import select

from app.db.session import SessionDep
from app.models.hospital import Clinic, Doctor
from app.schemas.booking import ClinicPublic, DoctorPublic, DoctorSlotsPublic
from app.services.booking_service import compute_doctor_slots

router = APIRouter(prefix="/slots", tags=["slots"])


@router.get("")
def list_available_slots(
    target_date: Annotated[date, Query(alias="date", description="Appointment date (YYYY-MM-DD)")],
    session: SessionDep,
    clinic_id: Annotated[int | None, Query(gt=0)] = None,
    doctor_id: Annotated[int | None, Query(gt=0)] = None,
    include_booked: Annotated[bool, Query()] = False,
) -> list[DoctorSlotsPublic]:
    """Return free (or all) slots for a chosen date, filtered by clinic and/or doctor."""
    if clinic_id is None and doctor_id is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide at least one of clinic_id or doctor_id.",
        )

    query = (
        select(Doctor, Clinic)
        .join(Clinic, Doctor.clinic_id == Clinic.id)
        .where(
            Doctor.is_active == True,  # noqa: E712
            Clinic.is_active == True,  # noqa: E712
        )
        .order_by(Doctor.name)
    )
    if clinic_id is not None:
        query = query.where(Doctor.clinic_id == clinic_id)
    if doctor_id is not None:
        query = query.where(Doctor.id == doctor_id)

    rows = session.exec(query).all()
    if not rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No matching active doctors found.",
        )

    return [
        DoctorSlotsPublic(
            date=target_date,
            clinic=ClinicPublic.model_validate(clinic),
            doctor=DoctorPublic.model_validate(doctor),
            slots=compute_doctor_slots(
                session,
                doctor,
                target_date,
                include_booked=include_booked,
            ),
        )
        for doctor, clinic in rows
    ]
