from pydantic import BaseModel, EmailStr
from typing import Optional
from datetime import date


class Token(BaseModel):
    access_token: str
    token_type: str


class LoginRequest(BaseModel):
    username: str
    password: str


class UserOut(BaseModel):
    id: int
    username: str
    role: str
    model_config = {"from_attributes": True}


class BatchCreate(BaseModel):
    batch_code: str
    plant_species: str
    start_date: Optional[date] = None


class BatchOut(BaseModel):
    id: int
    batch_code: str
    plant_species: str
    start_date: Optional[date]
    status: str
    model_config = {"from_attributes": True}


class TrialDataCreate(BaseModel):
    batch_id: int
    treatment_ratio: str
    day_number: int
    germ_count: int
    root_length: float
    shoot_height: float


class TrialDataOut(BaseModel):
    id: int
    batch_id: int
    treatment_ratio: str
    day_number: int
    germ_count: int
    root_length: float
    shoot_height: float
    model_config = {"from_attributes": True}


class ChemicalCreate(BaseModel):
    batch_id: int
    ph: float
    ec: float
    cn_ratio: float
    chromium_mg_kg: float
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
    gi_index: Optional[float]
    inhibition_pct: Optional[float]
    r_squared: Optional[float]
    verdict: Optional[str]
    model_config = {"from_attributes": True}


class GIResult(BaseModel):
    gi_index: float
    inhibition_pct: float
    verdict: str
    r_squared: Optional[float] = None
