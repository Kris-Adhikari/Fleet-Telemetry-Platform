from dataclasses import dataclass
from typing import Literal

from .models import AlertSeverity

Direction = Literal["above", "below"]
Health = Literal["normal", "warning", "critical"]


@dataclass(frozen=True)
class Rule:
    metric: str
    label: str
    unit: str
    direction: Direction
    warning: float
    critical: float
    hysteresis: float

    def _past(self, value: float, limit: float) -> bool:
        return value > limit if self.direction == "above" else value < limit

    def evaluate(self, value: float) -> "Breach | None":
        if self._past(value, self.critical):
            return Breach(self, value, AlertSeverity.CRITICAL, self.critical)
        if self._past(value, self.warning):
            return Breach(self, value, AlertSeverity.WARNING, self.warning)
        return None

    def recovered(self, value: float) -> bool:
        if self.direction == "above":
            return value <= self.warning - self.hysteresis
        return value >= self.warning + self.hysteresis


@dataclass(frozen=True)
class Breach:
    rule: Rule
    value: float
    severity: AlertSeverity
    threshold: float

    @property
    def message(self) -> str:
        comparator = "above" if self.rule.direction == "above" else "below"
        return (
            f"{self.rule.label} {self.value:.1f}{self.rule.unit} is {comparator} "
            f"{self.severity.value.lower()} threshold {self.threshold:g}{self.rule.unit}"
        )


RULES: tuple[Rule, ...] = (
    Rule("engine_temp", "Engine temperature", "°C", "above", warning=105, critical=110, hysteresis=2),
    Rule("speed", "Speed", "km/h", "above", warning=160, critical=200, hysteresis=5),
    Rule("battery_voltage", "Battery voltage", "V", "below", warning=11.8, critical=11.0, hysteresis=0.2),
    Rule("tire_pressure", "Tire pressure", "PSI", "below", warning=30, critical=28, hysteresis=1),
    Rule("fuel_level", "Fuel level", "%", "below", warning=10, critical=5, hysteresis=2),
)

RULES_BY_METRIC: dict[str, Rule] = {r.metric: r for r in RULES}


def evaluate_reading(values: dict[str, float]) -> dict[str, Breach]:
    breaches: dict[str, Breach] = {}
    for rule in RULES:
        value = values.get(rule.metric)
        if value is None:
            continue
        breach = rule.evaluate(value)
        if breach:
            breaches[rule.metric] = breach
    return breaches


def health_from_breaches(breaches: dict[str, Breach]) -> Health:
    if any(b.severity == AlertSeverity.CRITICAL for b in breaches.values()):
        return "critical"
    if breaches:
        return "warning"
    return "normal"


def health_of(values: dict[str, float]) -> Health:
    return health_from_breaches(evaluate_reading(values))


_HEALTH_RANK = {"normal": 0, "warning": 1, "critical": 2}


def worst_health(*healths: Health) -> Health:
    return max(healths, key=_HEALTH_RANK.__getitem__, default="normal")


def health_from_severities(severities) -> Health:
    severities = list(severities)
    if AlertSeverity.CRITICAL in severities:
        return "critical"
    return "warning" if severities else "normal"
