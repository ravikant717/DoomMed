"""add admin_status to booking

Revision ID: d6c5084056cd
Revises: fe2c8f37c189
Create Date: 2026-12-10 20:42:01.420494

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
import sqlmodel


# revision identifiers, used by Alembic.
revision: str = 'd6c5084056cd'
down_revision: Union[str, Sequence[str], None] = 'fe2c8f37c189'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    admin_status_enum = sa.Enum('waiting', 'consulting', 'done', name='adminbookingstatus')
    admin_status_enum.create(op.get_bind(), checkfirst=True)
    op.add_column(
        'booking',
        sa.Column(
            'admin_status',
            admin_status_enum,
            nullable=False,
            server_default='waiting',
        ),
    )
    op.create_index(op.f('ix_booking_admin_status'), 'booking', ['admin_status'], unique=False)


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index(op.f('ix_booking_admin_status'), table_name='booking')
    op.drop_column('booking', 'admin_status')
    sa.Enum('waiting', 'consulting', 'done', name='adminbookingstatus').drop(
        op.get_bind(),
        checkfirst=True,
    )
