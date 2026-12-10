from fastapi import APIRouter, HTTPException, status

from app.core.security import (
    CurrentStaffDep,
    authenticate_staff,
    create_staff_token,
)
from app.schemas.auth import (
    StaffLoginRequest,
    StaffTokenResponse,
    StaffUserPublic,
)

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login")
def staff_login(payload: StaffLoginRequest) -> StaffTokenResponse:
    account = authenticate_staff(payload.username, payload.password)
    if account is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password.",
        )
    token = create_staff_token(account)
    return StaffTokenResponse(
        access_token=token,
        staff=StaffUserPublic(
            username=account.username,
            full_name=account.full_name,
            role=account.role,
        ),
    )


@router.get("/me")
def get_logged_in_staff(current_staff: CurrentStaffDep) -> StaffUserPublic:
    return StaffUserPublic(
        username=current_staff.username,
        full_name=current_staff.full_name,
        role=current_staff.role,
    )
