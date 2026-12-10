from datetime import date
from typing import Annotated

from fastapi import APIRouter, Path, Query, status

from app.core.security import CurrentStaffDep
from app.db.session import SessionDep
from app.schemas.booking import (
    BookingAdminStatusUpdate,
    BookingCancel,
    BookingCreate,
    BookingPublic,
    BookingReschedule,
)
from app.services.booking_service import (
    advance_booking_admin_status,
    cancel_booking,
    create_booking,
    get_booking,
    get_queue_bookings,
    reschedule_booking,
    update_booking_admin_status,
)

router = APIRouter(prefix="/bookings", tags=["bookings"])


@router.post("", status_code=status.HTTP_201_CREATED)
def book_appointment(
    payload: BookingCreate,
    session: SessionDep,
) -> BookingPublic:
    return create_booking(session, payload)


@router.get("/lookup")
def lookup_booking(
    reference: Annotated[str, Query(min_length=3, max_length=24)],
    phone: Annotated[str, Query(min_length=7, max_length=30)],
    session: SessionDep,
) -> BookingPublic:
    """Lookup a booking using both booking reference and patient phone number."""
    return get_booking(session, reference, patient_phone=phone)


@router.get("/queue")
def get_today_queue(
    session: SessionDep,
    _staff: CurrentStaffDep,
    target_date: Annotated[date | None, Query(alias="date")] = None,
    clinic_id: Annotated[int | None, Query(gt=0)] = None,
    doctor_id: Annotated[int | None, Query(gt=0)] = None,
    include_cancelled: Annotated[bool, Query()] = False,
) -> list[BookingPublic]:
    """Staff queue view: bookings for today (or date) ordered by appointment start time."""
    return get_queue_bookings(
        session,
        target_date=target_date,
        clinic_id=clinic_id,
        doctor_id=doctor_id,
        include_cancelled=include_cancelled,
    )


@router.get("/clinic/{clinic_id}")
def get_daily_bookings_for_clinic(
    clinic_id: Annotated[int, Path(gt=0)],
    session: SessionDep,
    _staff: CurrentStaffDep,
    target_date: Annotated[date | None, Query(alias="date")] = None,
    include_cancelled: Annotated[bool, Query()] = False,
) -> list[BookingPublic]:
    """Staff queue view for a specific clinic, ordered by start time."""
    return get_queue_bookings(
        session,
        target_date=target_date,
        clinic_id=clinic_id,
        include_cancelled=include_cancelled,
    )


@router.get("/{booking_reference}")
def get_booking_confirmation(
    booking_reference: Annotated[str, Path(min_length=3, max_length=24)],
    session: SessionDep,
    phone: Annotated[str | None, Query(min_length=7, max_length=30)] = None,
) -> BookingPublic:
    return get_booking(session, booking_reference, patient_phone=phone)


@router.patch("/{booking_reference}/reschedule")
def reschedule_appointment(
    booking_reference: Annotated[str, Path(min_length=3, max_length=24)],
    payload: BookingReschedule,
    session: SessionDep,
) -> BookingPublic:
    return reschedule_booking(session, booking_reference, payload)


@router.post("/{booking_reference}/cancel")
def cancel_appointment(
    booking_reference: Annotated[str, Path(min_length=3, max_length=24)],
    payload: BookingCancel,
    session: SessionDep,
) -> BookingPublic:
    return cancel_booking(session, booking_reference, payload)


@router.patch("/{booking_reference}/status")
def update_booking_queue_status(
    booking_reference: Annotated[str, Path(min_length=3, max_length=24)],
    payload: BookingAdminStatusUpdate,
    session: SessionDep,
    _staff: CurrentStaffDep,
) -> BookingPublic:
    """One-tap staff update to set a booking's queue status (waiting / consulting / done)."""
    return update_booking_admin_status(session, booking_reference, payload.admin_status)


@router.post("/{booking_reference}/advance-status")
def advance_booking_queue_status(
    booking_reference: Annotated[str, Path(min_length=3, max_length=24)],
    session: SessionDep,
    _staff: CurrentStaffDep,
) -> BookingPublic:
    """One-tap staff shortcut to advance status: waiting -> consulting -> done."""
    return advance_booking_admin_status(session, booking_reference)
