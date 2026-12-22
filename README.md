<div align="center">

# AdonisJS Template Monolith

**Production-ready AdonisJS API monolith with Lucid, PostgreSQL, Redis, health
checks, metrics, and a sample tasks module**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/Node-24+-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![pnpm](https://img.shields.io/badge/pnpm-11+-F69220?logo=pnpm&logoColor=white)](https://pnpm.io)
[![AdonisJS](https://img.shields.io/badge/AdonisJS-7-5A45FF)](https://adonisjs.com)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-18+-4169E1?logo=postgresql&logoColor=white)](https://postgresql.org)

Part of the [@teo-garcia/templates](https://github.com/teo-garcia/templates)
ecosystem

</div>

---

## Features

| Category          | Technologies                                                         |
| ----------------- | -------------------------------------------------------------------- |
| **Framework**     | AdonisJS 7 with TypeScript-first bootstrapping                       |
| **Database**      | Lucid ORM with PostgreSQL migrations                                 |
| **Cache**         | Redis connectivity and readiness checks                              |
| **Observability** | Health endpoints, lightweight Prometheus metrics, structured logging |
| **Validation**    | Vine validators for request payloads                                 |
| **Testing**       | Japa functional test suite with Adonis test utils                    |
| **Code Quality**  | ESLint, Prettier, Husky, commitlint                                  |
| **DevOps**        | Docker, Docker Compose, Renovate                                     |

---

## Requirements

- Node.js 24+
- pnpm 11+
- Docker and Docker Compose
- PostgreSQL
- Redis

---

## Quick Start

```bash
pnpm install
cp .env.example .env
cp .env.test.example .env.test
node ace generate:key
docker compose up -d db redis
pnpm db:migrate
pnpm dev
```

The app starts on `http://localhost:3333` and the sample API lives under
`/api/v1`.

---

Run `make help` to list the available shortcuts for the pnpm scripts.

---

## Scripts

| Command                | Description                            |
| ---------------------- | -------------------------------------- |
| `pnpm dev`             | Start the Adonis dev server with HMR   |
| `pnpm build`           | Create a standalone production build   |
| `pnpm check`           | Run lint, typecheck, format, and tests |
| `pnpm docs:generate`   | Generate static OpenAPI artifacts      |
| `pnpm start`           | Run the TypeScript server entrypoint   |
| `pnpm start:prod`      | Run the compiled production server     |
| `pnpm test`            | Run all Japa suites                    |
| `pnpm test:functional` | Run the functional API suite           |
| `pnpm coverage`        | Run all suites; coverage of `app/`     |
| `pnpm lint:es`         | Lint and fix with ESLint               |
| `pnpm lint:ts`         | TypeScript type checking               |
| `pnpm format`          | Format with Prettier                   |
| `pnpm db:migrate`      | Run pending Lucid migrations locally   |
| `pnpm db:deploy`       | Apply migrations in production         |
| `pnpm db:rollback`     | Roll back the latest migration batch   |
| `pnpm db:reset`        | Refresh the schema from scratch        |
| `pnpm db:seed`         | Seed deterministic sample data         |
| `pnpm db:status`       | Show migration status                  |

---

## Migration Safety

Run Lucid migrations as a pre-deploy step with `pnpm db:deploy` before the new
application version starts. Do not run migrations from application startup,
request handlers, seed scripts, or tests that point at a shared database. The
production command explicitly supplies Lucid's `--force` flag; `db:migrate`
keeps the production safeguard for development use.

Production migrations must be backward-compatible with the currently running
version. Use expand-contract changes: add nullable columns, new tables, and new
indexes before code depends on them; backfill explicitly when needed; deploy
code that stops reading the old shape; then remove or narrow schema in a later
release.

`pnpm db:deploy` is safe to re-run when there are no pending migrations.
Production rollback is a database backup restore plus compatible code, or a
forward-fix migration. `pnpm db:rollback` is available for local development and
carefully controlled recovery, but it is not the default production rollback
strategy. `pnpm db:reset` is local/test-only.

Avoid destructive one-step migrations, renaming columns without a compatibility
window, adding non-null columns without defaults/backfills, and combining schema
contraction with the first code release that stops using the old shape.

---

## Health and Observability

The development and production start commands register OpenTelemetry's ESM
loader before loading the application. Use these commands (or the equivalent
container entrypoint) so instrumentation can patch imported modules.

With `LOG_LEVEL=info`, a `request` event records the selected `request_id`,
method, route pattern, status, and numeric `duration_ms`. Production uses JSON.
Unmatched URLs use `unmatched`. An unfinished connection records 499, which does
not tell you whether a write committed. Check the task before retrying.

| Endpoint            | Description                                   |
| ------------------- | --------------------------------------------- |
| `GET /health/live`  | Liveness probe                                |
| `GET /health/ready` | Readiness probe (checks PostgreSQL + Redis)   |
| `GET /health`       | Full health report with runtime diagnostics   |
| `GET /metrics`      | Prometheus-style request counters and timings |

---

## Environment Variables

| Variable           | Description                           | Default                 |
| ------------------ | ------------------------------------- | ----------------------- |
| `HOST`             | HTTP host                             | `localhost`             |
| `PORT`             | Application port                      | `3333`                  |
| `HTTP_PORT`        | Nginx host port in production compose | `8080`                  |
| `APP_KEY`          | App encryption key                    | Required                |
| `API_PREFIX`       | Versioned API route prefix            | `/api/v1`               |
| `DB_HOST`          | PostgreSQL host                       | `localhost`             |
| `DB_PORT`          | PostgreSQL port                       | `5432`                  |
| `DB_DATABASE`      | PostgreSQL database                   | `adonis_monolith`       |
| `REDIS_HOST`       | Redis host                            | `localhost`             |
| `REDIS_PORT`       | Redis port                            | `6379`                  |
| `CORS_ORIGIN`      | Allowed frontend origin               | `http://localhost:3000` |
| `METRICS_ENABLED`  | Enable the metrics endpoint           | `true`                  |
| `TRUST_PROXY_HOPS` | Trusted proxies in front of the app   | `0`                     |

See `.env.example` and `.env.test.example` for the full set.

### Rate Limiting and Proxies

Requests are limited per client address (`THROTTLE_LIMIT` per `THROTTLE_TTL`
seconds) and answer `429` with `Retry-After` and `X-RateLimit-*` headers.
`TRUST_PROXY_HOPS` is the only control for `X-Forwarded-For`: `0` keys on the
socket peer and ignores the header; `N` uses the Nth entry from the right (`1`
is the entry the bundled nginx appended). Production compose sets it to `1`.

### Errors and Outages

Every error uses the error envelope: `422` for invalid input (including unknown
fields and query parameters), `400` for malformed JSON, `404` for unknown routes
and task ids. A `422` has `error: "ValidationError"` and `errors`, a map from
each field (or query parameter; a dotted path for nested fields; `body` when the
body is not an object) to its messages. Task ids are UUID strings; anything that
is not a UUID is a `404`. Task `PATCH` leaves omitted fields unchanged and
`"description": null` clears it. Unexpected errors answer a generic `500`;
details go to the logs only.

When Redis is down, rate limiting is skipped (with a logged warning) and the API
keeps working; `/health/ready` answers `503`. When PostgreSQL is down, readiness
and requests fail within seconds, and both recover by themselves.

### Environment Promotion

Use `.env.example` as the complete variable inventory, then review values before
promoting beyond local development:

- Set `NODE_ENV=production`, `HOST=0.0.0.0`, `LOG_LEVEL=info`, and
  `DB_DEBUG=false`.
- Replace `APP_KEY`, local Postgres, Redis, and pgAdmin defaults; pgAdmin is
  local-only.
- Set `CORS_ORIGIN` to the deployed frontend origin. Do not use wildcards.
- Production schema changes go through `pnpm db:deploy`.
- Use `docker-compose.prod.yml` for a production-like local smoke test:
  `docker compose -f docker-compose.yml -f docker-compose.prod.yml up --build`.
  Nginx is the public entry point on `HTTP_PORT`; the app, Postgres, and Redis
  ports are internal to the Compose network.

### Container Releases

Pushing a `vX.Y.Z` tag verifies the production image, then publishes semver tags
to `ghcr.io/<owner>/<repository>` with an SBOM and provenance attestation. Run
`pnpm db:deploy` as a separate pre-deploy step. Roll back application code by
deploying a prior immutable image digest; keep database changes compatible with
both versions.

---

## Project Structure

| Path                   | Purpose                                              |
| ---------------------- | ---------------------------------------------------- |
| `app/controllers/`     | HTTP controllers for health, metrics, and tasks      |
| `app/services/`        | Business logic and readiness/metrics services        |
| `app/models/`          | Lucid models                                         |
| `app/validators/`      | Vine request validators                              |
| `config/`              | Adonis app, database, redis, logger, and CORS config |
| `start/`               | Route and kernel bootstrap                           |
| `database/migrations/` | Lucid migrations                                     |
| `tests/functional/`    | Japa API regression coverage                         |
| `docker/`              | Development and production container files           |

---

## Related Templates

| Template                    | Description            |
| --------------------------- | ---------------------- |
| `nest-template-monolith`    | NestJS backend         |
| `fastapi-template-monolith` | FastAPI backend        |
| `django-template-monolith`  | Django backend         |
| `next-template-fullstack`   | Next.js full-stack app |

---

## Notes

- This template is aligned with current AdonisJS app bootstrapping and Ace/Lucid
  commands, while keeping the repo’s existing monolith conventions for Docker,
  health checks, metrics, and sample domain structure.

---

## License

MIT

---

<div align="center">
  <sub>Built by <a href="https://github.com/teo-garcia">teo-garcia</a></sub>
</div>
