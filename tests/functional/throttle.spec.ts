import { mock } from 'node:test'

import logger from '@adonisjs/core/services/logger'
import limiter from '@adonisjs/limiter/services/main'
import { test } from '@japa/runner'

import { throttleConfig } from '#config/limiter'

const API_PREFIX = '/api/v1'

test.group('Rate limiting', (group) => {
  group.each.setup(() => limiter.clear())

  test('sets rate limit headers on API routes', async ({ client }) => {
    const response = await client.get(`${API_PREFIX}/tasks`)

    response.assertStatus(200)
    response.assertHeader('x-ratelimit-limit', String(throttleConfig.requests))
    response.assertHeader('x-ratelimit-reset')

    const remaining = Number(response.header('x-ratelimit-remaining'))
    const reset = Number(response.header('x-ratelimit-reset'))
    if (!Number.isInteger(remaining) || remaining >= throttleConfig.requests) {
      throw new Error(
        `Expected x-ratelimit-remaining below the limit, got "${remaining}"`
      )
    }
    if (!Number.isInteger(reset) || reset <= Math.floor(Date.now() / 1000)) {
      throw new Error(`Expected a future x-ratelimit-reset, got "${reset}"`)
    }
  })

  test('decrements the remaining budget across requests', async ({
    client,
  }) => {
    const first = await client.get(`${API_PREFIX}/tasks`)
    const second = await client.get(`${API_PREFIX}/tasks`)

    const firstRemaining = Number(first.header('x-ratelimit-remaining'))
    const secondRemaining = Number(second.header('x-ratelimit-remaining'))

    if (secondRemaining !== firstRemaining - 1) {
      throw new Error(
        `Expected the budget to decrement, got ${firstRemaining} then ${secondRemaining}`
      )
    }
  })

  test('answers with 429 and the error envelope once exhausted', async ({
    client,
  }) => {
    for (let attempt = 0; attempt < throttleConfig.requests; attempt += 1) {
      await client.get(`${API_PREFIX}/tasks`)
    }

    const warn = mock.method(logger, 'warn', () => {})
    const response = await client
      .get(`${API_PREFIX}/tasks`)
      .finally(() => warn.mock.restore())
    const requests = warn.mock.calls.filter(
      (call) => call.arguments[1] === 'request'
    )
    const fields = requests[0]?.arguments[0] as unknown as
      Record<string, unknown> | undefined
    if (
      requests.length !== 1 ||
      fields?.status !== 429 ||
      fields.request_id !== response.header('x-request-id')
    ) {
      throw new Error('Expected one correlated 429 warning')
    }

    response.assertStatus(429)
    response.assertHeader('x-ratelimit-remaining', '0')
    response.assertHeader('x-ratelimit-reset')
    response.assertBodyContains({
      success: false,
      statusCode: 429,
      error: 'TooManyRequests',
      message: 'Too many requests',
    })

    if (!response.header('retry-after')) {
      throw new Error('Expected a Retry-After header on a throttled response')
    }
  })

  test('never throttles probes, metrics or docs', async ({ client }) => {
    for (const path of [
      '/',
      '/health',
      '/health/live',
      '/health/ready',
      '/metrics',
      '/openapi.json',
    ]) {
      const response = await client.get(path)

      if (response.header('x-ratelimit-limit') !== undefined) {
        throw new Error(`Expected "${path}" to be exempt from rate limiting`)
      }
    }
  })
})
