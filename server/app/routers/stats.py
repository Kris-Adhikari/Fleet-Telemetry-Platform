from datetime import timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..anomaly import RULES
from ..db import get_session
from ..models import Alert, AlertSeverity, AlertStatus, TelemetryReading, Vehicle, VehicleStatus, utcnow
from ..queries import OPEN_STATUSES
from ..schemas import FleetStats, ThresholdOut

router = APIRouter(tags=["stats"])


@router.get("/stats", response_model=FleetStats)
async def fleet_stats(session: AsyncSession = Depends(get_session)) -> FleetStats:
    total, active = (
        await session.execute(
            select(
                func.count(Vehicle.id),
                func.count(Vehicle.id).filter(Vehicle.status == VehicleStatus.ACTIVE),
            )
        )
    ).one()

    is_active = Alert.status == AlertStatus.ACTIVE
    active_alerts, critical, warning, acknowledged = (
        await session.execute(
            select(
                func.count(Alert.id).filter(is_active),
                func.count(Alert.id).filter(is_active, Alert.severity == AlertSeverity.CRITICAL),
                func.count(Alert.id).filter(is_active, Alert.severity == AlertSeverity.WARNING),
                func.count(Alert.id).filter(Alert.status == AlertStatus.ACKNOWLEDGED),
            ).where(Alert.status.in_(OPEN_STATUSES))
        )
    ).one()

    with_anomalies = await session.scalar(
        select(func.count(func.distinct(Alert.vehicle_id))).where(Alert.status.in_(OPEN_STATUSES))
    )

    latest_speed = (
        select(TelemetryReading.speed)
        .where(TelemetryReading.vehicle_id == Vehicle.id)
        .order_by(TelemetryReading.timestamp.desc())
        .limit(1)
        .correlate(Vehicle)
        .scalar_subquery()
    )
    speeds = (
        select(latest_speed.label("speed"))
        .select_from(Vehicle)
        .where(Vehicle.status == VehicleStatus.ACTIVE)
        .subquery()
    )
    average_speed = await session.scalar(select(func.avg(speeds.c.speed)))

    readings_last_minute = await session.scalar(
        select(func.count(TelemetryReading.id)).where(
            TelemetryReading.timestamp >= utcnow() - timedelta(minutes=1)
        )
    )

    return FleetStats(
        total_vehicles=total,
        active_vehicles=active,
        inactive_vehicles=total - active,
        active_alerts=active_alerts,
        critical_alerts=critical,
        warning_alerts=warning,
        acknowledged_alerts=acknowledged,
        average_speed=round(float(average_speed), 1) if average_speed is not None else None,
        vehicles_with_anomalies=with_anomalies or 0,
        readings_last_minute=readings_last_minute or 0,
    )


@router.get("/thresholds", response_model=list[ThresholdOut])
async def thresholds() -> list[ThresholdOut]:
    return [
        ThresholdOut(
            metric=r.metric,
            label=r.label,
            unit=r.unit,
            direction=r.direction,
            warning=r.warning,
            critical=r.critical,
        )
        for r in RULES
    ]
