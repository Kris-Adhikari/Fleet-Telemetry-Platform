from datetime import UTC, datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from .models import Alert, AlertSeverity, AlertStatus, TelemetryReading, Vehicle, VehicleStatus

Health = Literal["normal", "warning", "critical"]


class TelemetryIn(BaseModel):
    vehicle_id: str = Field(pattern=r"^[A-Za-z0-9_-]{1,32}$")
    timestamp: datetime
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    speed: float = Field(ge=0, le=500)
    engine_temp: float = Field(ge=-60, le=250)
    battery_voltage: float = Field(ge=0, le=60)
    fuel_level: float = Field(ge=0, le=100)
    tire_pressure: float = Field(ge=0, le=150)

    @field_validator("timestamp")
    @classmethod
    def _assume_utc(cls, v: datetime) -> datetime:
        return v.replace(tzinfo=UTC) if v.tzinfo is None else v.astimezone(UTC)

    def metric_values(self) -> dict[str, float]:
        return {
            "speed": self.speed,
            "engine_temp": self.engine_temp,
            "battery_voltage": self.battery_voltage,
            "fuel_level": self.fuel_level,
            "tire_pressure": self.tire_pressure,
        }


class TelemetryOut(BaseModel):
    id: int
    vehicle_id: str
    timestamp: datetime
    latitude: float
    longitude: float
    speed: float
    engine_temp: float
    battery_voltage: float
    fuel_level: float
    tire_pressure: float

    @classmethod
    def build(cls, r: TelemetryReading, vehicle_code: str) -> "TelemetryOut":
        return cls(
            id=r.id,
            vehicle_id=vehicle_code,
            timestamp=r.timestamp,
            latitude=r.latitude,
            longitude=r.longitude,
            speed=r.speed,
            engine_temp=r.engine_temp,
            battery_voltage=r.battery_voltage,
            fuel_level=r.fuel_level,
            tire_pressure=r.tire_pressure,
        )


class AlertOut(BaseModel):
    id: int
    vehicle_id: str
    vehicle_name: str
    metric_name: str
    value: float
    threshold: float
    severity: AlertSeverity
    status: AlertStatus
    message: str
    created_at: datetime
    updated_at: datetime
    acknowledged_at: datetime | None
    acknowledged_by: str | None
    resolved_at: datetime | None

    @classmethod
    def build(cls, a: Alert) -> "AlertOut":
        return cls(
            id=a.id,
            vehicle_id=a.vehicle.vehicle_id,
            vehicle_name=a.vehicle.name,
            metric_name=a.metric_name,
            value=a.value,
            threshold=a.threshold,
            severity=a.severity,
            status=a.status,
            message=a.message,
            created_at=a.created_at,
            updated_at=a.updated_at,
            acknowledged_at=a.acknowledged_at,
            acknowledged_by=a.acknowledged_by,
            resolved_at=a.resolved_at,
        )


class VehicleSnapshot(BaseModel):
    id: int
    vehicle_id: str
    name: str
    status: VehicleStatus
    created_at: datetime
    last_seen_at: datetime | None
    health: Health
    latest: TelemetryOut | None


class VehicleDetail(VehicleSnapshot):
    recent_readings: list[TelemetryOut]
    open_alerts: list[AlertOut]


class TelemetryIngestResult(BaseModel):
    reading_id: int
    health: Health
    alerts_created: list[AlertOut]
    alerts_updated: list[AlertOut]


class AcknowledgeIn(BaseModel):
    acknowledged_by: str = Field(default="operator", min_length=1, max_length=120)


class FleetStats(BaseModel):
    total_vehicles: int
    active_vehicles: int
    inactive_vehicles: int
    active_alerts: int
    critical_alerts: int
    warning_alerts: int
    acknowledged_alerts: int
    average_speed: float | None
    vehicles_with_anomalies: int
    readings_last_minute: int


class ThresholdOut(BaseModel):
    metric: str
    label: str
    unit: str
    direction: Literal["above", "below"]
    warning: float
    critical: float


class LiveTelemetryEvent(BaseModel):
    vehicle_id: str
    name: str
    status: VehicleStatus
    last_seen_at: datetime | None
    health: Health
    reading: TelemetryOut


def vehicle_snapshot(v: Vehicle, latest: TelemetryReading | None, health: Health) -> VehicleSnapshot:
    return VehicleSnapshot(
        id=v.id,
        vehicle_id=v.vehicle_id,
        name=v.name,
        status=v.status,
        created_at=v.created_at,
        last_seen_at=v.last_seen_at,
        health=health,
        latest=TelemetryOut.build(latest, v.vehicle_id) if latest else None,
    )
