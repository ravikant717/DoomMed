from datetime import date, time, timedelta
import unittest

from fastapi.testclient import TestClient
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine

from app.db.session import get_session
from app.main import app
from app.models.hospital import Clinic, Doctor, DoctorSchedule


def _next_weekday(target_weekday: int) -> date:
    """Return the next date (strictly after today) matching target_weekday (0=Mon..6=Sun)."""
    today = date.today()
    days_ahead = (target_weekday - today.weekday()) % 7
    if days_ahead == 0:
        days_ahead = 7
    return today + timedelta(days=days_ahead)


class BookingApiTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        SQLModel.metadata.create_all(self.engine)

        with Session(self.engine) as session:
            clinic = Clinic(
                code="GEN-MED",
                name="General Medicine Clinic",
                description="Primary care",
                location="Floor 1, Wing A",
                phone="+1-555-0100",
            )
            session.add(clinic)
            session.flush()

            doctor = Doctor(
                clinic_id=clinic.id,  # type: ignore[arg-type]
                name="Dr. Ananya Rao",
                specialty="General Physician",
                room_number="A-101",
                slot_duration_minutes=30,
            )
            session.add(doctor)
            session.flush()

            # Schedule for Mondays and Wednesdays, 09:00-10:30 (3 slots of 30 min).
            for day in (0, 2):
                session.add(
                    DoctorSchedule(
                        doctor_id=doctor.id,  # type: ignore[arg-type]
                        day_of_week=day,
                        start_time=time(9, 0),
                        end_time=time(10, 30),
                    )
                )
            session.commit()
            self.clinic_id = clinic.id
            self.doctor_id = doctor.id

        def override_get_session():
            with Session(self.engine) as session:
                yield session

        app.dependency_overrides[get_session] = override_get_session
        self.client = TestClient(app)

    def tearDown(self) -> None:
        app.dependency_overrides.clear()
        SQLModel.metadata.drop_all(self.engine)
        self.engine.dispose()

    def test_health_and_catalog(self) -> None:
        health = self.client.get("/health")
        self.assertEqual(health.status_code, 200)
        self.assertEqual(health.json(), {"status": "ok"})

        clinics = self.client.get("/api/v1/clinics")
        self.assertEqual(clinics.status_code, 200)
        self.assertEqual(len(clinics.json()), 1)
        self.assertEqual(clinics.json()[0]["code"], "GEN-MED")

        doctors = self.client.get(f"/api/v1/doctors?clinic_id={self.clinic_id}")
        self.assertEqual(doctors.status_code, 200)
        self.assertEqual(len(doctors.json()), 1)
        self.assertEqual(doctors.json()[0]["name"], "Dr. Ananya Rao")

    def test_slots_book_reschedule_and_cancel_flow(self) -> None:
        monday = _next_weekday(0).isoformat()
        wednesday = _next_weekday(2).isoformat()

        # 1. Pick a date and see free slots for the clinic/doctor.
        slots_resp = self.client.get(
            f"/api/v1/slots?date={monday}&clinic_id={self.clinic_id}"
        )
        self.assertEqual(slots_resp.status_code, 200)
        doctor_slots = slots_resp.json()[0]["slots"]
        self.assertEqual(
            [s["start_time"] for s in doctor_slots],
            ["09:00:00", "09:30:00", "10:00:00"],
        )

        # 2. Book a slot with name, phone, reason for visit.
        book_resp = self.client.post(
            "/api/v1/bookings",
            json={
                "doctor_id": self.doctor_id,
                "appointment_date": monday,
                "start_time": "09:00:00",
                "patient_name": "Priya Sharma",
                "patient_phone": "+91 98765-43210",
                "reason_for_visit": "Persistent fever and cough",
            },
        )
        self.assertEqual(book_resp.status_code, 201)
        booking = book_resp.json()
        ref = booking["booking_reference"]
        self.assertTrue(ref.startswith("APT-"))
        self.assertEqual(booking["status"], "confirmed")
        self.assertEqual(booking["clinic"]["name"], "General Medicine Clinic")
        self.assertEqual(booking["doctor"]["name"], "Dr. Ananya Rao")

        # 3. Double booking same slot must fail with 409.
        dup_resp = self.client.post(
            "/api/v1/bookings",
            json={
                "doctor_id": self.doctor_id,
                "appointment_date": monday,
                "start_time": "09:00:00",
                "patient_name": "Another Patient",
                "patient_phone": "9998887776",
                "reason_for_visit": "Checkup",
            },
        )
        self.assertEqual(dup_resp.status_code, 409)

        # 4. Booked slot is no longer listed as free.
        free_after_book = self.client.get(
            f"/api/v1/doctors/{self.doctor_id}/slots?date={monday}"
        )
        self.assertEqual(
            [s["start_time"] for s in free_after_book.json()["slots"]],
            ["09:30:00", "10:00:00"],
        )

        # 5. Confirmation & lookup with phone verification (different formatting allowed).
        confirm_resp = self.client.get(f"/api/v1/bookings/{ref}")
        self.assertEqual(confirm_resp.status_code, 200)
        self.assertEqual(confirm_resp.json()["booking_reference"], ref)

        lookup_ok = self.client.get(
            f"/api/v1/bookings/lookup?reference={ref}&phone=919876543210"
        )
        self.assertEqual(lookup_ok.status_code, 200)

        lookup_bad_phone = self.client.get(
            f"/api/v1/bookings/lookup?reference={ref}&phone=1112223334"
        )
        self.assertEqual(lookup_bad_phone.status_code, 403)

        # 6. Reschedule to Wednesday 09:30:00.
        reschedule_bad = self.client.patch(
            f"/api/v1/bookings/{ref}/reschedule",
            json={
                "patient_phone": "1112223334",
                "appointment_date": wednesday,
                "start_time": "09:30:00",
            },
        )
        self.assertEqual(reschedule_bad.status_code, 403)

        reschedule_ok = self.client.patch(
            f"/api/v1/bookings/{ref}/reschedule",
            json={
                "patient_phone": "+91 9876543210",
                "appointment_date": wednesday,
                "start_time": "09:30:00",
            },
        )
        self.assertEqual(reschedule_ok.status_code, 200)
        self.assertEqual(reschedule_ok.json()["appointment_date"], wednesday)
        self.assertEqual(reschedule_ok.json()["start_time"], "09:30:00")

        # Monday 09:00:00 is free again.
        monday_slots_after = self.client.get(
            f"/api/v1/doctors/{self.doctor_id}/slots?date={monday}"
        )
        self.assertIn(
            "09:00:00",
            [s["start_time"] for s in monday_slots_after.json()["slots"]],
        )

        # 7. Cancel booking.
        cancel_ok = self.client.post(
            f"/api/v1/bookings/{ref}/cancel",
            json={
                "patient_phone": "919876543210",
                "cancellation_reason": "Schedule conflict",
            },
        )
        self.assertEqual(cancel_ok.status_code, 200)
        self.assertEqual(cancel_ok.json()["status"], "cancelled")

        # Wednesday 09:30:00 is free again after cancellation.
        wed_slots_after = self.client.get(
            f"/api/v1/doctors/{self.doctor_id}/slots?date={wednesday}"
        )
        self.assertIn(
            "09:30:00",
            [s["start_time"] for s in wed_slots_after.json()["slots"]],
        )

        # Cancelling again returns 409.
        cancel_again = self.client.post(
            f"/api/v1/bookings/{ref}/cancel",
            json={"patient_phone": "919876543210"},
        )
        self.assertEqual(cancel_again.status_code, 409)

    def test_staff_auth_queue_and_one_tap_status_updates(self) -> None:
        # 1. Protected staff endpoints reject unauthenticated requests.
        unauth_queue = self.client.get("/api/v1/bookings/queue")
        self.assertEqual(unauth_queue.status_code, 401)

        # 2. Invalid credentials return 401; valid credentials return bearer token.
        bad_login = self.client.post(
            "/api/v1/auth/login",
            json={"username": "staff", "password": "wrong-password"},
        )
        self.assertEqual(bad_login.status_code, 401)

        login_resp = self.client.post(
            "/api/v1/auth/login",
            json={"username": "staff", "password": "hospital123"},
        )
        self.assertEqual(login_resp.status_code, 200)
        token = login_resp.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        me_resp = self.client.get("/api/v1/auth/me", headers=headers)
        self.assertEqual(me_resp.status_code, 200)
        self.assertEqual(me_resp.json()["role"], "staff")

        # 3. Book two appointments out of chronological order and cancel a third.
        monday = _next_weekday(0).isoformat()
        late_booking = self.client.post(
            "/api/v1/bookings",
            json={
                "doctor_id": self.doctor_id,
                "appointment_date": monday,
                "start_time": "10:00:00",
                "patient_name": "Patient Two",
                "patient_phone": "9876500002",
                "reason_for_visit": "Follow-up",
            },
        ).json()
        early_booking = self.client.post(
            "/api/v1/bookings",
            json={
                "doctor_id": self.doctor_id,
                "appointment_date": monday,
                "start_time": "09:00:00",
                "patient_name": "Patient One",
                "patient_phone": "9876500001",
                "reason_for_visit": "Fever",
            },
        ).json()
        cancelled_booking = self.client.post(
            "/api/v1/bookings",
            json={
                "doctor_id": self.doctor_id,
                "appointment_date": monday,
                "start_time": "09:30:00",
                "patient_name": "Patient Cancelled",
                "patient_phone": "9876500003",
                "reason_for_visit": "Checkup",
            },
        ).json()
        self.client.post(
            f"/api/v1/bookings/{cancelled_booking['booking_reference']}/cancel",
            json={"patient_phone": "9876500003"},
        )

        # 4. Queue returns active bookings sorted by start_time (09:00 then 10:00).
        queue_resp = self.client.get(
            f"/api/v1/bookings/clinic/{self.clinic_id}?date={monday}",
            headers=headers,
        )
        self.assertEqual(queue_resp.status_code, 200)
        queue_items = queue_resp.json()
        self.assertEqual(
            [item["booking_reference"] for item in queue_items],
            [early_booking["booking_reference"], late_booking["booking_reference"]],
        )
        self.assertEqual(queue_items[0]["admin_status"], "waiting")

        # Empty day returns [] (not 404); unknown clinic returns 404.
        empty_queue = self.client.get(
            f"/api/v1/bookings/clinic/{self.clinic_id}?date={_next_weekday(2).isoformat()}",
            headers=headers,
        )
        self.assertEqual(empty_queue.status_code, 200)
        self.assertEqual(empty_queue.json(), [])

        missing_clinic = self.client.get(
            "/api/v1/bookings/clinic/9999",
            headers=headers,
        )
        self.assertEqual(missing_clinic.status_code, 404)

        # 5. One-tap explicit status update & advance-status progression.
        early_ref = early_booking["booking_reference"]
        to_consult = self.client.patch(
            f"/api/v1/bookings/{early_ref}/status",
            headers=headers,
            json={"admin_status": "consulting"},
        )
        self.assertEqual(to_consult.status_code, 200)
        self.assertEqual(to_consult.json()["admin_status"], "consulting")
        self.assertEqual(to_consult.json()["status"], "confirmed")

        to_done = self.client.post(
            f"/api/v1/bookings/{early_ref}/advance-status",
            headers=headers,
        )
        self.assertEqual(to_done.status_code, 200)
        self.assertEqual(to_done.json()["admin_status"], "done")
        self.assertEqual(to_done.json()["status"], "completed")

        # Advancing past done returns 409.
        past_done = self.client.post(
            f"/api/v1/bookings/{early_ref}/advance-status",
            headers=headers,
        )
        self.assertEqual(past_done.status_code, 409)

        # Updating a cancelled booking returns 409.
        update_cancelled = self.client.patch(
            f"/api/v1/bookings/{cancelled_booking['booking_reference']}/status",
            headers=headers,
            json={"admin_status": "consulting"},
        )
        self.assertEqual(update_cancelled.status_code, 409)


if __name__ == "__main__":
    unittest.main()
