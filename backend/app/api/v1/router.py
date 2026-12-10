from fastapi import APIRouter

from app.api.v1.auth import router as auth_router
from app.api.v1.bookings import router as bookings_router
from app.api.v1.clinics import router as clinics_router
from app.api.v1.doctors import router as doctors_router
from app.api.v1.slots import router as slots_router

api_router = APIRouter()
api_router.include_router(auth_router)
api_router.include_router(clinics_router)
api_router.include_router(doctors_router)
api_router.include_router(slots_router)
api_router.include_router(bookings_router)
