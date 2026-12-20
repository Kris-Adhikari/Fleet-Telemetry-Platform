from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from ..db import get_session
from ..ingest import ingest_reading
from ..schemas import TelemetryIngestResult, TelemetryIn

router = APIRouter(prefix="/telemetry", tags=["telemetry"])


@router.post("/ingest", response_model=TelemetryIngestResult, status_code=status.HTTP_201_CREATED)
async def ingest(payload: TelemetryIn, session: AsyncSession = Depends(get_session)) -> TelemetryIngestResult:
    outcome = await ingest_reading(session, payload)
    return TelemetryIngestResult(
        reading_id=outcome.reading.id,
        health=outcome.health,
        alerts_created=outcome.created,
        alerts_updated=outcome.updated,
    )
