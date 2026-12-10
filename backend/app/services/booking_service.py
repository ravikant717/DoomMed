from datetime import UTC, date, datetime, time, timedelta
import secrets

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from app.models.hospital import (
    AdminBookingStatus,
    Booking,
    BookingStatus,
    Clinic,
    Doctor,
    DoctorSchedule,
)
from app.schemas.booking import (
    BookingCancel,
    BookingCreate,
    BookingPublic,
    BookingReschedule,
    ClinicPublic,
    DoctorPublic,
    DoctorSlotsPublic,
    SlotItem,
    normalize_phone,
)

REFERENCE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"


def _local_now() -> datetime:
    return datetime.now().astimezone()


def _generate_booking_reference(session: Session) -> str:
    for _ in range(10):
        suffix = "".join(secrets.choice(REFERENCE_ALPHABET) for _ in range(6))
        ref = f"APT-{suffix}"
        exists = session.exec(
            select(Booking.id).where(Booking.booking_reference == ref)
        ).first()
        if exists is None:
            return ref
    raise HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail="Unable to generate unique booking reference.",
    )


def _to_clinic_public(clinic: Clinic) -> ClinicPublic:
    return ClinicPublic.model_validate(clinic)


def _to_doctor_public(doctor: Doctor) -> DoctorPublic:
    return DoctorPublic.model_validate(doctor)


def _to_booking_public(
    booking: Booking,
    clinic: Clinic,
    doctor: Doctor,
) -> BookingPublic:
    return BookingPublic(
        booking_reference=booking.booking_reference,
        status=booking.status,
        admin_status=booking.admin_status,
        appointment_date=booking.appointment_date,
        start_time=booking.start_time,
        end_time=booking.end_time,
        patient_name=booking.patient_name,
        patient_phone=booking.patient_phone,
        reason_for_visit=booking.reason_for_visit,
        cancellation_reason=booking.cancellation_reason,
        created_at=booking.created_at,
        updated_at=booking.updated_at,
        clinic=_to_clinic_public(clinic),
        doctor=_to_doctor_public(doctor),
    )


def _get_active_doctor_and_clinic(
    session: Session,
    doctor_id: int,
) -> tuple[Doctor, Clinic]:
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
    return doctor, clinic


def compute_doctor_slots(
    session: Session,
    doctor: Doctor,
    target_date: date,
    *,
    include_booked: bool = False,
    exclude_booking_id: int | None = None,
) -> list[SlotItem]:
    now = _local_now()
    today = now.date()
    if target_date < today:
        return []

    schedules = session.exec(
        select(DoctorSchedule)
        .where(
            DoctorSchedule.doctor_id == doctor.id,
            DoctorSchedule.day_of_week == target_date.weekday(),
            DoctorSchedule.is_active == True,  # noqa: E712
        )
        .order_by(DoctorSchedule.start_time)
    ).all()

    if not schedules:
        return []

    booked_query = select(Booking).where(
        Booking.doctor_id == doctor.id,
        Booking.appointment_date == target_date,
        Booking.status == BookingStatus.CONFIRMED,
    )
    if exclude_booking_id is not None:
        booked_query = booked_query.where(Booking.id != exclude_booking_id)

    booked_start_times = {booking.start_time for booking in session.exec(booked_query).all()}
    duration = timedelta(minutes=doctor.slot_duration_minutes)

    seen_starts: set[time] = set()
    slots: list[SlotItem] = []

    for window in schedules:
        cursor = datetime.combine(target_date, window.start_time)
        window_end = datetime.combine(target_date, window.end_time)

        while cursor + duration <= window_end:
            slot_start = cursor.time()
            slot_end = (cursor + duration).time()
            cursor += duration

            if slot_start in seen_starts:
                continue
            seen_starts.add(slot_start)

            # Skip slots that have already started today.
            if target_date == today and slot_start <= now.time():
                continue

            is_available = slot_start not in booked_start_times
            if include_booked or is_available:
                slots.append(
                    SlotItem(
                        start_time=slot_start,
                        end_time=slot_end,
                        is_available=is_available,
                    )
                )

    slots.sort(key=lambda item: item.start_time)
    return slots


