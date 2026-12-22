import type { HttpContext } from '@adonisjs/core/http'
import type { SpanContext } from '@opentelemetry/api'

// Router middleware runs inside the server middleware. Keep its span and
// failure category available until the underlying HTTP response finishes.
export const requestLogs = new WeakMap<
  HttpContext,
  {
    span?: SpanContext
    errorKind?: 'application' | 'database'
  }
>()
