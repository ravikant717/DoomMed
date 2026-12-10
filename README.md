# DoomMed — Hospital Appointment Booking System

> *Meds before Doomsday* — A full-stack clinic scheduling, patient self-service, and staff queue management platform built with **FastAPI + SQLModel** and **Next.js + Tailwind CSS** in a minimalistic black-and-green aesthetic.

---

## Overview

DoomMed streamlines outpatient hospital scheduling from both sides of the front desk:

- **Patients** can browse active clinics and physicians, inspect real-time available time slots computed from recurring weekly schedules, book appointments with instant `APT-XXXXXX` confirmation codes, and look up, reschedule, or cancel visits using their reference and phone number.
- **Clinical Staff** can sign in via HMAC-signed bearer authentication to monitor the daily patient queue filtered by date, clinic, or physician, and advance appointments through `waiting` → `consulting` → `done` with one-tap controls.

---

## Features

### Patient Experience
- **Clinic & Specialist Filtering** — Browse active clinics (`GEN-MED`, `PEDS`, `CARDIO`) and attending doctors with room numbers and slot durations.
- **Live Slot Matrix** — Dynamically computes open and occupied appointment windows from weekly `DoctorSchedule` rules while filtering out past times and double-booked slots.
- **Conflict-Safe Booking** — Enforces single-booking-per-slot integrity at both the service layer and database index level (`uq_booking_active_doctor_slot`), issuing unique `APT-XXXXXX` references.
- **Self-Service Management (`/bookings`)** — Phone-verified lookup, rescheduling (across dates or doctors), cancellation with optional reason, and recent session booking recall.

### Staff Queue Console (`/staff`)
- **Bearer Token Auth** — Stateless HMAC-SHA256 signed staff tokens (`/api/v1/auth/login`, `/api/v1/auth/me`) with configurable TTL.
- **Daily Queue Telemetry** — Chronologically ordered appointment queue with live counts (`Total`, `Waiting`, `Consulting`, `Done`) and clinic/doctor/cancelled filters.
- **One-Tap Progression** — Advance bookings (`waiting` → `consulting` → `done`) or set queue status directly; marking `done` automatically transitions the booking status to `completed`.

### Frontend Design
- **Minimalistic Black & Green Theme** — Matte black surfaces (`#050505`, `#0b0e0c`), subtle `1px` borders (`#1e2821`), and muted emerald accents (`#238636`, `#3fb950`).
- **Live API Health Indicator** — Navbar indicator polling `GET /health`.
- **Custom 404 Page** — Dedicated `not-found.tsx` route with quick navigation back to booking, lookup, and staff workflows.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend** | Python 3.12+, FastAPI, SQLModel, SQLAlchemy, Alembic, Pydantic Settings |
| **Database** | SQLite (local default) or PostgreSQL (`psycopg[binary]`) |
| **Frontend** | Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4 |
| **Testing & Lint** | Python `unittest` + FastAPI `TestClient`, `tsc`, ESLint |

---

## Project Structure

```text
Doctor Doom/
├── backend/
│   ├── alembic/                  # Database schema migrations
│   ├── app/
│   │   ├── api/v1/               # auth, clinics, doctors, slots, bookings routers
│   │   ├── core/                 # Settings & HMAC bearer token security
│   │   ├── db/                   # SQLAlchemy/SQLModel engine & session dependency
│   │   ├── models/               # Clinic, Doctor, DoctorSchedule, Booking models
│   │   ├── schemas/              # Request/response validation schemas
│   │   ├── services/             # Slot calculation & booking/queue business logic
│   │   └── main.py               # FastAPI entrypoint & CORS configuration
│   ├── scripts/seed.py           # Sample clinics, doctors, and weekly schedules
│   ├── tests/test_booking_api.py # End-to-end API & queue unit tests
│   └── pyproject.toml
├── frontend/
│   ├── src/
│   │   ├── app/                  # Routes: /, /bookings, /staff, not-found.tsx
│   │   ├── components/           # BookingWizard, BookingManager, StaffConsole, shell
│   │   ├── lib/                  # Typed API client & date/session helpers
│   │   └── types/                # TypeScript contracts mirroring backend schemas
│   └── package.json
└── README.md
```

---

## Getting Started

### 1. Backend Setup (`backend/`)

```bash
cd backend
```

1. **Configure environment (optional)**  
   Copy `.env.example` to `.env` to customize `DATABASE_URL` (PostgreSQL or SQLite), `CORS_ORIGINS`, or auth settings:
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

4. **Start the FastAPI server**
   ```bash
   .venv\Scripts\fastapi dev
   ```
   The API is available at `http://localhost:8000` (interactive OpenAPI docs at `http://localhost:8000/docs`).

---

### 2. Frontend Setup (`frontend/`)

```bash
cd frontend
```

1. **Configure API URL** (defaults to `http://localhost:8000`)
   ```bash
   cp .env.example .env.local
   ```

2. **Install dependencies & run dev server**
   ```bash
   npm install
   npm run dev
   ```
   Open `http://localhost:3000` in your browser.

---

### Seeded Staff Accounts

For testing `/staff` locally (defined in `backend/app/core/security.py`):

| Username | Role | Password |
| :--- | :--- | :--- |
| `staff` | Front Desk Staff | `hospital123` |
| `nurse` | Triage Nurse | `hospital123` |

---

## API Reference (`/api/v1`)

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Backend health check (`{"status": "ok"}`) |
| `GET` | `/api/v1/clinics` | Public | List active clinics |
| `GET` | `/api/v1/clinics/{clinic_id}` | Public | Get clinic details |
| `GET` | `/api/v1/doctors?clinic_id=` | Public | List active doctors (optional clinic filter) |
| `GET` | `/api/v1/doctors/{doctor_id}` | Public | Get doctor details |
| `GET` | `/api/v1/slots?date=&clinic_id=&doctor_id=` | Public | Available slots by date and clinic/doctor |
| `GET` | `/api/v1/doctors/{doctor_id}/slots?date=` | Public | Slots for a specific doctor on a date |
| `POST` | `/api/v1/bookings` | Public | Create a new appointment booking |
| `GET` | `/api/v1/bookings/lookup?reference=&phone=` | Public | Look up booking with reference + phone |
| `GET` | `/api/v1/bookings/{booking_reference}` | Public | Fetch booking confirmation details |
| `PATCH` | `/api/v1/bookings/{booking_reference}/reschedule` | Public | Reschedule appointment (phone-verified) |
| `POST` | `/api/v1/bookings/{booking_reference}/cancel` | Public | Cancel appointment (phone-verified) |
| `POST` | `/api/v1/auth/login` | Public | Authenticate staff and issue bearer token |
| `GET` | `/api/v1/auth/me` | Bearer | Get current authenticated staff user |
| `GET` | `/api/v1/bookings/queue` | Bearer | Daily queue filtered by date, clinic, or doctor |
| `GET` | `/api/v1/bookings/clinic/{clinic_id}` | Bearer | Daily queue for a specific clinic |
| `PATCH` | `/api/v1/bookings/{booking_reference}/status` | Bearer | Set queue status (`waiting`, `consulting`, `done`) |
| `POST` | `/api/v1/bookings/{booking_reference}/advance-status` | Bearer | Advance queue status (`waiting` → `consulting` → `done`) |

---

## Verification

### Backend Tests
```bash
cd backend
.venv\Scripts\python -m unittest discover -s tests -v
```

### Frontend Checks & Build
```bash
cd frontend
npx tsc --noEmit
npm run lint
npm run build
```
