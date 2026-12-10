# Doctor Doom — Project Guidelines & Theme Memory

## Frontend Visual Theme (Mandatory)
- **Theme:** Minimalistic Black and Green (matte black surfaces, subtle 1px borders, muted emerald accents — no neon glows, background grids, blur blobs, or sci-fi jargon).
- **Color Palette:**
  - Backgrounds & surfaces: `#050505` pure black, `#0b0e0c` card surface, `#121714` elevated/hover surface.
  - Borders: `#1e2821` hairline border, `#2c3d31` subtle hover border.
  - Green accents: `#238636` / `#2ea043` primary action green, `#3fb950` clean emerald text/active indicator (no neon `#4ade80` box-shadow glows).
  - Text: `#edf2ee` primary, `#8b9b90` secondary, `#5a695f` muted.
- Do not introduce light-mode defaults, off-theme primary colors, or neon glow effects.

## Architecture
- `backend/`: FastAPI + SQLModel + Alembic (`/health`, `/api/v1/clinics`, `/api/v1/doctors`, `/api/v1/slots`, `/api/v1/bookings`, `/api/v1/auth`).
- `frontend/`: Next.js App Router + TypeScript + Tailwind CSS wired to `NEXT_PUBLIC_API_BASE_URL` (defaults to `http://localhost:8000`).
