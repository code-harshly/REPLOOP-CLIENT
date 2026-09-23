# REPLOOP — ARCHITECTURE SPECIFICATION

## Overview
Reploop is an offline-first fitness and nutrition tracking platform engineered for high-performance lifters. The local database on the client is the single source of truth for all UI interactions. Network operations occur asynchronously in the background.

```
+-------------------------------------------------------------+
|                      Client Device                          |
|                                                             |
|  [ User Interface (React 19 / React Native) ]               |
|                         |                                   |
|                         v                                   |
|  [ Local DB (SQLite / IndexedDB) ] <---- Single Source of   |
|         |                                Truth              |
|         v                                                   |
|  [ Outbox Queue (Mutations) ]                               |
|         |                                                   |
|         v                                                   |
|  [ Sync Engine (Exponential Backoff + Jitter) ]              |
+---------|---------------------------------------------------+
          | HTTPS POST /v1/sync/push & GET /v1/sync/pull
          v
+-------------------------------------------------------------+
|                       Backend API                           |
|                                                             |
|  [ Reverse Proxy / Load Balancer ]                          |
|         |                                                   |
|         v                                                   |
|  [ Express.js REST API (/v1) ]                              |
|         |                                                   |
|         +---> [ Idempotency Ledger (Processed Mutation IDs) ]|
|         +---> [ Monotonic Sequence Counter ]                |
|         +---> [ PostgreSQL / Database Persistence ]         |
|         +---> [ Redis Cache (USDA Foods, Rate Limits) ]     |
+-------------------------------------------------------------+
```

## Core Principles
1. **Local-First Speed:** Every read and write targets the local device database first. The UI never waits on an HTTP response to log a set, start a timer, or record a meal.
2. **Strict Monochrome Design System:** No color hues. Information is conveyed purely via layout, typography weight, stroke thickness, and tabular numeric figures.
3. **Deterministic Derived Computations:** Personal records (PRs), top compound lifts, and calorie targets are calculated using mathematical formulas (Epley, Mifflin-St Jeor), without denormalized cache drift.
