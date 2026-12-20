# Real-Time Fleet Telemetry Platform

A simulated vehicle fleet streams live telemetry to a FastAPI backend, which stores it, flags anomalies and pushes live updates to a React dashboard.

```mermaid
flowchart LR
    Simulator -- HTTP --> API[FastAPI]
    API --> DB[(PostgreSQL)]
    API -- WebSocket --> Dashboard
```

## Run

```bash
docker compose up --build
```

- Dashboard: http://localhost:3000
- API docs: http://localhost:8000/docs
- Postgres: `localhost:5433` (user, password and database are all `fleet`)

Stop with `docker compose down`. Add `-v` to also delete the data.

## Structure

```
client/      React, TypeScript, Vite, Tailwind, Recharts
server/      FastAPI, SQLAlchemy, Alembic, PostgreSQL
simulator/   Python telemetry generator
```

## API

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/telemetry/ingest` | Send a reading |
| `GET` | `/vehicles` | All vehicles with their latest reading |
| `GET` | `/vehicles/{id}` | One vehicle |
| `GET` | `/vehicles/{id}/history?minutes=30` | Telemetry history |
| `GET` | `/alerts` | Alerts, filterable by `severity`, `status` and `vehicle_id` |
| `PATCH` | `/alerts/{id}/acknowledge` | Acknowledge an alert |
| `GET` | `/stats` | Fleet stats |
| `WS` | `/ws` | Live updates |

## Alerts

| Metric | Warning | Critical |
|---|---|---|
| Engine temperature | > 105 °C | > 110 °C |
| Speed | > 160 km/h | > 200 km/h |
| Battery voltage | < 11.8 V | < 11.0 V |
| Tire pressure | < 30 PSI | < 28 PSI |
| Fuel level | < 10 % | < 5 % |

An alert resolves itself when the value returns to normal.

## Configuration

Settings are optional. To change them, copy `.env.example` to `.env` and edit it.
