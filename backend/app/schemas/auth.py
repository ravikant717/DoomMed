from sqlmodel import SQLModel


class StaffLoginRequest(SQLModel):
    username: str
    password: str


class StaffUserPublic(SQLModel):
    username: str
    full_name: str
    role: str


class StaffTokenResponse(SQLModel):
    access_token: str
    token_type: str = "bearer"
    staff: StaffUserPublic
