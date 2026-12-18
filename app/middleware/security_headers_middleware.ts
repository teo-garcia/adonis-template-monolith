import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

const API_CSP = "default-src 'none'; frame-ancestors 'none'"

// Swagger UI needs its own scripts, styles and inline bootstrap code.
const DOCS_CSP =
  "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; img-src 'self' data: https:; connect-src 'self'; frame-ancestors 'none'"

const isDocsPath = (path: string) =>
  path === '/docs' || path.startsWith('/docs/')

export default class SecurityHeadersMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    ctx.response.safeHeader(
      'referrer-policy',
      'strict-origin-when-cross-origin'
    )
    ctx.response.safeHeader('x-content-type-options', 'nosniff')
    ctx.response.safeHeader(
      'content-security-policy',
      isDocsPath(ctx.request.url()) ? DOCS_CSP : API_CSP
    )
    ctx.response.safeHeader('x-frame-options', 'DENY')
    ctx.response.safeHeader('x-permitted-cross-domain-policies', 'none')
    ctx.response.safeHeader(
      'permissions-policy',
      'camera=(), geolocation=(), microphone=()'
    )

    return next()
  }
}