def get_doctor_slots_response(
    session: Session,
    doctor_id: int,
    target_date: date,
    *,
    include_booked: bool = False,
) -> DoctorSlotsPublic:
    doctor, clinic = _get_active_doctor_and_clinic(session, doctor_id)
    slots = compute_doctor_slots(
        session,
        doctor,
        target_date,
        include_booked=include_booked,
    )
    return DoctorSlotsPublic(
        date=target_date,
        clinic=_to_clinic_public(clinic),
        doctor=_to_doctor_public(doctor),
        slots=slots,
    )


def _validate_target_slot(
    session: Session,
    doctor: Doctor,
    target_date: date,
    start_time: time,
    *,
    exclude_booking_id: int | None = None,
) -> SlotItem:
    now = _local_now()
    if target_date < now.date() or (
        target_date == now.date() and start_time <= now.time()
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot book an appointment in the past.",
        )

    all_slots = compute_doctor_slots(
        session,
        doctor,
        target_date,
        include_booked=True,
        exclude_booking_id=exclude_booking_id,
    )
    matching_slot = next(
        (slot for slot in all_slots if slot.start_time == start_time),
        None,
    )
    if matching_slot is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Selected time is not an available schedule slot for this doctor.",
        )
    if not matching_slot.is_available:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Selected slot has already been booked.",
        )
    return matching_slot


def create_booking(session: Session, payload: BookingCreate) -> BookingPublic:
    doctor, clinic = _get_active_doctor_and_clinic(session, payload.doctor_id)
    slot = _validate_target_slot(
        session,
        doctor,
        payload.appointment_date,
        payload.start_time,
    )

    now_utc = datetime.now(UTC)
    booking = Booking(
        booking_reference=_generate_booking_reference(session),
        clinic_id=clinic.id,  # type: ignore[arg-type]
        doctor_id=doctor.id,  # type: ignore[arg-type]
        appointment_date=payload.appointment_date,
        start_time=slot.start_time,
        end_time=slot.end_time,
        patient_name=payload.patient_name,
        patient_phone=payload.patient_phone,
        patient_phone_normalized=normalize_phone(payload.patient_phone),
        reason_for_visit=payload.reason_for_visit,
        status=BookingStatus.CONFIRMED,
        admin_status=AdminBookingStatus.WAITING,
        created_at=now_utc,
        updated_at=now_utc,
    )

    session.add(booking)
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Selected slot has just been booked. Please pick another slot.",
        )
    session.refresh(booking)
    return _to_booking_public(booking, clinic, doctor)


def _get_booking_record(session: Session, booking_reference: str) -> Booking:
    ref = booking_reference.strip().upper()
    booking = session.exec(
        select(Booking).where(Booking.booking_reference == ref)
    ).first()
    if booking is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Booking reference not found.",
        )
    return booking


def _verify_booking_owner(booking: Booking, patient_phone: str) -> None:
    try:
        normalized = normalize_phone(patient_phone)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    if normalized != booking.patient_phone_normalized:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Phone number does not match this booking.",
        )


def _load_booking_public(session: Session, booking: Booking) -> BookingPublic:
    clinic = session.get(Clinic, booking.clinic_id)
    doctor = session.get(Doctor, booking.doctor_id)
    if clinic is None or doctor is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Booking references missing clinic or doctor record.",
        )
    return _to_booking_public(booking, clinic, doctor)


def get_booking(
    session: Session,
    booking_reference: str,
    *,
    patient_phone: str | None = None,
) -> BookingPublic:
    booking = _get_booking_record(session, booking_reference)
    if patient_phone is not None:
        _verify_booking_owner(booking, patient_phone)
    return _load_booking_public(session, booking)


