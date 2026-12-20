import logging

from sqlalchemy.dialects.postgresql import insert

from .db import SessionLocal
from .models import Vehicle, VehicleStatus, utcnow

log = logging.getLogger(__name__)

VEHICLE_TYPES = ("Freight Truck", "Delivery Van", "Box Truck", "Service Van", "Tanker", "Flatbed")


def vehicle_code(n: int) -> str:
    return f"VH-{n:03d}"


def vehicle_name(n: int) -> str:
    return f"{VEHICLE_TYPES[(n - 1) % len(VEHICLE_TYPES)]} {n:02d}"


async def seed_vehicles(count: int) -> int:
    if count <= 0:
        return 0
    now = utcnow()
    rows = [
        {
            "vehicle_id": vehicle_code(n),
            "name": vehicle_name(n),
            "status": VehicleStatus.INACTIVE,
            "created_at": now,
        }
        for n in range(1, count + 1)
    ]
    async with SessionLocal() as session:
        result = await session.execute(
            insert(Vehicle)
            .values(rows)
            .on_conflict_do_nothing(index_elements=["vehicle_id"])
            .returning(Vehicle.id)
        )
        inserted_ids = result.scalars().all()
        await session.commit()
    inserted = len(inserted_ids)
    if inserted:
        log.info("seeded %d vehicles", inserted)
    return inserted
