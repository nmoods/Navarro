"""characters and story kinds

Existing projects were all researched documentaries, so they default to story_kind=factual.

Revision ID: 9c752439b989
Revises: 2846cb0dd50e
Create Date: 2026-11-13 09:59:51.180346

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '9c752439b989'
down_revision: Union[str, Sequence[str], None] = '2846cb0dd50e'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table('characters',
    sa.Column('user_id', sa.Uuid(), nullable=False),
    sa.Column('name', sa.String(length=60), nullable=False),
    sa.Column('description', sa.Text(), nullable=False),
    sa.Column('visual_style', sa.String(length=40), nullable=False),
    sa.Column('photo_asset_id', sa.Uuid(), nullable=True),
    sa.Column('portrait_asset_id', sa.Uuid(), nullable=True),
    sa.Column('seed', sa.Integer(), nullable=False),
    sa.Column('status', sa.String(length=20), nullable=False),
    sa.Column('last_error', sa.Text(), nullable=True),
    sa.Column('id', sa.Uuid(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
    sa.ForeignKeyConstraint(['photo_asset_id'], ['media_assets.id'], name=op.f('fk_characters_photo_asset_id_media_assets'), ondelete='SET NULL'),
    sa.ForeignKeyConstraint(['portrait_asset_id'], ['media_assets.id'], name=op.f('fk_characters_portrait_asset_id_media_assets'), ondelete='SET NULL'),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_characters_user_id_users'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_characters')),
    sa.UniqueConstraint('user_id', 'name', name='uq_characters_user_name')
    )
    with op.batch_alter_table('characters', schema=None) as batch_op:
        batch_op.create_index('ix_characters_user_updated', ['user_id', 'updated_at'], unique=False)

    op.create_table('project_characters',
    sa.Column('project_id', sa.Uuid(), nullable=False),
    sa.Column('character_id', sa.Uuid(), nullable=False),
    sa.Column('position', sa.Integer(), nullable=False),
    sa.ForeignKeyConstraint(['character_id'], ['characters.id'], name=op.f('fk_project_characters_character_id_characters'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['project_id'], ['projects.id'], name=op.f('fk_project_characters_project_id_projects'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('project_id', 'character_id', name=op.f('pk_project_characters'))
    )
    with op.batch_alter_table('project_settings', schema=None) as batch_op:
        batch_op.add_column(sa.Column('story_kind', sa.String(length=20), nullable=False, server_default='factual'))
        batch_op.add_column(sa.Column('use_exact_words', sa.Boolean(), nullable=False, server_default=sa.false()))

    with op.batch_alter_table('projects', schema=None) as batch_op:
        batch_op.add_column(sa.Column('source_text', sa.Text(), nullable=True))



def downgrade() -> None:
    """Downgrade schema."""
    with op.batch_alter_table('projects', schema=None) as batch_op:
        batch_op.drop_column('source_text')

    with op.batch_alter_table('project_settings', schema=None) as batch_op:
        batch_op.drop_column('use_exact_words')
        batch_op.drop_column('story_kind')

    op.drop_table('project_characters')
    with op.batch_alter_table('characters', schema=None) as batch_op:
        batch_op.drop_index('ix_characters_user_updated')

    op.drop_table('characters')
