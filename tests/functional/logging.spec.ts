import { mock } from 'node:test'

import { Logger } from '@adonisjs/core/logger'
import logger from '@adonisjs/core/services/logger'
import server from '@adonisjs/core/services/server'
import { Limiter } from '@adonisjs/limiter'
import limiter from '@adonisjs/limiter/services/main'
import { test } from '@japa/runner'

import tasks from '#services/tasks_service'

test.group('Request logging', (group) => {
  group.each.setup(() => limiter.clear())

  test('uses the final status and selected ID without private data', async ({
    client,
    assert,
  }) => {
    const info = mock.method(logger, 'info', () => {})
    const warn = mock.method(logger, 'warn', () => {})
    const error = mock.method(logger, 'error', () => {})
    const lookup = mock.method(tasks, 'getOrFail', async () => {
      throw Object.assign(new Error('private-database'), {
        code: 'P0001',
        severity: 'ERROR',
      })
    })
    try {
      const responses = await Promise.all([
        client.get('/').header('x-request-id', 'ok'),
        client
          .get('/private-unmatched?private-query')
          .header('x-request-id', 'invalid private'),
        client.post('/api/v1/tasks').json('{"private":'),
        client.post('/api/v1/tasks').json({ title: '', private: true }),
        client
          .get('/api/v1/tasks/00000000-0000-4000-8000-000000000001')
          .header('authorization', 'private')
          .header('x-request-id', 'failed'),
      ])
      const calls: unknown[][] = [info, warn, error].flatMap((log) =>
        log.mock.calls.map((call) => call.arguments)
      )
      assert.notInclude(JSON.stringify(calls), 'private')
      assert.notInclude(
        JSON.stringify(calls),
        '00000000-0000-4000-8000-000000000001'
      )
      const events = calls
        .filter(([, msg]) => msg === 'request')
        .map(([fields]) => fields as Record<string, unknown>)
      assert.lengthOf(events, responses.length)
      assert.lengthOf(info.mock.calls, 1)
      assert.lengthOf(warn.mock.calls, 3)
      assert.lengthOf(error.mock.calls, 1)
      const routes = [
        '/',
        'unmatched',
        '/api/v1/tasks',
        '/api/v1/tasks',
        '/api/v1/tasks/:id',
      ]
      for (const [index, response] of responses.entries()) {
        const id = response.header('x-request-id')
        response.assertStatus([200, 404, 400, 422, 500][index])
        response.assertBodyContains({ meta: { requestId: id } })
        const matching = events.filter((e) => e.request_id === id)
        assert.lengthOf(matching, 1)
        const event = matching[0]
        assert.equal(event.status, response.status())
        assert.equal(event.route, routes[index])
        assert.isNumber(event.duration_ms)
        if (event.status === 500) assert.equal(event.error_kind, 'database')
      }
      responses[0].assertHeader('x-request-id', 'ok')
      responses[4].assertHeader('x-request-id', 'failed')
    } finally {
      lookup.mock.restore()
      info.mock.restore()
      warn.mock.restore()
      error.mock.restore()
    }
  })

  test('records one 499 when a client leaves a pending lookup', async ({
    assert,
  }) => {
    const address = server.getNodeServer()?.address()
    if (!address || typeof address === 'string')
      throw new Error('Missing test server')
    const started = Promise.withResolvers<void>()
    const release = Promise.withResolvers<void>()
    const logged = Promise.withResolvers<void>()
    const warn = mock.method(logger, 'warn', () => logged.resolve())
    const lookup = mock.method(tasks, 'list', async () => {
      started.resolve()
      await release.promise
      return { data: [], meta: { page: 1, pageSize: 1, total: 0 } }
    })
    const controller = new AbortController()
    try {
      const pending = fetch(`http://127.0.0.1:${address.port}/api/v1/tasks`, {
        signal: controller.signal,
        headers: { 'x-request-id': 'slow-get' },
      }).catch(() => undefined)
      await started.promise
      controller.abort()
      await pending
      await logged.promise
      const events = warn.mock.calls.map((call) => call.arguments)
      assert.lengthOf(events, 1)
      assert.include(events[0][0] as unknown as Record<string, unknown>, {
        status: 499,
        request_id: 'slow-get',
        error_kind: 'client_disconnect',
        route: '/api/v1/tasks',
      })
    } finally {
      controller.abort()
      release.resolve()
      lookup.mock.restore()
      warn.mock.restore()
    }
  })

  test('a failed rate limiter logs a safe warning with the replacement ID', async ({
    client,
    assert,
  }) => {
    const consume = mock.method(Limiter.prototype, 'consume', async () => {
      throw Object.assign(new Error('private-driver'), {
        detail: 'private-cache',
      })
    })
    const warn = mock.method(Logger.prototype, 'warn', () => {})
    try {
      const response = await client
        .get('/api/v1/tasks')
        .header('x-request-id', 'invalid private')
      response.assertStatus(200)
      const warnings = warn.mock.calls.filter(
        (call) => call.arguments[1] === 'Rate limiter unavailable'
      )
      assert.lengthOf(warnings, 1)
      assert.notInclude(JSON.stringify(warnings[0].arguments), 'private')
      assert.equal(
        (warnings[0].this as Logger).bindings().request_id,
        response.header('x-request-id')
      )
    } finally {
      consume.mock.restore()
      warn.mock.restore()
    }
  })
})
