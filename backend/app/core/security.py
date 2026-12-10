import base64
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
import hashlib
import hmac
import json
import secrets
from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import get_settings


@dataclass(frozen=True)
class StaffAccount:
    username: str
    full_name: str
    role: str
    password: str


# Seeded staff accounts for simple one-role staff login.
SEEDED_STAFF_ACCOUNTS: dict[str, StaffAccount] = {
    "staff": StaffAccount(
        username="staff",
        full_name="Front Desk Staff",
        role="staff",
        password="hospital123",
    ),
    "nurse": StaffAccount(
        username="nurse",
        full_name="Triage Nurse",
        role="staff",
        password="hospital123",
    ),
}

_bearer_scheme = HTTPBearer(auto_error=False)


def _b64_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def authenticate_staff(username: str, password: str) -> StaffAccount | None:
    account = SEEDED_STAFF_ACCOUNTS.get(username.strip().lower())
    if account is None:
        return None
    if not secrets.compare_digest(password, account.password):
        return None
    return account


def create_staff_token(account: StaffAccount) -> str:
    settings = get_settings()
    exp = int((datetime.now(UTC) + timedelta(minutes=settings.auth_token_ttl_minutes)).timestamp())
    payload = {
        "sub": account.username,
        "name": account.full_name,
        "role": account.role,
        "exp": exp,
    }
    payload_b64 = _b64_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    sig = hmac.new(
        settings.auth_secret_key.encode("utf-8"),
        payload_b64.encode("ascii"),
        hashlib.sha256,
    ).digest()
    return f"{payload_b64}.{_b64_encode(sig)}"


def verify_staff_token(token: str) -> StaffAccount:
    settings = get_settings()
    try:
        payload_b64, sig_b64 = token.split(".", 1)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    expected_sig = hmac.new(
        settings.auth_secret_key.encode("utf-8"),
        payload_b64.encode("ascii"),
        hashlib.sha256,
    ).digest()
    try:
        provided_sig = _b64_decode(sig_b64)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    if not hmac.compare_digest(expected_sig, provided_sig):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        payload = json.loads(_b64_decode(payload_b64).decode("utf-8"))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token payload.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    if int(payload.get("exp", 0)) < int(datetime.now(UTC).timestamp()):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token has expired.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    account = SEEDED_STAFF_ACCOUNTS.get(str(payload.get("sub", "")))
    if account is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Staff account not found.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return account


def get_current_staff(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer_scheme)],
) -> StaffAccount:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Staff authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return verify_staff_token(credentials.credentials)


CurrentStaffDep = Annotated[StaffAccount, Depends(get_current_staff)]
