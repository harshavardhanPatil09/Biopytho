from sqlalchemy import Column, Integer, String, Float, Boolean, Date, ForeignKey, UniqueConstraint
from sqlalchemy.orm import relationship
from database import Base


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, nullable=False, index=True)
    hashed_password = Column(String, nullable=False)
    role = Column(String, default="RESEARCHER")


class Batch(Base):
    __tablename__ = "batches"
    id = Column(Integer, primary_key=True, index=True)
    batch_code = Column(String, unique=True, nullable=False)
    plant_species = Column(String, nullable=False)
    start_date = Column(Date)
    status = Column(String, default="PENDING")
    trials = relationship("TrialData", back_populates="batch", cascade="all, delete-orphan")
    chemical = relationship("ChemicalAnalysis", back_populates="batch", uselist=False, cascade="all, delete-orphan")
    report = relationship("FinalReport", back_populates="batch", uselist=False, cascade="all, delete-orphan")


class TrialData(Base):
    __tablename__ = "trial_data"
    id = Column(Integer, primary_key=True, index=True)
    batch_id = Column(Integer, ForeignKey("batches.id"), nullable=False)
    treatment_ratio = Column(String, nullable=False)
    day_number = Column(Integer, nullable=False)
    germ_count = Column(Integer, default=0)
    root_length = Column(Float, default=0.0)
    shoot_height = Column(Float, default=0.0)
    batch = relationship("Batch", back_populates="trials")


class ChemicalAnalysis(Base):
    __tablename__ = "chemical_analysis"
    id = Column(Integer, primary_key=True, index=True)
    batch_id = Column(Integer, ForeignKey("batches.id"), nullable=False, unique=True)
    ph = Column(Float)
    ec = Column(Float)
    cn_ratio = Column(Float)
    chromium_mg_kg = Column(Float)
    ecoli_present = Column(Boolean, default=False)
    salmonella_present = Column(Boolean, default=False)
    batch = relationship("Batch", back_populates="chemical")


class FinalReport(Base):
    __tablename__ = "final_reports"
    id = Column(Integer, primary_key=True, index=True)
    batch_id = Column(Integer, ForeignKey("batches.id"), nullable=False, unique=True)
    gi_index = Column(Float)
    inhibition_pct = Column(Float)
    r_squared = Column(Float)
    verdict = Column(String)
    batch = relationship("Batch", back_populates="report")
