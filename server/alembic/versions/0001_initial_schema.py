from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0001_initial"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

vehicle_status = postgresql.ENUM("active", "inactive", name="vehicle_status", create_type=False)
alert_severity = postgresql.ENUM("CRITICAL", "WARNING", name="alert_severity", create_type=False)
alert_status = postgresql.ENUM("ACTIVE", "ACKNOWLEDGED", "RESOLVED", name="alert_status", create_type=False)


def upgrade() -> None:
    bind = op.get_bind()
    vehicle_status.create(bind, checkfirst=True)
    alert_severity.create(bind, checkfirst=True)
    alert_status.create(bind, checkfirst=True)

    op.create_table(
        "vehicles",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("vehicle_id", sa.String(32), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("status", vehicle_status, nullable=False, server_default="inactive"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("last_seen_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_vehicles_vehicle_id", "vehicles", ["vehicle_id"], unique=True)

    op.create_table(
        "telemetry_readings",
        sa.Column("id", sa.BigInteger(), primary_key=True),
        sa.Column(
            "vehicle_id",
            sa.Integer(),
            sa.ForeignKey("vehicles.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("timestamp", sa.DateTime(timezone=True), nullable=False),
        sa.Column("latitude", sa.Float(), nullable=False),
        sa.Column("longitude", sa.Float(), nullable=False),
        sa.Column("speed", sa.Float(), nullable=False),
        sa.Column("engine_temp", sa.Float(), nullable=False),
        sa.Column("battery_voltage", sa.Float(), nullable=False),
        sa.Column("fuel_level", sa.Float(), nullable=False),
        sa.Column("tire_pressure", sa.Float(), nullable=False),
    )
    op.create_index("ix_telemetry_vehicle_ts", "telemetry_readings", ["vehicle_id", "timestamp"])
    op.create_index("ix_telemetry_ts", "telemetry_readings", ["timestamp"])

    op.create_table(
        "alerts",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "vehicle_id",
            sa.Integer(),
            sa.ForeignKey("vehicles.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("metric_name", sa.String(64), nullable=False),
        sa.Column("value", sa.Float(), nullable=False),
        sa.Column("threshold", sa.Float(), nullable=False),
        sa.Column("severity", alert_severity, nullable=False),
        sa.Column("status", alert_status, nullable=False, server_default="ACTIVE"),
        sa.Column("message", sa.String(255), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("acknowledged_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("acknowledged_by", sa.String(120), nullable=True),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_alerts_vehicle_metric_status", "alerts", ["vehicle_id", "metric_name", "status"])
    op.create_index("ix_alerts_status", "alerts", ["status"])
    op.create_index("ix_alerts_created_at", "alerts", ["created_at"])


def downgrade() -> None:
    op.drop_table("alerts")
    op.drop_table("telemetry_readings")
    op.drop_table("vehicles")
    bind = op.get_bind()
    alert_status.drop(bind, checkfirst=True)
    alert_severity.drop(bind, checkfirst=True)
    vehicle_status.drop(bind, checkfirst=True)
