from pydantic import BaseModel, EmailStr, Field

class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)

class LoginIn(BaseModel):
    email: EmailStr
    password: str

class MeOut(BaseModel):
    id: int
    email: EmailStr
    roles: list[str] = []

class SessionOut(BaseModel):
    id: int
    created_at: str
    expires_at: str
    ip: str | None
    user_agent: str | None
    is_active: bool

class RequestResetIn(BaseModel):
    email: EmailStr

class ResetIn(BaseModel):
    token: str
    new_password: str = Field(min_length=8, max_length=128)
