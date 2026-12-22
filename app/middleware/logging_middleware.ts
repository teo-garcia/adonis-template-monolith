import type { HttpContext } from '@adonisjs/core/http'
import logger from '@adonisjs/core/services/logger'
import type { NextFn } from '@adonisjs/core/types/http'
import { trace } from '@opentelemetry/api'

import { requestLogs } from '#services/request_log'

export default class LoggingMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    const startedAt = process.hrtime.bigint()
    const response = ctx.response.response
    requestLogs.set(ctx, { span: trace.getActiveSpan()?.spanContext() })

    const complete = (status: number) => {
      const state = requestLogs.get(ctx)
      if (!state) return
      requestLogs.delete(ctx)

      const span = state.span
      const fields = {
        duration_ms: Number(process.hrtime.bigint() - startedAt) / 1_000_000,
        method: ctx.request.method(),
        route: ctx.route?.pattern ?? 'unmatched',
        request_id: ctx.request.id(),
        status,
        ...(span &&
          trace.isSpanContextValid(span) && {
            span_id: span.spanId,
            trace_id: span.traceId,
          }),
      }
      if (status >= 500) {
        logger.error(
          { ...fields, error_kind: state.errorKind ?? 'application' },
          'request'
        )
      } else if (status === 499) {
        logger.warn({ ...fields, error_kind: 'client_disconnect' }, 'request')
      } else if (status >= 400) {
        logger.warn(fields, 'request')
      } else {
        logger.info(fields, 'request')
      }
    }

    response.once('finish', () => complete(response.statusCode))
    response.once('close', () =>
      complete(response.writableFinished ? response.statusCode : 499)
    )
    return next()
  }
}
