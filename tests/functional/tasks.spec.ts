import { mock } from 'node:test'

import logger from '@adonisjs/core/services/logger'
import testUtils from '@adonisjs/core/services/test_utils'
import db from '@adonisjs/lucid/services/db'
import { test } from '@japa/runner'

const API_PREFIX = '/api/v1'

const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/

// Every 422 maps each failing field to its messages.
const assertValidationFields = (
  payload: Record<string, unknown>,
  fields: string[]
) => {
  if (payload.error !== 'ValidationError') {
    throw new Error('Expected error ValidationError')
  }
  const errors = payload.errors as Record<string, unknown>
  if (JSON.stringify(Object.keys(errors).sort()) !== JSON.stringify(fields)) {
    throw new Error(
      `Expected errors for ${fields.join()}, got ${JSON.stringify(errors)}`
    )
  }
  for (const messages of Object.values(errors)) {
    if (
      !Array.isArray(messages) ||
      messages.length === 0 ||
      !messages.every((message) => typeof message === 'string' && message)
    ) {
      throw new Error('Expected each field to list string messages')
    }
  }
}

const assertErrorEnvelope = (
  payload: Record<string, unknown>,
  statusCode: number,
  method: string
) => {
  if (payload.success !== false) {
    throw new Error('Expected error response success=false')
  }
  if (payload.statusCode !== statusCode) {
    throw new Error(`Expected statusCode=${statusCode}`)
  }
  if (payload.method !== method) {
    throw new Error(`Expected method=${method}`)
  }
  if (typeof payload.timestamp !== 'string') {
    throw new TypeError('Expected timestamp string')
  }
  if (typeof payload.path !== 'string') {
    throw new TypeError('Expected path string')
  }
  if (typeof payload.message !== 'string') {
    throw new TypeError('Expected message string')
  }
  if (typeof payload.error !== 'string') {
    throw new TypeError('Expected error string')
  }
  if (
    typeof payload.meta !== 'object' ||
    payload.meta === null ||
    typeof (payload.meta as { requestId?: unknown }).requestId !== 'string'
  ) {
    throw new TypeError('Expected meta.requestId string')
  }
}

const assertSuccessEnvelope = (
  payload: Record<string, unknown>,
  statusCode: number,
  method: string
) => {
  if (payload.success !== true) {
    throw new Error('Expected success response success=true')
  }
  if (payload.statusCode !== statusCode) {
    throw new Error(`Expected statusCode=${statusCode}`)
  }
  if (payload.method !== method) {
    throw new Error(`Expected method=${method}`)
  }
  if (typeof payload.timestamp !== 'string') {
    throw new TypeError('Expected timestamp string')
  }
  if (typeof payload.path !== 'string') {
    throw new TypeError('Expected path string')
  }
  const meta = payload.meta as Record<string, unknown> | undefined
  if (typeof meta?.requestId !== 'string') {
    throw new TypeError('Expected meta.requestId string')
  }
  if (typeof meta?.version !== 'string') {
    throw new TypeError('Expected meta.version string')
  }
  if (typeof meta?.duration !== 'number') {
    throw new TypeError('Expected meta.duration number')
  }
}

