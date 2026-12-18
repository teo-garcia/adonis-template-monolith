import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

import metricsService from '#services/metrics_service'
import env from '#start/env'

export default class MetricsMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    if (!env.get('METRICS_ENABLED')) {
      return next()
    }

    const startedAt = process.hrtime.bigint()
    const method = ctx.request.method()

    ctx.response.response.once('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000

      // Unmatched requests use a constant, never the raw URL: a 404 scan
      // would otherwise create one label set per probed path. The route is
      // read here because it is only known once routing has run.
      metricsService.record({
        durationMs,
        method,
        route: ctx.route?.pattern ?? 'unmatched',
        status: ctx.response.response.statusCode,
      })
    })

    return next()
  }
}
