from __future__ import annotations

import asyncio
import logging
import math
import os
import random
import signal
from dataclasses import dataclass, field
from datetime import UTC, datetime

import httpx

log = logging.getLogger("simulator")


def env_float(name: str, default: float) -> float:
    return float(os.getenv(name, default))


def env_int(name: str, default: int) -> int:
    return int(os.getenv(name, default))


API_URL = os.getenv("SIMULATOR_API_URL", "http://localhost:8000").rstrip("/")
VEHICLE_COUNT = max(1, env_int("SIMULATOR_VEHICLE_COUNT", 30))
MIN_INTERVAL = env_float("SIMULATOR_MIN_INTERVAL", 1.0)
MAX_INTERVAL = max(MIN_INTERVAL, env_float("SIMULATOR_MAX_INTERVAL", 2.0))
ANOMALY_PROBABILITY = env_float("SIMULATOR_ANOMALY_PROBABILITY", 0.004)
OFFLINE_PROBABILITY = env_float("SIMULATOR_OFFLINE_PROBABILITY", 0.0004)
CENTER_LAT = env_float("SIMULATOR_CENTER_LAT", 37.7749)
CENTER_LON = env_float("SIMULATOR_CENTER_LON", -122.4194)
RADIUS_KM = env_float("SIMULATOR_RADIUS_KM", 25.0)

KM_PER_DEG_LAT = 111.32


def clamp(value: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, value))


def approach(current: float, target: float, rate: float) -> float:
    return current + (target - current) * rate


@dataclass
class Episode:
    metric: str
    target: float
    ticks: int
    rate: float


def random_episode() -> Episode:
    kind = random.choice(["engine_temp", "speed", "battery_voltage", "tire_pressure"])
    critical = random.random() < 0.55
    if kind == "engine_temp":
        target = random.uniform(112, 124) if critical else random.uniform(106, 109)
        return Episode(kind, target, random.randint(8, 22), 0.25)
    if kind == "speed":
        target = random.uniform(205, 235) if critical else random.uniform(165, 195)
        return Episode(kind, target, random.randint(5, 14), 0.35)
    if kind == "battery_voltage":
        target = random.uniform(10.1, 10.8) if critical else random.uniform(11.2, 11.7)
        return Episode(kind, target, random.randint(8, 20), 0.3)
    target = random.uniform(22, 27) if critical else random.uniform(28.4, 29.6)
    return Episode(kind, target, random.randint(10, 24), 0.2)


@dataclass
class Vehicle:
    vehicle_id: str
    lat: float
    lon: float
    heading: float = field(default_factory=lambda: random.uniform(0, 360))
    speed: float = field(default_factory=lambda: random.uniform(30, 90))
    cruise: float = field(default_factory=lambda: random.uniform(45, 110))
    engine_temp: float = field(default_factory=lambda: random.uniform(82, 92))
    battery_voltage: float = field(default_factory=lambda: random.uniform(13.6, 14.2))
    fuel_level: float = field(default_factory=lambda: random.uniform(25, 100))
    refuel_at: float = field(default_factory=lambda: random.uniform(6, 18))
    tire_pressure: float = field(default_factory=lambda: random.uniform(32, 35))
    nominal_tire: float = 0.0
    episode: Episode | None = None
    offline_ticks: int = 0

    def __post_init__(self) -> None:
        self.nominal_tire = self.tire_pressure

    def step(self, dt: float) -> None:
        if random.random() < 0.03:
            self.cruise = random.choice([random.uniform(25, 60), random.uniform(60, 120)])

        if self.episode is None and random.random() < ANOMALY_PROBABILITY:
            self.episode = random_episode()
            log.info("%s: anomaly episode %s -> %.1f", self.vehicle_id, self.episode.metric, self.episode.target)

        ep = self.episode
        speed_target = ep.target if ep and ep.metric == "speed" else self.cruise
        self.speed = clamp(approach(self.speed, speed_target, 0.3 if ep and ep.metric == "speed" else 0.12)
                           + random.gauss(0, 2.0), 0, 260)

        temp_target = 84 + self.speed * 0.07 + random.gauss(0, 0.6)
        if ep and ep.metric == "engine_temp":
            self.engine_temp = approach(self.engine_temp, ep.target, ep.rate)
        else:
            self.engine_temp = approach(self.engine_temp, temp_target, 0.08)

        if ep and ep.metric == "battery_voltage":
            self.battery_voltage = approach(self.battery_voltage, ep.target, ep.rate)
        else:
            self.battery_voltage = approach(self.battery_voltage, random.uniform(13.7, 14.3), 0.15)

        if ep and ep.metric == "tire_pressure":
            self.tire_pressure = approach(self.tire_pressure, ep.target, ep.rate)
        else:
            self.tire_pressure = approach(self.tire_pressure, self.nominal_tire, 0.1) + random.gauss(0, 0.05)

        self.fuel_level = max(0.0, self.fuel_level - (0.004 + self.speed * 0.00018) * dt * 5)
        if self.fuel_level <= self.refuel_at:
            self.fuel_level = random.uniform(92, 100)
            self.refuel_at = random.uniform(6, 18)

        self._move(dt)

        if ep:
            ep.ticks -= 1
            if ep.ticks <= 0:
                self.episode = None

    def _move(self, dt: float) -> None:
        self.heading = (self.heading + random.gauss(0, 8)) % 360
        distance_km = self.speed * dt / 3600
        rad = math.radians(self.heading)
        self.lat += distance_km * math.cos(rad) / KM_PER_DEG_LAT
        self.lon += distance_km * math.sin(rad) / (KM_PER_DEG_LAT * math.cos(math.radians(self.lat)))

        dy = (self.lat - CENTER_LAT) * KM_PER_DEG_LAT
        dx = (self.lon - CENTER_LON) * KM_PER_DEG_LAT * math.cos(math.radians(CENTER_LAT))
        if math.hypot(dx, dy) > RADIUS_KM:
            self.heading = (math.degrees(math.atan2(-dx, -dy)) + random.uniform(-30, 30)) % 360

    def payload(self) -> dict:
        return {
            "vehicle_id": self.vehicle_id,
            "timestamp": datetime.now(UTC).isoformat(),
            "latitude": round(self.lat, 6),
            "longitude": round(self.lon, 6),
            "speed": round(self.speed, 1),
            "engine_temp": round(self.engine_temp, 1),
            "battery_voltage": round(self.battery_voltage, 2),
            "fuel_level": round(self.fuel_level, 1),
            "tire_pressure": round(self.tire_pressure, 1),
        }


