from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..anomaly import health_from_severities
from ..db import get_session
from ..models import Alert, TelemetryReading, Vehicle, utcnow
from ..queries import OPEN_STATUSES, find_vehicle, latest_reading_join, open_alert_health, snapshot
from ..schemas import AlertOut, TelemetryOut, VehicleDetail, VehicleSnapshot

router = APIRouter(prefix="/vehicles", tags=["vehicles"])


@router.get("", response_model=list[VehicleSnapshot])
async def list_vehicles(session: AsyncSession = Depends(get_session)) -> list[VehicleSnapshot]:
    stmt, _ = latest_reading_join()
    rows = (await session.execute(stmt.order_by(Vehicle.vehicle_id))).all()
    alert_health = await open_alert_health(session)
    return [snapshot(vehicle, latest, alert_health.get(vehicle.id, "normal")) for vehicle, latest in rows]


async def _require_vehicle(session: AsyncSession, vehicle_id: str) -> Vehicle:
    vehicle = await find_vehicle(session, vehicle_id)
    if vehicle is None:
        raise HTTPException(status_code=404, detail=f"Vehicle {vehicle_id!r} not found")
    return vehicle


@router.get("/{vehicle_id}", response_model=VehicleDetail)
async def get_vehicle(
    vehicle_id: str,
    recent: int = Query(60, ge=1, le=1000),
    session: AsyncSession = Depends(get_session),
) -> VehicleDetail:
    vehicle = await _require_vehicle(session, vehicle_id)

    readings = (
        await session.scalars(
            select(TelemetryReading)
            .where(TelemetryReading.vehicle_id == vehicle.id)
            .order_by(TelemetryReading.timestamp.desc())
            .limit(recent)
        )
    ).all()
    alerts = (
        await session.scalars(
            select(Alert)
            .where(Alert.vehicle_id == vehicle.id, Alert.status.in_(OPEN_STATUSES))
            .order_by(Alert.created_at.desc())
        )
    ).all()

    base = snapshot(vehicle, readings[0] if readings else None, health_from_severities(a.severity for a in alerts))
    return VehicleDetail(
        **base.model_dump(),
        recent_readings=[TelemetryOut.build(r, vehicle.vehicle_id) for r in reversed(readings)],
        open_alerts=[AlertOut.build(a) for a in alerts],
    )


@router.get("/{vehicle_id}/history", response_model=list[TelemetryOut])
async def get_history(
    vehicle_id: str,
    minutes: int = Query(30, ge=1, le=24 * 60),
    session: AsyncSession = Depends(get_session),
) -> list[TelemetryOut]:
    vehicle = await _require_vehicle(session, vehicle_id)
    since = utcnow() - timedelta(minutes=minutes)
    readings = (
        await session.scalars(
            select(TelemetryReading)
            .where(TelemetryReading.vehicle_id == vehicle.id, TelemetryReading.timestamp >= since)
            .order_by(TelemetryReading.timestamp.asc())
        )
    ).all()
    return [TelemetryOut.build(r, vehicle.vehicle_id) for r in readings]
