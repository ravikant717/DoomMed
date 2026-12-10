from datetime import UTC, date, datetime, time
from enum import Enum

from sqlalchemy import Enum as SAEnum, Index, text
from sqlmodel import Field, Relationship, SQLModel


class BookingStatus(str, Enum):
    CONFIRMED = "confirmed"
    CANCELLED = "cancelled"
    COMPLETED = "completed"

class AdminBookingStatus(str, Enum): 
    WAITING = "waiting"
    CONSULTING =  "consulting"
    DONE = "done"
    
class Clinic(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    name: str = Field(max_length=120, index=True)
    code: str = Field(max_length=20, unique=True, index=True)
    description: str | None = Field(default=None, max_length=500)
    location: str = Field(max_length=120)
    phone: str | None = Field(default=None, max_length=30)
    is_active: bool = Field(default=True)

    doctors: list["Doctor"] = Relationship(back_populates="clinic")


class Doctor(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    clinic_id: int = Field(foreign_key="clinic.id", index=True)
    name: str = Field(max_length=120, index=True)
    specialty: str = Field(max_length=120)
    bio: str | None = Field(default=None, max_length=500)
    room_number: str | None = Field(default=None, max_length=40)
    slot_duration_minutes: int = Field(default=30, ge=10, le=120)
    is_active: bool = Field(default=True)

    clinic: Clinic | None = Relationship(back_populates="doctors")
    schedules: list["DoctorSchedule"] = Relationship(
        back_populates="doctor",
        cascade_delete=True,
    )
    bookings: list["Booking"] = Relationship(back_populates="doctor")


class DoctorSchedule(SQLModel, table=True):
    """Weekly recurring availability window for a doctor (0=Monday .. 6=Sunday)."""

    id: int | None = Field(default=None, primary_key=True)
    doctor_id: int = Field(foreign_key="doctor.id", index=True, ondelete="CASCADE")
    day_of_week: int = Field(ge=0, le=6, index=True)
    start_time: time
    end_time: time
    is_active: bool = Field(default=True)

    doctor: Doctor | None = Relationship(back_populates="schedules")


class Booking(SQLModel, table=True):
    __table_args__ = (
        Index(
            "uq_booking_active_doctor_slot",
            "doctor_id",
            "appointment_date",
            "start_time",
            unique=True,
            sqlite_where=text("status = 'confirmed'"),
            postgresql_where=text("status = 'confirmed'"),
        ),
    )

    id: int | None = Field(default=None, primary_key=True)
    booking_reference: str = Field(max_length=24, unique=True, index=True)
    clinic_id: int = Field(foreign_key="clinic.id", index=True)
    doctor_id: int = Field(foreign_key="doctor.id", index=True)
    appointment_date: date = Field(index=True)
    start_time: time
    end_time: time
    patient_name: str = Field(max_length=120)
    patient_phone: str = Field(max_length=30, index=True)
    patient_phone_normalized: str = Field(max_length=20, index=True)
    reason_for_visit: str = Field(max_length=500)
    status: BookingStatus = Field(
        default=BookingStatus.CONFIRMED,
        sa_type=SAEnum(
            BookingStatus,
            values_callable=lambda enum_cls: [member.value for member in enum_cls],
            name="bookingstatus",
        ),
        index=True,
    )
    admin_status: AdminBookingStatus = Field(
        default=AdminBookingStatus.WAITING,
        sa_type=SAEnum(
            AdminBookingStatus,
            values_callable=lambda enum_cls: [member.value for member in enum_cls],
            name="adminbookingstatus",
        ),
        index=True,
    )
    cancellation_reason: str | None = Field(default=None, max_length=300)
    created_at: datetime = Field(default_factory=lambda: datetime.now(UTC))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(UTC))

    clinic: Clinic | None = Relationship()
    doctor: Doctor | None = Relationship(back_populates="bookings")
