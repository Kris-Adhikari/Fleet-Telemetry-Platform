import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from .config import get_settings
from .db import SessionLocal, engine
from .routers import alerts, stats, telemetry, vehicles
from .seed import seed_vehicles
from .tasks import start_background_tasks
from .ws import manager

settings = get_settings()
logging.basicConfig(
    level=settings.log_level.upper(),
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
log = logging.getLogger("fleet")


@asynccontextmanager
async def lifespan(_: FastAPI):
    await seed_vehicles(settings.seed_vehicle_count)
    background = start_background_tasks()
    log.info("fleet telemetry API ready")
    try:
        yield
    finally:
        for task in background:
            task.cancel()
        await asyncio.gather(*background, return_exceptions=True)
        await engine.dispose()


app = FastAPI(
    title="Fleet Telemetry API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(telemetry.router)
app.include_router(vehicles.router)
app.include_router(alerts.router)
app.include_router(stats.router)


@app.get("/health", tags=["meta"])
async def health() -> dict:
    async with SessionLocal() as session:
        await session.execute(text("SELECT 1"))
    return {"status": "ok", "websocket_clients": manager.client_count}


@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket) -> None:
    await manager.serve(ws)
