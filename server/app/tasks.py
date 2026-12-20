import asyncio
import logging
from datetime import timedelta

from sqlalchemy import delete, select

from .config import get_settings
from .db import SessionLocal
from .models import TelemetryReading, Vehicle, VehicleStatus, utcnow
from .ws import manager

log = logging.getLogger(__name__)


async def mark_stale_vehicles_inactive() -> None:
    cutoff = utcnow() - timedelta(seconds=get_settings().vehicle_inactive_seconds)
    async with SessionLocal() as session:
        stale = (
            await session.scalars(
                select(Vehicle).where(
                    Vehicle.status == VehicleStatus.ACTIVE,
                    (Vehicle.last_seen_at.is_(None)) | (Vehicle.last_seen_at < cutoff),
                )
            )
        ).all()
        for v in stale:
            v.status = VehicleStatus.INACTIVE
        await session.commit()
    for v in stale:
        manager.broadcast(
            "vehicle_status", {"vehicle_id": v.vehicle_id, "status": v.status, "last_seen_at": v.last_seen_at}
        )
    if stale:
        log.info("marked %d vehicle(s) inactive", len(stale))


async def prune_old_telemetry() -> None:
    hours = get_settings().telemetry_retention_hours
    if hours <= 0:
        return
    cutoff = utcnow() - timedelta(hours=hours)
    async with SessionLocal() as session:
        result = await session.execute(delete(TelemetryReading).where(TelemetryReading.timestamp < cutoff))
        await session.commit()
    if result.rowcount:
        log.info("pruned %d telemetry rows older than %dh", result.rowcount, hours)


async def _every(seconds: float, job, name: str) -> None:
    while True:
        try:
            await job()
        except asyncio.CancelledError:
            raise
        except Exception:
            log.exception("background job %s failed", name)
        await asyncio.sleep(seconds)


def start_background_tasks() -> list[asyncio.Task]:
    return [
        asyncio.create_task(_every(5, mark_stale_vehicles_inactive, "inactive-check")),
        asyncio.create_task(_every(600, prune_old_telemetry, "retention")),
    ]