def spawn_vehicle(n: int) -> Vehicle:
    angle = random.uniform(0, 2 * math.pi)
    r = RADIUS_KM * math.sqrt(random.random()) * 0.8
    lat = CENTER_LAT + r * math.cos(angle) / KM_PER_DEG_LAT
    lon = CENTER_LON + r * math.sin(angle) / (KM_PER_DEG_LAT * math.cos(math.radians(CENTER_LAT)))
    return Vehicle(vehicle_id=f"VH-{n:03d}", lat=lat, lon=lon)


async def wait_for_api(client: httpx.AsyncClient, stop: asyncio.Event) -> None:
    attempt = 0
    while not stop.is_set():
        try:
            r = await client.get(f"{API_URL}/health", timeout=3)
            if r.status_code == 200:
                log.info("API is up at %s", API_URL)
                return
        except httpx.HTTPError:
            pass
        attempt += 1
        if attempt % 5 == 1:
            log.info("waiting for API at %s ...", API_URL)
        await asyncio.sleep(1)


async def run_vehicle(vehicle: Vehicle, client: httpx.AsyncClient, stop: asyncio.Event) -> None:
    await asyncio.sleep(random.uniform(0, MAX_INTERVAL))
    failures = 0
    while not stop.is_set():
        interval = random.uniform(MIN_INTERVAL, MAX_INTERVAL)

        if vehicle.offline_ticks > 0:
            vehicle.offline_ticks -= 1
            if vehicle.offline_ticks == 0:
                log.info("%s back online", vehicle.vehicle_id)
        elif random.random() < OFFLINE_PROBABILITY:
            vehicle.offline_ticks = random.randint(20, 60)
            log.info("%s going offline for ~%d ticks", vehicle.vehicle_id, vehicle.offline_ticks)
        else:
            vehicle.step(interval)
            try:
                r = await client.post(f"{API_URL}/telemetry/ingest", json=vehicle.payload(), timeout=5)
                if r.status_code >= 400:
                    log.warning("%s: ingest rejected %s %s", vehicle.vehicle_id, r.status_code, r.text[:200])
                failures = 0
            except httpx.HTTPError as exc:
                failures += 1
                if failures in (1, 10) or failures % 60 == 0:
                    log.warning("%s: ingest failed (%s), retrying", vehicle.vehicle_id, exc.__class__.__name__)

        try:
            await asyncio.wait_for(stop.wait(), timeout=interval)
        except asyncio.TimeoutError:
            pass


async def main() -> None:
    logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO").upper(), format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    stop = asyncio.Event()
    loop = asyncio.get_running_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            loop.add_signal_handler(sig, stop.set)
        except NotImplementedError:
            pass

    limits = httpx.Limits(max_connections=VEHICLE_COUNT, max_keepalive_connections=VEHICLE_COUNT)
    async with httpx.AsyncClient(limits=limits) as client:
        await wait_for_api(client, stop)
        vehicles = [spawn_vehicle(n) for n in range(1, VEHICLE_COUNT + 1)]
        log.info(
            "streaming %d vehicles every %.1f-%.1fs (anomaly p=%.4f/tick)",
            VEHICLE_COUNT, MIN_INTERVAL, MAX_INTERVAL, ANOMALY_PROBABILITY,
        )
        await asyncio.gather(*(run_vehicle(v, client, stop) for v in vehicles))
    log.info("simulator stopped")


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
