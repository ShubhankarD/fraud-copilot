"""rename cases -> alerts and add priority column

Revision ID: 20250929_rename_cases_alerts
Revises: 
Create Date: 2025-09-29
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import text

# revision identifiers, used by Alembic.
revision = '20250929_rename_cases_alerts'
down_revision = None
branch_labels = None
depends_on = None


def table_exists(conn, name):
    insp = sa.inspect(conn)
    return name in insp.get_table_names()


def column_exists(conn, table, column):
    insp = sa.inspect(conn)
    cols = [c['name'] for c in insp.get_columns(table)]
    return column in cols


def upgrade():
    conn = op.get_bind()
    dialect = conn.dialect.name

    old_name = 'cases'
    new_name = 'alerts'

    # Rename table if present and target not present
    if table_exists(conn, old_name) and not table_exists(conn, new_name):
        if dialect in ('postgresql', 'sqlite'):
            conn.execute(text(f"ALTER TABLE {old_name} RENAME TO {new_name};"))
        elif dialect == 'mysql':
            conn.execute(text(f"RENAME TABLE {old_name} TO {new_name};"))
        else:
            conn.execute(text(f"ALTER TABLE {old_name} RENAME TO {new_name};"))

    # Ensure priority column exists on new_name
    target = new_name if table_exists(conn, new_name) else old_name
    if table_exists(conn, target) and not column_exists(conn, target, 'priority'):
        # Add VARCHAR(32) priority
        if dialect == 'postgresql':
            op.add_column(target, sa.Column('priority', sa.String(length=32), nullable=True))
        elif dialect == 'sqlite':
            # SQLite supports ADD COLUMN
            op.add_column(target, sa.Column('priority', sa.String(length=32), nullable=True))
        elif dialect == 'mysql':
            op.add_column(target, sa.Column('priority', sa.String(length=32), nullable=True))
        else:
            op.add_column(target, sa.Column('priority', sa.String(length=32), nullable=True))


def downgrade():
    conn = op.get_bind()
    dialect = conn.dialect.name
    # Remove priority if exists
    if table_exists(conn, 'alerts') and column_exists(conn, 'alerts', 'priority'):
        op.drop_column('alerts', 'priority')

    # Rename back if needed
    if table_exists(conn, 'alerts') and not table_exists(conn, 'cases'):
        if dialect in ('postgresql', 'sqlite'):
            conn.execute(text(f"ALTER TABLE alerts RENAME TO cases;"))
        elif dialect == 'mysql':
            conn.execute(text(f"RENAME TABLE alerts TO cases;"))
        else:
            conn.execute(text(f"ALTER TABLE alerts RENAME TO cases;"))