def cancel_booking(
    session: Session,
    booking_reference: str,
    payload: BookingCancel,
) -> BookingPublic:
    booking = _get_booking_record(session, booking_reference)
    _verify_booking_owner(booking, payload.patient_phone)

    if booking.status != BookingStatus.CONFIRMED:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Booking cannot be cancelled because its status is '{booking.status.value}'.",
        )

    now = _local_now()
    if booking.appointment_date < now.date() or (
        booking.appointment_date == now.date() and booking.start_time <= now.time()
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Past appointments cannot be cancelled.",
        )

    booking.status = BookingStatus.CANCELLED
    booking.cancellation_reason = payload.cancellation_reason
    booking.updated_at = datetime.now(UTC)

    session.add(booking)
    session.commit()
    session.refresh(booking)
    return _load_booking_public(session, booking)


_NEXT_ADMIN_STATUS: dict[AdminBookingStatus, AdminBookingStatus] = {
    AdminBookingStatus.WAITING: AdminBookingStatus.CONSULTING,
    AdminBookingStatus.CONSULTING: AdminBookingStatus.DONE,
}


def get_queue_bookings(
    session: Session,
    *,
    target_date: date | None = None,
    clinic_id: int | None = None,
    doctor_id: int | None = None,
    include_cancelled: bool = False,
) -> list[BookingPublic]:
    if clinic_id is not None:
        clinic = session.get(Clinic, clinic_id)
        if clinic is None or not clinic.is_active:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Clinic not found.",
            )

    queue_date = target_date or _local_now().date()
    query = select(Booking).where(Booking.appointment_date == queue_date)

    if clinic_id is not None:
        query = query.where(Booking.clinic_id == clinic_id)
    if doctor_id is not None:
        query = query.where(Booking.doctor_id == doctor_id)
    if not include_cancelled:
        query = query.where(Booking.status != BookingStatus.CANCELLED)

    bookings = session.exec(query.order_by(Booking.start_time, Booking.id)).all()
    return [_load_booking_public(session, booking) for booking in bookings]


def update_booking_admin_status(
    session: Session,
    booking_reference: str,
    admin_status: AdminBookingStatus,
) -> BookingPublic:
    booking = _get_booking_record(session, booking_reference)
    if booking.status == BookingStatus.CANCELLED:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cancelled bookings cannot be updated in the queue.",
        )

    booking.admin_status = admin_status
    booking.status = (
        BookingStatus.COMPLETED
        if admin_status == AdminBookingStatus.DONE
        else BookingStatus.CONFIRMED
    )
    booking.updated_at = datetime.now(UTC)

    session.add(booking)
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Slot is already occupied by another confirmed booking.",
        )
    session.refresh(booking)
    return _load_booking_public(session, booking)


def advance_booking_admin_status(
    session: Session,
    booking_reference: str,
) -> BookingPublic:
    booking = _get_booking_record(session, booking_reference)
    if booking.status == BookingStatus.CANCELLED:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cancelled bookings cannot be advanced in the queue.",
        )

    next_status = _NEXT_ADMIN_STATUS.get(booking.admin_status)
    if next_status is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Booking is already '{booking.admin_status.value}'.",
        )
    return update_booking_admin_status(session, booking_reference, next_status)

def reschedule_booking(
    session: Session,
    booking_reference: str,
    payload: BookingReschedule,
) -> BookingPublic:
    booking = _get_booking_record(session, booking_reference)
    _verify_booking_owner(booking, payload.patient_phone)

    if booking.status != BookingStatus.CONFIRMED:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Booking cannot be rescheduled because its status is '{booking.status.value}'.",
        )

    target_doctor_id = payload.doctor_id or booking.doctor_id
    doctor, clinic = _get_active_doctor_and_clinic(session, target_doctor_id)
    slot = _validate_target_slot(
        session,
        doctor,
        payload.appointment_date,
        payload.start_time,
        exclude_booking_id=booking.id,
    )

    booking.clinic_id = clinic.id  # type: ignore[assignment]
    booking.doctor_id = doctor.id  # type: ignore[assignment]
    booking.appointment_date = payload.appointment_date
    booking.start_time = slot.start_time
    booking.end_time = slot.end_time
    booking.updated_at = datetime.now(UTC)

    session.add(booking)
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Selected slot has just been booked. Please pick another slot.",
        )
    session.refresh(booking)
    return _to_booking_public(booking, clinic, doctor)
