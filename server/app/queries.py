from sqlalchemy import Select, func, select, true
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from .anomaly import Health, health_of, worst_health
from .models import Alert, AlertSeverity, AlertStatus, TelemetryReading, Vehicle
from .schemas import VehicleSnapshot, vehicle_snapshot

OPEN_STATUSES = (AlertStatus.ACTIVE, AlertStatus.ACKNOWLEDGED)


def latest_reading_join() -> tuple[Select, type[TelemetryReading]]:
    latest_sq = (
        select(TelemetryReading)
        .where(TelemetryReading.vehicle_id == Vehicle.id)
        .order_by(TelemetryReading.timestamp.desc())
        .limit(1)
        .lateral("latest")
    )
    latest = aliased(TelemetryReading, latest_sq)
    stmt = select(Vehicle, latest).outerjoin(latest_sq, true())
    return stmt, latest


async def open_alert_health(session: AsyncSession, vehicle_pk: int | None = None) -> dict[int, Health]:
    stmt = (
        select(Alert.vehicle_id, func.bool_or(Alert.severity == AlertSeverity.CRITICAL))
        .where(Alert.status.in_(OPEN_STATUSES))
        .group_by(Alert.vehicle_id)
    )
    if vehicle_pk is not None:
        stmt = stmt.where(Alert.vehicle_id == vehicle_pk)
    rows = (await session.execute(stmt)).all()
    return {vid: ("critical" if any_critical else "warning") for vid, any_critical in rows}


def reading_values(r: TelemetryReading) -> dict[str, float]:
    return {
        "speed": r.speed,
        "engine_temp": r.engine_temp,
        "battery_voltage": r.battery_voltage,
        "fuel_level": r.fuel_level,
        "tire_pressure": r.tire_pressure,
    }


def snapshot(vehicle: Vehicle, latest: TelemetryReading | None, alert_health: Health = "normal") -> VehicleSnapshot:
    reading_health = health_of(reading_values(latest)) if latest else "normal"
    return vehicle_snapshot(vehicle, latest, worst_health(reading_health, alert_health))


async def find_vehicle(session: AsyncSession, ident: str) -> Vehicle | None:
    vehicle = await session.scalar(select(Vehicle).where(Vehicle.vehicle_id == ident))
    if vehicle is None and ident.isdigit():
        vehicle = await session.get(Vehicle, int(ident))
    return vehicle
