# AdonisJS monolith

Started from
[`adonis-template-monolith`](https://github.com/teo-garcia/adonis-template-monolith).
Setup, commands, and settings are in the README.

The tasks module is the worked example: the tasks controller, service,
validators, and model under `app/`, with `tests/functional/tasks.spec.ts`. Copy
its shape for a new module, and delete it once the project has its own.

## Done means

- `pnpm check` passes.
- The tests need their own PostgreSQL and Redis. The example settings use
  `localhost:5432` and `6379`; when another project owns those ports, pass
  different addresses instead of sharing its database.

## API contract

Clients, and the types generated from `/openapi.json`, depend on these:

- Success and error envelopes. A `422` has `error: "ValidationError"` and
  `errors`, a map from each field to an array of messages.
- camelCase fields, string ids, unknown fields rejected, errors without SQL or
  stack traces.
- Every new endpoint is documented exactly: required and nullable fields, enums,
  and the error responses it can return.

CI runs the shared suite against the production build, including PostgreSQL and
Redis outages. It exercises `/api/v1/tasks`, so remove the "Shared backend
conformance" step when you delete the tasks module.

## Data

- Applied migrations are permanent: change the schema with a new one. Migrations
  run as their own step (`make db-deploy`), never at application startup.

## Gotchas

- VineJS drops unknown properties silently. Reject them explicitly, as the tasks
  controller does.
- Imports use the `#` aliases from `package.json`.
- Redis is optional at runtime. Code that uses it must keep the request working
  when it is down.
- VineJS reads a blank or null optional field as missing. When a field cannot be
  cleared, reject that case yourself, as the update action does for `title`.
- `adonis-autoswagger` only finds the routes. Request and response types are
  written in `app/services/openapi_schema_service.ts`; add every new endpoint.
