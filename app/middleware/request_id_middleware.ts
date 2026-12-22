import { randomUUID } from 'node:crypto'

import type { HttpContext } from '@adonisjs/core/http'
import logger from '@adonisjs/core/services/logger'
import type { NextFn } from '@adonisjs/core/types/http'

const VALID_REQUEST_ID = /^[\w.-]{1,128}$/

/**
 * Keeps an incoming x-request-id only when it is short and made of safe
 * characters; anything else is replaced so it never reaches logs or headers.
 */
export default class RequestIdMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    const incoming = ctx.request.header('x-request-id')

    if (typeof incoming !== 'string' || !VALID_REQUEST_ID.test(incoming)) {
      ctx.request.headers()['x-request-id'] = randomUUID()
      // Adonis creates the child logger before validating the incoming ID.
      ctx.logger = logger.child({ request_id: ctx.request.id() })
    }

    ctx.response.safeHeader('x-request-id', ctx.request.id() ?? '')
    return next()
  }
}
