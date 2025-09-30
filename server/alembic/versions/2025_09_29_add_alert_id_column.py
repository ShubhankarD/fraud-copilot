"""add alert_id column to alerts

Revision ID: 2025_09_29_add_alert_id_column
Revises: 
Create Date: 2025-09-29 00:00:00.000000
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.sql import table, column
from sqlalchemy import String

# revision identifiers, used by Alembic.
revision = '2025_09_29_add_alert_id_column'
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    # Add alert_id column (nullable) so we can backfill values from case_id.
    op.add_column('alerts', sa.Column('alert_id', sa.String(length=64), nullable=True))
    # create an index for quick lookups
    op.create_index(op.f('ix_alerts_alert_id'), 'alerts', ['alert_id'], unique=False)

    # Backfill alert_id from case_id for existing rows
    conn = op.get_bind()
    conn.execute(sa.text("UPDATE alerts SET alert_id = case_id WHERE alert_id IS NULL AND case_id IS NOT NULL"))


def downgrade():
    # remove the alert_id column
    op.drop_index(op.f('ix_alerts_alert_id'), table_name='alerts')
    op.drop_column('alerts', 'alert_id')
