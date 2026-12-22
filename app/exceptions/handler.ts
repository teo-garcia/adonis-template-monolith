import { Exception } from '@adonisjs/core/exceptions'
import { ExceptionHandler, HttpContext } from '@adonisjs/core/http'
import app from '@adonisjs/core/services/app'
import { errors as vineErrors } from '@vinejs/vine'

import { requestLogs } from '#services/request_log'

const requestIdMeta = (ctx: HttpContext) => {
  const requestId = ctx.request.id()
  return requestId ? { requestId } : undefined
}

const errorBody = (
  ctx: HttpContext,
  statusCode: number,
  message: string,
  error: string,
  errors?: unknown
) => ({
  success: false,
  statusCode,
  timestamp: new Date().toISOString(),
  path: ctx.request.url(),
  method: ctx.request.method(),
  message,
  error,
  ...(errors === undefined ? {} : { errors }),
  meta: requestIdMeta(ctx),
})

/**
 * VineJS reports a list of failures; clients get a map from field to messages.
 * Failures that name no field (a body that is not an object) go under `body`.
 */
const fieldErrors = (messages: unknown) => {
  const errors: Record<string, string[]> = {}

  for (const item of Array.isArray(messages) ? messages : []) {
    const { field, message } = item as { field?: string; message?: string }
    const key = field && field !== '*' ? field : 'body'
    ;(errors[key] ??= []).push(String(message))
  }

  return errors
}

const httpStatus = (error: unknown) => {
  const status =
    typeof error === 'object' && error !== null && 'status' in error
      ? error.status
      : undefined

  return typeof status === 'number' && status >= 400 && status < 500
    ? status
    : 500
}

export default class Handler extends ExceptionHandler {
  protected debug = !app.inProduction

  protected renderStatusPages = false

  // The response listener owns the only error log. The default reporter
  // would also print the exception, which can contain SQL or client input.
  async report(error: unknown, ctx: HttpContext) {
    const state = requestLogs.get(ctx)
    if (state) {
      state.errorKind =
        error instanceof Error && 'severity' in error && 'code' in error
          ? 'database'
          : 'application'
    }
  }

  async handle(error: unknown, ctx: HttpContext) {
    if (error instanceof vineErrors.E_VALIDATION_ERROR) {
      return ctx.response
        .status(422)
        .send(
          errorBody(
            ctx,
            422,
            'Validation failed',
            'ValidationError',
            fieldErrors(error.messages)
          )
        )
    }

    const status = httpStatus(error)

    // Client errors (malformed JSON, oversized bodies, unknown routes, ...)
    // keep their own status and message. Everything else is an unexpected
    // failure. Only its category reaches the log.
    if (status < 500 && error instanceof Error) {
      const code = error instanceof Exception ? error.code : undefined
      return ctx.response
        .status(status)
        .send(errorBody(ctx, status, error.message, code ?? error.name))
    }

    return ctx.response
      .status(status)
      .send(
        errorBody(ctx, status, 'Internal server error', 'InternalServerError')
      )
  }
}
