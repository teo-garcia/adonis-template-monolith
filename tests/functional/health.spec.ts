import { test } from '@japa/runner'

test.group('Health endpoints', () => {
  test('reports service info', async ({ client }) => {
    const response = await client.get('/')

    response.assertStatus(200)
    response.assertBodyContains({ data: { status: 'ok' } })
  })

  test('reports liveness without dependency checks', async ({ client }) => {
    const response = await client.get('/health/live')

    response.assertStatus(200)
    response.assertBodyContains({ status: 'ok' })

    const body = response.body()
    if (typeof body.timestamp !== 'string') {
      throw new TypeError('Expected liveness timestamp string')
    }
    if (typeof body.version !== 'string') {
      throw new TypeError('Expected liveness version string')
    }
    if (body.checks !== undefined) {
      throw new Error('Liveness must not run dependency checks')
    }
  })

  test('reports readiness in the shared health contract', async ({
    client,
  }) => {
    const response = await client.get('/health/ready')

    response.assertStatus(200)
    response.assertBodyContains({
      checks: {
        database: 'up',
        redis: 'up',
      },
      status: 'ok',
    })

    const body = response.body()
    if (typeof body.timestamp !== 'string') {
      throw new TypeError('Expected readiness timestamp string')
    }
    if (typeof body.version !== 'string') {
      throw new TypeError('Expected readiness version string')
    }
  })

  test('reports the same contract on /health as on /health/ready', async ({
    client,
  }) => {
    const overall = await client.get('/health')
    const ready = await client.get('/health/ready')

    overall.assertStatus(200)
    if (overall.body().status !== ready.body().status) {
      throw new Error('/health and /health/ready must agree on status')
    }
    if (
      JSON.stringify(overall.body().checks) !==
      JSON.stringify(ready.body().checks)
    ) {
      throw new Error('/health and /health/ready must report the same checks')
    }
  })

  test('serves API docs', async ({ client }) => {
    const response = await client.get('/docs')

    response.assertStatus(200)
    response.assertTextIncludes('SwaggerUIBundle')
    response.assertTextIncludes('/openapi.json')
  })

  test('documents the task contract the same way on every request', async ({
    client,
  }) => {
    const first = (await client.get('/openapi.json')).body()
    const second = (await client.get('/openapi.json')).body()

    if (JSON.stringify(first) !== JSON.stringify(second)) {
      throw new Error('Expected repeated OpenAPI requests to match')
    }

    const task = first.components.schemas.Task
    const fields = [
      'createdAt',
      'description',
      'id',
      'priority',
      'status',
      'title',
      'updatedAt',
    ]
    if (
      JSON.stringify(Object.keys(task.properties).sort()) !==
        JSON.stringify(fields) ||
      JSON.stringify([...task.required].sort()) !== JSON.stringify(fields)
    ) {
      throw new Error('Expected Task to have exactly the seven required fields')
    }
    if (
      task.properties.id.type !== 'string' ||
      !task.properties.description.nullable
    ) {
      throw new Error('Expected a string id and a nullable description')
    }

    const failure =
      first.paths['/api/v1/tasks'].post.responses['422'].content[
        'application/json'
      ].schema
    const target = first.components.schemas[failure.$ref.split('/').pop()]
    if (
      target.properties.errors.additionalProperties.items.type !== 'string' ||
      !target.required.includes('errors')
    ) {
      throw new Error('Expected 422 errors to map fields to string arrays')
    }
  })

  test('serves OpenAPI schema', async ({ client }) => {
    const response = await client.get('/openapi.json')

    response.assertStatus(200)
    response.assertBodyContains({
      openapi: '3.0.0',
      paths: {
        '/api/v1/tasks': {},
      },
      components: {
        schemas: {
          ErrorEnvelope: {},
          SuccessEnvelope: {},
          PaginatedTaskResponse: {},
          Task: {},
        },
      },
    })

    const components = response.body().components as
      { securitySchemes?: unknown } | undefined
    if (components?.securitySchemes !== undefined) {
      throw new Error(
        'Unexpected OpenAPI security schemes for unauthenticated API'
      )
    }

    // Successful payloads are documented inside the success envelope, so the
    // task list schema is an allOf of the envelope plus a paginated `data`.
    const taskListResponse =
      response.body().paths?.['/api/v1/tasks']?.get?.responses?.['200']
        ?.content?.['application/json']?.schema
    const taskListVariants = taskListResponse?.allOf as
      { $ref?: string; properties?: { data?: { $ref?: string } } }[] | undefined

    if (
      taskListVariants?.[0]?.$ref !== '#/components/schemas/SuccessEnvelope'
    ) {
      throw new Error('Expected task list OpenAPI response to use the envelope')
    }
    if (
      taskListVariants?.[1]?.properties?.data?.$ref !==
      '#/components/schemas/PaginatedTaskResponse'
    ) {
      throw new Error('Expected enveloped task list data to be paginated')
    }
  })

  test('exposes prometheus metrics', async ({ client }) => {
    const response = await client.get('/metrics')

    response.assertStatus(200)
    response.assertTextIncludes('http_requests_total')
  })
})
