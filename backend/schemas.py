from datetime import date, datetime
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field, field_validator, model_validator


class Token(BaseModel):
    access_token: str
    token_type: str


class LoginRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=150)
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("username")
    @classmethod
    def strip_username(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Username cannot be blank")
        return cleaned


class RegisterRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=150)
    password: str = Field(..., min_length=8, max_length=128)

    @field_validator("username")
    @classmethod
    def validate_username(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 3:
            raise ValueError("Username must be at least 3 characters")
        return cleaned

    @field_validator("password")
    @classmethod
    def validate_password_strength(cls, v: str) -> str:
        if not any(ch.isalpha() for ch in v) or not any(ch.isdigit() for ch in v):
            raise ValueError("Password must contain at least one letter and one number")
        return v


class UserOut(BaseModel):
    id: int
    username: str
    role: str
    is_active: bool = True
    model_config = {"from_attributes": True}


class BatchCreate(BaseModel):
    batch_code: str = Field(..., min_length=1, max_length=100)
    plant_species: str = Field(..., min_length=1, max_length=150)
    start_date: Optional[date] = None
    notes: Optional[str] = Field(None, max_length=2000)

    @field_validator("batch_code", "plant_species")
    @classmethod
    def strip_non_empty(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Field cannot be empty")
        return cleaned


class BatchUpdate(BaseModel):
    batch_code: Optional[str] = Field(None, min_length=1, max_length=100)
    plant_species: Optional[str] = Field(None, min_length=1, max_length=150)
    start_date: Optional[date] = None
    status: Optional[str] = Field(None, max_length=50)
    notes: Optional[str] = Field(None, max_length=2000)

    @field_validator("batch_code", "plant_species", "status")
    @classmethod
    def strip_optional(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank")
        return cleaned

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in {"PENDING", "SAFE", "MARGINAL", "TOXIC"}:
            raise ValueError("Invalid batch status")
        return v


class BatchOut(BaseModel):
    id: int
    batch_code: str
    plant_species: str
    start_date: Optional[date]
    status: str
    notes: Optional[str] = None
    user_id: Optional[int] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    model_config = {"from_attributes": True}


class TrialDataCreate(BaseModel):
    batch_id: int = Field(..., gt=0)
    treatment_ratio: str = Field(..., min_length=1, max_length=100)
    day_number: int = Field(..., ge=0, le=365)
    replicate: int = Field(1, ge=1, le=100)
    seeds_total: Optional[int] = Field(None, ge=1, le=10000)
    germ_count: int = Field(..., ge=0, le=10000)
    root_length: float = Field(..., ge=0.0, le=1000.0)
    shoot_height: float = Field(..., ge=0.0, le=1000.0)
    observation_date: Optional[date] = None

    @field_validator("treatment_ratio")
    @classmethod
    def strip_treatment(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Treatment ratio cannot be empty")
        return cleaned

    @model_validator(mode="after")
    def check_germ_vs_total(self):
        if self.seeds_total is not None and self.germ_count > self.seeds_total:
            raise ValueError("germ_count cannot exceed seeds_total")
        return self


class TrialDataOut(BaseModel):
    id: int
    batch_id: int
    treatment_ratio: str
    day_number: int
    replicate: int = 1
    seeds_total: Optional[int] = None
    germ_count: int
    root_length: float
    shoot_height: float
    observation_date: Optional[date] = None
    model_config = {"from_attributes": True}


class ChemicalCreate(BaseModel):
    batch_id: int = Field(..., gt=0)
    ph: float = Field(..., ge=0.0, le=14.0)
    ec: float = Field(..., ge=0.0, le=100.0)
    cn_ratio: float = Field(..., ge=0.0, le=500.0)
    chromium_mg_kg: float = Field(..., ge=0.0, le=100000.0)
    ecoli_present: bool = False
    salmonella_present: bool = False


class ChemicalOut(BaseModel):
    id: int
    batch_id: int
    ph: float
    ec: float
    cn_ratio: float
    chromium_mg_kg: float
    ecoli_present: bool
    salmonella_present: bool
    model_config = {"from_attributes": True}


class ReportOut(BaseModel):
    id: int
    batch_id: int
    batch_code: Optional[str] = None
    plant_species: Optional[str] = None
    start_date: Optional[date] = None
    gi_index: Optional[float]
    inhibition_pct: Optional[float]
    r_squared: Optional[float]
    verdict: Optional[str]
    generated_at: Optional[datetime] = None
    model_config = {"from_attributes": True}


class GIResult(BaseModel):
    gi_index: float
    inhibition_pct: float
    verdict: str
    r_squared: Optional[float] = None
    rsg_pct: Optional[float] = None
    rrg_pct: Optional[float] = None
    phytotoxicity_pct: Optional[float] = None
    treatment_breakdown: Optional[List[Dict[str, Any]]] = None
    day_breakdown: Optional[List[Dict[str, Any]]] = None
    statistics: Optional[Dict[str, Any]] = None
    methodology: Optional[Dict[str, Any]] = None
