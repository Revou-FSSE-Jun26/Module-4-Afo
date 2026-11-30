"""rename cards position to order as float, add deleted_at

Revision ID: 51f090a91652
Revises: 1f898b21a483
Create Date: 2026-11-30 09:10:57.899611

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '51f090a91652'
down_revision = '1f898b21a483'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('cards', schema=None) as batch_op:
        batch_op.drop_constraint('ck_cards_position_non_negative', type_='check')
        batch_op.drop_index(batch_op.f('idx_cards_column_id_position'))
        batch_op.alter_column(
            'position',
            new_column_name='order',
            existing_type=sa.Numeric(),
            type_=sa.Float(),
            existing_nullable=False,
        )
        batch_op.add_column(sa.Column('deleted_at', sa.DateTime(timezone=True), nullable=True))
        batch_op.create_index('idx_cards_column_id_order', ['column_id', 'order'], unique=False)
        batch_op.create_check_constraint('ck_cards_order_non_negative', sa.text('"order" >= 0'))


def downgrade():
    with op.batch_alter_table('cards', schema=None) as batch_op:
        batch_op.drop_constraint('ck_cards_order_non_negative', type_='check')
        batch_op.drop_index('idx_cards_column_id_order')
        batch_op.drop_column('deleted_at')
        batch_op.alter_column(
            'order',
            new_column_name='position',
            existing_type=sa.Float(),
            type_=sa.Numeric(),
            existing_nullable=False,
        )
        batch_op.create_index(batch_op.f('idx_cards_column_id_position'), ['column_id', 'position'], unique=False)
        batch_op.create_check_constraint('ck_cards_position_non_negative', 'position >= 0')
