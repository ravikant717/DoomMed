# DOOMMED — Hospital Appointment Booking Frontend

Next.js App Router + TypeScript + Tailwind CSS boilerplate built for the FastAPI backend in `../backend`, styled with a strictly **green-and-black Doctor Doom** theme.

## Quick Start

1. **Configure API URL** (optional — defaults to `http://localhost:8000`)
   ```bash
   cp .env.example .env.local
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Run development server**
   ```bash
   npm run dev
   ```

4. **Verify types, lint, and production build**
   ```bash
   npx tsc --noEmit
   npm run lint
   npm run build
   ```

## Routes

- `/` — Clinic & physician selector, live slot availability (`/api/v1/clinics`, `/api/v1/doctors`, `/api/v1/doctors/{id}/slots`), and appointment booking form (`POST /api/v1/bookings`).
- `/bookings` — Booking reference + phone lookup (`/api/v1/bookings/lookup`), reschedule (`PATCH /api/v1/bookings/{ref}/reschedule`), and cancel (`POST /api/v1/bookings/{ref}/cancel`).
- `/staff` — Staff sign-in (`POST /api/v1/auth/login`, `GET /api/v1/auth/me`), daily queue view (`GET /api/v1/bookings/queue`, `GET /api/v1/bookings/clinic/{id}`), and one-tap queue status updates (`PATCH /api/v1/bookings/{ref}/status`, `POST /api/v1/bookings/{ref}/advance-status`).
