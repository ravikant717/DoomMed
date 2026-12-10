from datetime import date
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status
from sqlmodel import select

from app.db.session import SessionDep
from app.models.hospital import Clinic, Doctor
from app.schemas.booking import (
    ClinicPublic,
    DoctorSlotsPublic,
    DoctorWithClinicPublic,
)
from app.services.booking_service import get_doctor_slots_response

router = APIRouter(prefix="/doctors", tags=["doctors"])


@router.get("")
def list_doctors(
    session: SessionDep,
    clinic_id: Annotated[int | None, Query(gt=0)] = None,
) -> list[DoctorWithClinicPublic]:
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

    rows = session.exec(query).all()
    return [
        DoctorWithClinicPublic(
            id=doctor.id,  # type: ignore[arg-type]
            clinic_id=doctor.clinic_id,
            name=doctor.name,
            specialty=doctor.specialty,
            bio=doctor.bio,
            room_number=doctor.room_number,
            slot_duration_minutes=doctor.slot_duration_minutes,
            clinic=ClinicPublic.model_validate(clinic),
        )
        for doctor, clinic in rows
    ]


@router.get("/{doctor_id}")
def get_doctor(doctor_id: int, session: SessionDep) -> DoctorWithClinicPublic:
    doctor = session.get(Doctor, doctor_id)
    if doctor is None or not doctor.is_active:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Doctor not found.",
        )
    clinic = session.get(Clinic, doctor.clinic_id)
    if clinic is None or not clinic.is_active:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Clinic not found.",
        )
    return DoctorWithClinicPublic(
        id=doctor.id,  # type: ignore[arg-type]
        clinic_id=doctor.clinic_id,
        name=doctor.name,
        specialty=doctor.specialty,
        bio=doctor.bio,
        room_number=doctor.room_number,
        slot_duration_minutes=doctor.slot_duration_minutes,
        clinic=ClinicPublic.model_validate(clinic),
    )


@router.get("/{doctor_id}/slots")
def get_doctor_slots(
    doctor_id: int,
    target_date: Annotated[date, Query(alias="date", description="Appointment date (YYYY-MM-DD)")],
    session: SessionDep,
    include_booked: Annotated[bool, Query()] = False,
) -> DoctorSlotsPublic:
    return get_doctor_slots_response(
        session,
        doctor_id,
        target_date,
        include_booked=include_booked,
    )
