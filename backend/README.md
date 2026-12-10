# Hospital Appointment Booking — Backend

FastAPI + SQLModel + Alembic backend boilerplate for clinic/doctor appointment booking.

## Quick Start

1. **Optional: Configure database & CORS**
   Copy `.env.example` to `.env` if you want to use PostgreSQL instead of the default local SQLite (`hospital.db`):
   ```bash
   cp .env.example .env
   ```

2. **Apply database migrations**
   ```bash
   .venv\Scripts\alembic upgrade head
   ```

3. **Seed sample clinics, doctors, and schedules**
   ```bash
   .venv\Scripts\python -m scripts.seed
   ```

4. **Run the API server**
   - Local development:
     ```bash
     .venv\Scripts\fastapi dev
     ```
   - Expose on your LAN for real-phone testing (mobile-first testing on the same Wi-Fi):
     ```bash
     .venv\Scripts\uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
     ```

5. **Run tests**
   ```bash
   .venv\Scripts\python -m unittest discover -s tests -v
   ```

## API Endpoints (`/api/v1`)

- `GET /health` — Health check
- `GET /api/v1/clinics` — List active clinics
- `GET /api/v1/doctors?clinic_id=` — List active doctors (filterable by clinic)
- `GET /api/v1/slots?date=YYYY-MM-DD&clinic_id=&doctor_id=` — Free slots for a date by clinic or doctor
- `GET /api/v1/doctors/{doctor_id}/slots?date=YYYY-MM-DD` — Free slots for a specific doctor on a date
- `POST /api/v1/bookings` — Book a slot (`doctor_id`, `appointment_date`, `start_time`, `patient_name`, `patient_phone`, `reason_for_visit`)
- `GET /api/v1/bookings/{booking_reference}` — Booking confirmation details
- `GET /api/v1/bookings/lookup?reference=&phone=` — Lookup own booking with reference + phone
- `PATCH /api/v1/bookings/{booking_reference}/reschedule` — Reschedule own booking (verified by `patient_phone`)
- `POST /api/v1/bookings/{booking_reference}/cancel` — Cancel own booking (verified by `patient_phone`)
