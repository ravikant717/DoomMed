"""Seed sample clinics, doctors, and weekly schedules for local development."""

from datetime import time

from sqlmodel import Session, select

from app.db.session import engine
from app.models.hospital import Clinic, Doctor, DoctorSchedule


def seed_data(session: Session) -> None:
    existing = session.exec(select(Clinic)).first()
    if existing is not None:
        print("Database already contains clinics; skipping seed.")
        return

    clinics_seed = [
        {
            "code": "GEN-MED",
            "name": "General Medicine Clinic",
            "description": "Primary consultations, fever/infection care, and routine checkups.",
            "location": "Ground Floor, Wing A",
            "phone": "+1-555-0101",
            "doctors": [
                {
                    "name": "Dr. Ananya Rao",
                    "specialty": "General Physician",
                    "room_number": "A-102",
                    "slot_duration_minutes": 30,
                    "bio": "12+ years in family and internal medicine.",
                    "days": [0, 1, 2, 3, 4, 5],
                    "start": time(9, 0),
                    "end": time(13, 0),
                },
                {
                    "name": "Dr. Vikram Patel",
                    "specialty": "Internal Medicine",
                    "room_number": "A-105",
                    "slot_duration_minutes": 30,
                    "bio": "Focuses on preventive care and chronic disease management.",
                    "days": [0, 1, 2, 3, 4],
                    "start": time(14, 0),
                    "end": time(18, 0),
                },
            ],
        },
        {
            "code": "PEDS",
            "name": "Pediatrics Clinic",
            "description": "Child wellness, vaccinations, and pediatric consultations.",
            "location": "1st Floor, Wing B",
            "phone": "+1-555-0102",
            "doctors": [
                {
                    "name": "Dr. Meera Nair",
                    "specialty": "Pediatrician",
                    "room_number": "B-201",
                    "slot_duration_minutes": 30,
                    "bio": "Child and adolescent care specialist.",
                    "days": [0, 1, 2, 3, 4, 5],
                    "start": time(10, 0),
                    "end": time(16, 0),
                },
            ],
        },
        {
            "code": "CARDIO",
            "name": "Cardiology Clinic",
            "description": "Heart health evaluations, ECG reviews, and blood pressure care.",
            "location": "2nd Floor, Wing C",
            "phone": "+1-555-0103",
            "doctors": [
                {
                    "name": "Dr. Arjun Verma",
                    "specialty": "Cardiologist",
                    "room_number": "C-304",
                    "slot_duration_minutes": 30,
                    "bio": "Non-invasive cardiology and hypertension management.",
                    "days": [0, 2, 4, 5],
                    "start": time(9, 30),
                    "end": time(13, 30),
                },
            ],
        },
    ]

    for clinic_data in clinics_seed:
        clinic = Clinic(
            code=clinic_data["code"],
            name=clinic_data["name"],
            description=clinic_data["description"],
            location=clinic_data["location"],
            phone=clinic_data["phone"],
        )
        session.add(clinic)
        session.flush()

        for doc_data in clinic_data["doctors"]:
            doctor = Doctor(
                clinic_id=clinic.id,  # type: ignore[arg-type]
                name=doc_data["name"],
                specialty=doc_data["specialty"],
                room_number=doc_data["room_number"],
                slot_duration_minutes=doc_data["slot_duration_minutes"],
                bio=doc_data["bio"],
            )
            session.add(doctor)
            session.flush()

            for day in doc_data["days"]:
                session.add(
                    DoctorSchedule(
                        doctor_id=doctor.id,  # type: ignore[arg-type]
                        day_of_week=day,
                        start_time=doc_data["start"],
                        end_time=doc_data["end"],
                    )
                )

    session.commit()
    print("Seeded sample clinics, doctors, and schedules.")


if __name__ == "__main__":
    with Session(engine) as session:
        seed_data(session)
