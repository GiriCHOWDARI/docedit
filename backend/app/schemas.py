import datetime
from typing import Optional, List
from pydantic import BaseModel, field_validator


class UserOut(BaseModel):
    id: int
    name: str
    email: str

    class Config:
        from_attributes = True


class DocumentCreate(BaseModel):
    title: Optional[str] = "Untitled document"

    @field_validator("title")
    @classmethod
    def title_not_blank(cls, v):
        if v is not None and len(v.strip()) == 0:
            return "Untitled document"
        return v


class DocumentUpdate(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None

    @field_validator("title")
    @classmethod
    def title_not_blank(cls, v):
        if v is not None and len(v.strip()) == 0:
            raise ValueError("Title cannot be blank")
        return v


class DocumentOut(BaseModel):
    id: int
    title: str
    content: str
    owner_id: int
    owner_email: str
    created_at: datetime.datetime
    updated_at: datetime.datetime
    is_owner: bool
    shared_with: List[str] = []

    class Config:
        from_attributes = True


class ShareCreate(BaseModel):
    # Plain str rather than EmailStr: our seeded demo accounts use a .test domain,
    # which strict email validation rejects as a reserved TLD. Validity is enforced
    # by checking the address against the known user table in the endpoint itself.
    email: str

    @field_validator("email")
    @classmethod
    def email_not_blank(cls, v):
        if not v or "@" not in v:
            raise ValueError("A valid email is required")
        return v
