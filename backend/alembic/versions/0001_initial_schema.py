"""Initial BioPhyto schema

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-11-26
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "0001_initial_schema"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    existing_tables = set(sa.inspect(bind).get_table_names())

    if "users" not in existing_tables:
        op.create_table(
            "users",
            sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
            sa.Column("username", sa.String(), nullable=False),
            sa.Column("hashed_password", sa.String(), nullable=False),
            sa.Column("role", sa.String(), nullable=False, server_default="RESEARCHER"),
        )
        op.create_index("ix_users_id", "users", ["id"])
        op.create_index("ix_users_username", "users", ["username"], unique=True)

    if "batches" not in existing_tables:
        op.create_table(
            "batches",
            sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
            sa.Column("batch_code", sa.String(), nullable=False),
            sa.Column("plant_species", sa.String(), nullable=False),
            sa.Column("start_date", sa.Date(), nullable=True),
            sa.Column("status", sa.String(), nullable=False, server_default="PENDING"),
            sa.Column("notes", sa.Text(), nullable=True),
            sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index("ix_batches_id", "batches", ["id"])
        op.create_index("ix_batches_batch_code", "batches", ["batch_code"], unique=True)
        op.create_index("ix_batches_start_date", "batches", ["start_date"])
        op.create_index("ix_batches_user_id", "batches", ["user_id"])

    if "trial_data" not in existing_tables:
        op.create_table(
            "trial_data",
            sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
            sa.Column("batch_id", sa.Integer(), sa.ForeignKey("batches.id", ondelete="CASCADE"), nullable=False),
            sa.Column("treatment_ratio", sa.String(), nullable=False),
            sa.Column("day_number", sa.Integer(), nullable=False),
            sa.Column("replicate", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("seeds_total", sa.Integer(), nullable=True),
            sa.Column("germ_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("root_length", sa.Float(), nullable=False, server_default="0.0"),
            sa.Column("shoot_height", sa.Float(), nullable=False, server_default="0.0"),
            sa.Column("observation_date", sa.Date(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index("ix_trial_data_id", "trial_data", ["id"])
        op.create_index("ix_trial_data_batch_id", "trial_data", ["batch_id"])
        op.create_index("ix_trial_data_day_number", "trial_data", ["day_number"])
        op.create_index("ix_trial_batch_day", "trial_data", ["batch_id", "day_number"])

    if "chemical_analysis" not in existing_tables:
        op.create_table(
            "chemical_analysis",
            sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
            sa.Column("batch_id", sa.Integer(), sa.ForeignKey("batches.id", ondelete="CASCADE"), nullable=False, unique=True),
            sa.Column("ph", sa.Float(), nullable=False),
            sa.Column("ec", sa.Float(), nullable=False),
            sa.Column("cn_ratio", sa.Float(), nullable=False),
            sa.Column("chromium_mg_kg", sa.Float(), nullable=False),
            sa.Column("ecoli_present", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("salmonella_present", sa.Boolean(), nullable=False, server_default=sa.false()),
        )
        op.create_index("ix_chemical_analysis_id", "chemical_analysis", ["id"])

    if "final_reports" not in existing_tables:
        op.create_table(
            "final_reports",
            sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
            sa.Column("batch_id", sa.Integer(), sa.ForeignKey("batches.id", ondelete="CASCADE"), nullable=False, unique=True),
            sa.Column("gi_index", sa.Float(), nullable=True),
            sa.Column("inhibition_pct", sa.Float(), nullable=True),
            sa.Column("r_squared", sa.Float(), nullable=True),
            sa.Column("verdict", sa.String(), nullable=True),
            sa.Column("generated_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("methodology_notes", sa.Text(), nullable=True),
        )
        op.create_index("ix_final_reports_id", "final_reports", ["id"])


def downgrade() -> None:
    op.drop_table("final_reports")
    op.drop_table("chemical_analysis")
    op.drop_table("trial_data")
    op.drop_table("batches")
    op.drop_table("users")
