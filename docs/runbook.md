# REPLOOP — OPERATIONAL RUNBOOK

## 1. Health Endpoints
- `GET /v1/health/live`: Liveness probe for Kubernetes / Cloud Run / ECS. Returns `200 OK` if the process is responsive.
- `GET /v1/health/ready`: Readiness probe. Validates database pool availability and memory footprint.

## 2. Key Metrics & Alerts
- **Sync Push Latency:** Alert if p95 > 500ms over a 5-minute window.
- **Sync Conflict Rate:** Alert if rejection or unresolvable conflict rate > 1%.
- **Redis Cache Hit Ratio:** Target > 85% for USDA food queries and exercise library downloads.

## 3. Disaster Recovery & Backups
- Automated hourly PostgreSQL WAL archiving and daily full snapshots.
- Restoration drill: verify database restoration from cold backup to staging instance quarterly.
