"""add is_done_column to columns

Revision ID: 1f898b21a483
Revises: b7f5f39d2bf0
Create Date: 2026-11-27 00:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '1f898b21a483'
down_revision = 'b7f5f39d2bf0'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('columns', schema=None) as batch_op:
        batch_op.add_column(
            sa.Column('is_done_column', sa.Boolean(), server_default=sa.text('false'), nullable=False)
        )
        batch_op.create_index(
            'uq_columns_board_id_done_column',
            ['board_id'],
            unique=True,
            postgresql_where=sa.text('is_done_column'),
        )


def downgrade():
    with op.batch_alter_table('columns', schema=None) as batch_op:
        batch_op.drop_index('uq_columns_board_id_done_column')
        batch_op.drop_column('is_done_column')
