from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, Float, Boolean, Date, DateTime, Text, ForeignKey, Index
from sqlalchemy.orm import relationship
from database import Base


def utcnow():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, nullable=False, index=True)
    hashed_password = Column(String, nullable=False)
    role = Column(String, default="RESEARCHER", nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    batches = relationship("Batch", back_populates="owner")


class Batch(Base):
    __tablename__ = "batches"
    id = Column(Integer, primary_key=True, index=True)
    batch_code = Column(String, unique=True, nullable=False, index=True)
    plant_species = Column(String, nullable=False)
    start_date = Column(Date, index=True)
    status = Column(String, default="PENDING", nullable=False)
    notes = Column(Text, nullable=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    owner = relationship("User", back_populates="batches")
    trials = relationship("TrialData", back_populates="batch", cascade="all, delete-orphan")
    chemical = relationship("ChemicalAnalysis", back_populates="batch", uselist=False, cascade="all, delete-orphan")
    report = relationship("FinalReport", back_populates="batch", uselist=False, cascade="all, delete-orphan")


class TrialData(Base):
    __tablename__ = "trial_data"
    id = Column(Integer, primary_key=True, index=True)
    batch_id = Column(Integer, ForeignKey("batches.id", ondelete="CASCADE"), nullable=False, index=True)
    treatment_ratio = Column(String, nullable=False)
    day_number = Column(Integer, nullable=False, index=True)
    replicate = Column(Integer, default=1, nullable=False)
    seeds_total = Column(Integer, nullable=True)
    germ_count = Column(Integer, default=0, nullable=False)
    root_length = Column(Float, default=0.0, nullable=False)
    shoot_height = Column(Float, default=0.0, nullable=False)
    observation_date = Column(Date, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    batch = relationship("Batch", back_populates="trials")

    __table_args__ = (
        Index("ix_trial_batch_day", "batch_id", "day_number"),
    )


class ChemicalAnalysis(Base):
    __tablename__ = "chemical_analysis"
    id = Column(Integer, primary_key=True, index=True)
    batch_id = Column(Integer, ForeignKey("batches.id", ondelete="CASCADE"), nullable=False, unique=True)
    ph = Column(Float, nullable=False)
    ec = Column(Float, nullable=False)
    cn_ratio = Column(Float, nullable=False)
    chromium_mg_kg = Column(Float, nullable=False)
    ecoli_present = Column(Boolean, default=False, nullable=False)
    salmonella_present = Column(Boolean, default=False, nullable=False)
    batch = relationship("Batch", back_populates="chemical")


class FinalReport(Base):
    __tablename__ = "final_reports"
    id = Column(Integer, primary_key=True, index=True)
    batch_id = Column(Integer, ForeignKey("batches.id", ondelete="CASCADE"), nullable=False, unique=True)
    gi_index = Column(Float)
    inhibition_pct = Column(Float)
    r_squared = Column(Float)
    verdict = Column(String)
    generated_at = Column(DateTime(timezone=True), default=utcnow)
    methodology_notes = Column(Text, nullable=True)
    batch = relationship("Batch", back_populates="report")
