import asyncio
from collections import defaultdict
from dataclasses import dataclass, field

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from .anomaly import (
    RULES,
    RULES_BY_METRIC,
    Health,
    evaluate_reading,
    health_from_breaches,
    health_from_severities,
    worst_health,
)
from .models import (
    Alert,
    AlertSeverity,
    AlertStatus,
    TelemetryReading,
    Vehicle,
    VehicleStatus,
    utcnow,
)
from .queries import OPEN_STATUSES
from .schemas import AlertOut, LiveTelemetryEvent, TelemetryIn, TelemetryOut
from .ws import manager

_vehicle_locks: defaultdict[str, asyncio.Lock] = defaultdict(asyncio.Lock)


@dataclass
class IngestOutcome:
    reading: TelemetryOut
    health: Health
    created: list[AlertOut] = field(default_factory=list)
    updated: list[AlertOut] = field(default_factory=list)


def default_vehicle_name(code: str) -> str:
    suffix = code.split("-")[-1]
    return f"Unit {suffix}" if suffix.isdigit() else code


async def _get_or_create_vehicle(session: AsyncSession, code: str) -> Vehicle:
    vehicle = await session.scalar(select(Vehicle).where(Vehicle.vehicle_id == code))
    if vehicle is None:
        vehicle = Vehicle(vehicle_id=code, name=default_vehicle_name(code), status=VehicleStatus.ACTIVE)
        session.add(vehicle)
        await session.flush()
    return vehicle


async def ingest_reading(session: AsyncSession, payload: TelemetryIn) -> IngestOutcome:
    async with _vehicle_locks[payload.vehicle_id]:
        outcome, became_active, vehicle = await _ingest_locked(session, payload)

    if became_active:
        manager.broadcast(
            "vehicle_status",
            {"vehicle_id": vehicle.vehicle_id, "status": vehicle.status, "last_seen_at": vehicle.last_seen_at},
        )
    manager.broadcast(
        "telemetry",
        LiveTelemetryEvent(
            vehicle_id=vehicle.vehicle_id,
            name=vehicle.name,
            status=vehicle.status,
            last_seen_at=vehicle.last_seen_at,
            health=outcome.health,
            reading=outcome.reading,
        ),
    )
    for alert in outcome.created:
        manager.broadcast("alert_created", alert)
    for alert in outcome.updated:
        manager.broadcast("alert_updated", alert)
    return outcome


async def _ingest_locked(
    session: AsyncSession, payload: TelemetryIn
) -> tuple[IngestOutcome, bool, Vehicle]:
    now = utcnow()
    vehicle = await _get_or_create_vehicle(session, payload.vehicle_id)
    became_active = vehicle.status != VehicleStatus.ACTIVE
    vehicle.status = VehicleStatus.ACTIVE
    vehicle.last_seen_at = now

    reading = TelemetryReading(
        vehicle_id=vehicle.id,
        timestamp=payload.timestamp,
        latitude=payload.latitude,
        longitude=payload.longitude,
        speed=payload.speed,
        engine_temp=payload.engine_temp,
        battery_voltage=payload.battery_voltage,
        fuel_level=payload.fuel_level,
        tire_pressure=payload.tire_pressure,
    )
    session.add(reading)

    values = payload.metric_values()
    breaches = evaluate_reading(values)

    open_alerts = (
        await session.scalars(
            select(Alert).where(Alert.vehicle_id == vehicle.id, Alert.status.in_(OPEN_STATUSES))
        )
    ).all()
    open_by_metric = {a.metric_name: a for a in open_alerts}

    created: list[Alert] = []
    updated: list[Alert] = []

    for rule in RULES:
        breach = breaches.get(rule.metric)
        existing = open_by_metric.get(rule.metric)

        if breach and existing is None:
            alert = Alert(
                vehicle=vehicle,
                vehicle_id=vehicle.id,
                metric_name=rule.metric,
                value=breach.value,
                threshold=breach.threshold,
                severity=breach.severity,
                status=AlertStatus.ACTIVE,
                message=breach.message,
                created_at=now,
                updated_at=now,
            )
            session.add(alert)
            created.append(alert)

        elif breach and existing is not None:
            if breach.severity == AlertSeverity.CRITICAL and existing.severity == AlertSeverity.WARNING:
                existing.severity = AlertSeverity.CRITICAL
                existing.threshold = breach.threshold
                existing.value = breach.value
                existing.message = breach.message
                existing.status = AlertStatus.ACTIVE
                existing.acknowledged_at = None
                existing.acknowledged_by = None
                existing.updated_at = now
                updated.append(existing)

        elif existing is not None and RULES_BY_METRIC[rule.metric].recovered(values[rule.metric]):
            existing.status = AlertStatus.RESOLVED
            existing.resolved_at = now
            existing.updated_at = now
            updated.append(existing)

    await session.commit()

    open_severities = [a.severity for a in (*open_alerts, *created) if a.status != AlertStatus.RESOLVED]
    outcome = IngestOutcome(
        reading=TelemetryOut.build(reading, vehicle.vehicle_id),
        health=worst_health(health_from_breaches(breaches), health_from_severities(open_severities)),
        created=[AlertOut.build(a) for a in created],
        updated=[AlertOut.build(a) for a in updated],
    )
    return outcome, became_active, vehicle
