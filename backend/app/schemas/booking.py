from datetime import date, datetime, time

from pydantic import field_validator
from sqlmodel import Field, SQLModel

from app.models.hospital import BookingStatus, AdminBookingStatus


def _clean_text(value: str) -> str:
    return " ".join(value.strip().split())


def normalize_phone(phone: str) -> str:
    digits = "".join(ch for ch in phone if ch.isdigit())
    if len(digits) < 7 or len(digits) > 15:
        raise ValueError("Phone number must contain between 7 and 15 digits.")
    return digits


class ClinicPublic(SQLModel):
    id: int
    name: str
    code: str
    description: str | None = None
    location: str
    phone: str | None = None


class DoctorPublic(SQLModel):
    id: int
    clinic_id: int
    name: str
    specialty: str
    bio: str | None = None
    room_number: str | None = None
    slot_duration_minutes: int


class DoctorWithClinicPublic(DoctorPublic):
    clinic: ClinicPublic


class SlotItem(SQLModel):
    start_time: time
    end_time: time
    is_available: bool


class DoctorSlotsPublic(SQLModel):
    date: date
    clinic: ClinicPublic
    doctor: DoctorPublic
    slots: list[SlotItem]


class BookingCreate(SQLModel):
    doctor_id: int = Field(gt=0)
    appointment_date: date
    start_time: time
    patient_name: str = Field(min_length=2, max_length=120)
    patient_phone: str = Field(min_length=7, max_length=30)
    reason_for_visit: str = Field(min_length=3, max_length=500)

    @field_validator("patient_name", "reason_for_visit")
    @classmethod
    def strip_text(cls, value: str) -> str:
        cleaned = _clean_text(value)
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned

    @field_validator("patient_phone")
    @classmethod
    def validate_phone(cls, value: str) -> str:
        normalize_phone(value)
        return value.strip()


class BookingReschedule(SQLModel):
    patient_phone: str = Field(min_length=7, max_length=30)
    appointment_date: date
    start_time: time
    doctor_id: int | None = Field(default=None, gt=0)

    @field_validator("patient_phone")
    @classmethod
    def validate_phone(cls, value: str) -> str:
        normalize_phone(value)
        return value.strip()


class BookingCancel(SQLModel):
    patient_phone: str = Field(min_length=7, max_length=30)
    cancellation_reason: str | None = Field(default=None, max_length=300)

    @field_validator("patient_phone")
    @classmethod
    def validate_phone(cls, value: str) -> str:
        normalize_phone(value)
        return value.strip()

    @field_validator("cancellation_reason")
    @classmethod
    def strip_reason(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = _clean_text(value)
        return cleaned or None


class BookingPublic(SQLModel):
    booking_reference: str
    status: BookingStatus
    admin_status: AdminBookingStatus
    appointment_date: date
    start_time: time
    end_time: time
    patient_name: str
    patient_phone: str
    reason_for_visit: str
    cancellation_reason: str | None = None
    created_at: datetime
    updated_at: datetime
    clinic: ClinicPublic
    doctor: DoctorPublic


class BookingAdminStatusUpdate(SQLModel):
    admin_status: AdminBookingStatus