test.group('Tasks endpoints', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('logs the route and request id without the submitted task title', async ({
    client,
  }) => {
    const info = mock.method(logger, 'info', () => {})
    try {
      const response = await client
        .post(`${API_PREFIX}/tasks`)
        .header('x-request-id', 'log-probe')
        .json({ title: 'private-marker' })
      response.assertStatus(201)
      const calls = info.mock.calls.map((call) => call.arguments)
      if (JSON.stringify(calls).includes('private-marker')) {
        throw new Error('Task title appeared in the logs')
      }
      const events = calls.filter(([, message]) => message === 'request')
      const fields = events[0]?.[0] as Record<string, unknown> | undefined
      if (
        events.length !== 1 ||
        fields?.request_id !== 'log-probe' ||
        fields?.route !== `${API_PREFIX}/tasks`
      ) {
        throw new Error('Expected one request event with route and request id')
      }
    } finally {
      info.mock.restore()
    }
  })

  test('creates a task', async ({ client }) => {
    const response = await client.post(`${API_PREFIX}/tasks`).json({
      title: 'Test task',
      description: 'A task created from the functional suite',
      priority: 3,
    })

    response.assertStatus(201)
    assertSuccessEnvelope(response.body(), 201, 'POST')
    response.assertBodyContains({
      data: {
        title: 'Test task',
        description: 'A task created from the functional suite',
        priority: 3,
        status: 'PENDING',
      },
    })
  })

  test('fetches, updates, and deletes a task', async ({ client }) => {
    await client.post(`${API_PREFIX}/tasks`).json({
      title: 'Task to mutate',
      priority: 1,
    })

    const task = await db.from('tasks').orderBy('created_at', 'desc').first()
    const taskId = task?.id
    if (typeof taskId !== 'string' || !UUID.test(taskId)) {
      throw new Error('Expected a UUID task id')
    }

    const getResponse = await client.get(`${API_PREFIX}/tasks/${taskId}`)
    getResponse.assertStatus(200)
    getResponse.assertBodyContains({ data: { title: 'Task to mutate' } })

    const updateResponse = await client
      .patch(`${API_PREFIX}/tasks/${taskId}`)
      .json({
        status: 'IN_PROGRESS',
        title: 'Updated task title',
      })
    updateResponse.assertStatus(200)
    updateResponse.assertBodyContains({
      data: {
        status: 'IN_PROGRESS',
        title: 'Updated task title',
      },
    })

    const deleteResponse = await client.delete(`${API_PREFIX}/tasks/${taskId}`)
    deleteResponse.assertStatus(204)

    const finalGetResponse = await client.get(`${API_PREFIX}/tasks/${taskId}`)
    finalGetResponse.assertStatus(404)
  })

  test('supports status and priority filters', async ({ client }) => {
    await client.post(`${API_PREFIX}/tasks`).json({
      title: 'Low pending',
      priority: 1,
      status: 'PENDING',
    })
    await client.post(`${API_PREFIX}/tasks`).json({
      title: 'High in progress',
      priority: 5,
      status: 'IN_PROGRESS',
    })

    const response = await client.get(
      `${API_PREFIX}/tasks?status=IN_PROGRESS&priority=5`
    )

    response.assertStatus(200)
    assertSuccessEnvelope(response.body(), 200, 'GET')
    const payload = response.body().data
    if (!Array.isArray(payload.data)) {
      throw new TypeError('Expected filtered task response data to be an array')
    }
    if (payload.data.length !== 1) {
      throw new Error(
        `Expected exactly one filtered task, received ${payload.data.length}`
      )
    }
    if (payload.data[0]?.status !== 'IN_PROGRESS') {
      throw new Error('Expected filtered task status to be IN_PROGRESS')
    }
    if ((payload.data[0]?.priority ?? -1) < 5) {
      throw new Error('Expected filtered task priority to be at least 5')
    }
    if (
      payload.meta?.total !== 1 ||
      payload.meta?.page !== 1 ||
      payload.meta?.pageSize !== 20
    ) {
      throw new Error('Expected filtered task pagination metadata')
    }
  })

  test('paginates task lists', async ({ client }) => {
    await client
      .post(`${API_PREFIX}/tasks`)
      .json({ title: 'First', priority: 1 })
    await client
      .post(`${API_PREFIX}/tasks`)
      .json({ title: 'Second', priority: 2 })

    const response = await client.get(`${API_PREFIX}/tasks?page=1&pageSize=1`)

    response.assertStatus(200)
    assertSuccessEnvelope(response.body(), 200, 'GET')
    const payload = response.body().data
    if (!Array.isArray(payload.data) || payload.data.length !== 1) {
      throw new Error('Expected one task in paginated response data')
    }
    if (
      payload.meta?.total !== 2 ||
      payload.meta?.page !== 1 ||
      payload.meta?.pageSize !== 1
    ) {
      throw new Error('Expected pagination metadata to reflect page and total')
    }
  })

  test('rejects invalid payloads', async ({ client }) => {
    const response = await client.post(`${API_PREFIX}/tasks`).json({
      title: '',
      priority: 99,
    })

    response.assertStatus(422)
    assertErrorEnvelope(response.body(), 422, 'POST')
    assertValidationFields(response.body(), ['priority', 'title'])
  })

  test('returns 404 for a missing task id', async ({ client }) => {
    const response = await client.get(
      `${API_PREFIX}/tasks/00000000-0000-4000-8000-000000000000`
    )

    response.assertStatus(404)
    assertErrorEnvelope(response.body(), 404, 'GET')
  })

  test('returns 404 for malformed task ids', async ({ client }) => {
    for (const id of ['123abc', '0', '1', 'not-an-id']) {
      const response = await client.get(`${API_PREFIX}/tasks/${id}`)

      response.assertStatus(404)
      assertErrorEnvelope(response.body(), 404, 'GET')
    }
  })

  test('rejects unknown fields and null characters', async ({ client }) => {
    for (const [payload, field] of [
      [{ title: 'a', unexpected: true }, 'unexpected'],
      [{ title: 'a\u0000b' }, 'title'],
      [{ title: 'a', priority: 1.5 }, 'priority'],
      [[1], 'body'],
    ] as const) {
      const response = await client.post(`${API_PREFIX}/tasks`).json(payload)

      response.assertStatus(422)
      assertErrorEnvelope(response.body(), 422, 'POST')
      assertValidationFields(response.body(), [field])
    }
  })

  test('clears a description with null and keeps omitted fields', async ({
    client,
  }) => {
    const created = await client
      .post(`${API_PREFIX}/tasks`)
      .json({ title: 'Keep', description: 'text', priority: 4 })
    const id = created.body().data.id

    const renamed = await client
      .patch(`${API_PREFIX}/tasks/${id}`)
      .json({ title: 'Kept' })
    renamed.assertStatus(200)
    if (renamed.body().data.description !== 'text') {
      throw new Error('Expected omitted fields to stay unchanged')
    }

    const cleared = await client
      .patch(`${API_PREFIX}/tasks/${id}`)
      .json({ description: null })
    cleared.assertStatus(200)
    if (cleared.body().data.description !== null) {
      throw new Error('Expected description null to clear the value')
    }
  })

  test('rejects a blank or null title on update', async ({ client }) => {
    const created = await client
      .post(`${API_PREFIX}/tasks`)
      .json({ title: 'Keep' })
    const id = created.body().data.id

    for (const title of [' ', null]) {
      const response = await client
        .patch(`${API_PREFIX}/tasks/${id}`)
        .json({ title })

      response.assertStatus(422)
      assertValidationFields(response.body(), ['title'])
    }
  })

  test('answers malformed JSON with the error envelope', async ({ client }) => {
    const response = await client.post(`${API_PREFIX}/tasks`).json('{"title":')

    response.assertStatus(400)
    assertErrorEnvelope(response.body(), 400, 'POST')
  })

  test('replaces an unsafe x-request-id', async ({ client }) => {
    const response = await client
      .get(`${API_PREFIX}/tasks`)
      .header('x-request-id', 'bad id <script>')

    if (!/^[\w.-]{1,128}$/.test(response.header('x-request-id') ?? '')) {
      throw new Error('Expected an unsafe x-request-id to be replaced')
    }
  })

  test('sets a content security policy', async ({ client }) => {
    const response = await client.get(`${API_PREFIX}/tasks`)

    response.assertHeader(
      'content-security-policy',
      "default-src 'none'; frame-ancestors 'none'"
    )
  })

  test('rejects partially numeric priority filters', async ({ client }) => {
    const response = await client.get(`${API_PREFIX}/tasks?priority=5abc`)

    response.assertStatus(422)
    assertErrorEnvelope(response.body(), 422, 'GET')
    assertValidationFields(response.body(), ['priority'])
  })

  test('keeps task status and priority invariants in the database', async () => {
    await db.table('tasks').insert({
      priority: 10,
      status: 'CANCELLED',
      title: 'Valid direct insert',
    })

    await db
      .table('tasks')
      .insert({
        priority: 1,
        status: 'ARCHIVED',
        title: 'Invalid status',
      })
      .then(() => {
        throw new Error('Expected invalid status insert to fail')
      })
      .catch((error: unknown) => {
        if (!(error instanceof Error)) {
          throw error
        }
        if (!error.message.includes('tasks_status_check')) {
          throw error
        }
      })

    await db
      .table('tasks')
      .insert({
        priority: 11,
        status: 'PENDING',
        title: 'Invalid priority',
      })
      .then(() => {
        throw new Error('Expected invalid priority insert to fail')
      })
      .catch((error: unknown) => {
        if (!(error instanceof Error)) {
          throw error
        }
        if (!error.message.includes('tasks_priority_check')) {
          throw error
        }
      })
  })
})
