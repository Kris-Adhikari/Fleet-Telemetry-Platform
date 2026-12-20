from fastapi import APIRouter, Body, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..db import get_session
from ..models import Alert, AlertSeverity, AlertStatus, utcnow
from ..queries import OPEN_STATUSES, find_vehicle
from ..schemas import AcknowledgeIn, AlertOut
from ..ws import manager

router = APIRouter(prefix="/alerts", tags=["alerts"])


@router.get("", response_model=list[AlertOut])
async def list_alerts(
    severity: AlertSeverity | None = Query(None),
    status: list[AlertStatus] | None = Query(None),
    vehicle_id: str | None = Query(None),
    limit: int = Query(500, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    session: AsyncSession = Depends(get_session),
) -> list[AlertOut]:
    statuses = status or list(OPEN_STATUSES)
    stmt = select(Alert).where(Alert.status.in_(statuses))
    if severity is not None:
        stmt = stmt.where(Alert.severity == severity)
    if vehicle_id:
        vehicle = await find_vehicle(session, vehicle_id)
        if vehicle is None:
            return []
        stmt = stmt.where(Alert.vehicle_id == vehicle.id)
    stmt = stmt.order_by(Alert.created_at.desc(), Alert.id.desc()).limit(limit).offset(offset)
    alerts = (await session.scalars(stmt)).all()
    return [AlertOut.build(a) for a in alerts]


@router.patch("/{alert_id}/acknowledge", response_model=AlertOut)
async def acknowledge_alert(
    alert_id: int,
    body: AcknowledgeIn | None = Body(None),
    session: AsyncSession = Depends(get_session),
) -> AlertOut:
    alert = await session.get(Alert, alert_id)
    if alert is None:
        raise HTTPException(status_code=404, detail=f"Alert {alert_id} not found")
    if alert.status == AlertStatus.RESOLVED:
        raise HTTPException(status_code=409, detail="Alert is already resolved")

    if alert.status == AlertStatus.ACTIVE:
        now = utcnow()
        alert.status = AlertStatus.ACKNOWLEDGED
        alert.acknowledged_at = now
        alert.acknowledged_by = (body or AcknowledgeIn()).acknowledged_by
        alert.updated_at = now
        await session.commit()
        out = AlertOut.build(alert)
        manager.broadcast("alert_updated", out)
        return out

    return AlertOut.build(alert)
