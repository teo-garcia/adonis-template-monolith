import AutoSwaggerModule from 'adonis-autoswagger'

import swagger from '#config/swagger'
import { TASK_STATUSES } from '#models/task'

const AutoSwagger = AutoSwaggerModule.default

type OpenApiComponents = {
  schemas?: Record<string, unknown>
  securitySchemes?: Record<string, unknown>
  [key: string]: unknown
}

type OpenApiOperation = Record<string, unknown>

type OpenApiDocument = {
  components?: OpenApiComponents
  paths?: Record<string, Record<string, OpenApiOperation>>
  [key: string]: unknown
}

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` })

const jsonContent = (schema: unknown) => ({
  'application/json': { schema },
})

/**
 * Successful payloads travel inside the shared success envelope (see
 * `app/middleware/response_envelope_middleware.ts`), so the documented schema
 * has to describe the wrapper, not just the payload.
 */
const successEnvelopeOf = (dataSchema: unknown) => ({
  allOf: [
    ref('SuccessEnvelope'),
    {
      type: 'object',
      required: ['data'],
      properties: { data: dataSchema },
    },
  ],
})

const taskFields = {
  title: { type: 'string', minLength: 1, maxLength: 255 },
  description: { type: 'string', nullable: true, maxLength: 2000 },
  status: { type: 'string', enum: [...TASK_STATUSES] },
  priority: { type: 'integer', minimum: 0, maximum: 10 },
}

const addContractSchemas = (schema: OpenApiDocument) => {
  schema.components ??= {}
  // adonis-autoswagger derives these from the model and validators, but it
  // cannot express a nullable column, required fields or a string id, so the
  // task contract is written out here, next to the envelope it travels in.
  schema.components.schemas = {
    Task: {
      type: 'object',
      required: [
        'id',
        'title',
        'description',
        'status',
        'priority',
        'createdAt',
        'updatedAt',
      ],
      properties: {
        id: { type: 'string', format: 'uuid' },
        ...taskFields,
        createdAt: { type: 'string', format: 'date-time' },
        updatedAt: { type: 'string', format: 'date-time' },
      },
    },
    CreateTaskInput: {
      type: 'object',
      required: ['title'],
      additionalProperties: false,
      properties: taskFields,
    },
    UpdateTaskInput: {
      type: 'object',
      additionalProperties: false,
      properties: taskFields,
    },
    PaginationMeta: {
      type: 'object',
      required: ['total', 'page', 'pageSize'],
      properties: {
        total: { type: 'integer', minimum: 0 },
        page: { type: 'integer', minimum: 1 },
        pageSize: { type: 'integer', minimum: 1, maximum: 100 },
      },
    },
    PaginatedTaskResponse: {
      type: 'object',
      required: ['data', 'meta'],
      properties: {
        data: { type: 'array', items: ref('Task') },
        meta: ref('PaginationMeta'),
      },
    },
    SuccessEnvelope: {
      type: 'object',
      required: [
        'success',
        'statusCode',
        'timestamp',
        'path',
        'method',
        'data',
      ],
      properties: {
        success: { type: 'boolean', enum: [true] },
        statusCode: { type: 'integer', minimum: 200, maximum: 399 },
        timestamp: { type: 'string', format: 'date-time' },
        path: { type: 'string' },
        method: { type: 'string' },
        data: {},
        meta: {
          type: 'object',
          properties: {
            requestId: { type: 'string' },
            version: { type: 'string' },
            duration: { type: 'integer', minimum: 0 },
          },
        },
      },
    },
    ErrorEnvelope: {
      type: 'object',
      required: [
        'success',
        'statusCode',
        'timestamp',
        'path',
        'method',
        'message',
        'error',
      ],
      properties: {
        success: { type: 'boolean', enum: [false] },
        statusCode: { type: 'integer', minimum: 400 },
        timestamp: { type: 'string', format: 'date-time' },
        path: { type: 'string' },
        method: { type: 'string' },
        message: { type: 'string' },
        error: { type: 'string' },
        meta: {
          type: 'object',
          properties: { requestId: { type: 'string' } },
        },
      },
    },
    ValidationErrorEnvelope: {
      type: 'object',
      required: [
        'success',
        'statusCode',
        'timestamp',
        'path',
        'method',
        'message',
        'error',
        'errors',
      ],
      properties: {
        success: { type: 'boolean', enum: [false] },
        statusCode: { type: 'integer', enum: [422] },
        timestamp: { type: 'string', format: 'date-time' },
        path: { type: 'string' },
        method: { type: 'string' },
        message: { type: 'string' },
        error: { type: 'string', enum: ['ValidationError'] },
        errors: {
          type: 'object',
          description:
            'Field (or query parameter, dotted path when nested, "body" when the body is not an object) to its messages.',
          additionalProperties: { type: 'array', items: { type: 'string' } },
        },
        meta: {
          type: 'object',
          properties: { requestId: { type: 'string' } },
        },
      },
    },
  }
}

const notFound = {
  description: 'Task not found',
  content: jsonContent(ref('ErrorEnvelope')),
}
const invalid = {
  description: 'Validation failed',
  content: jsonContent(ref('ValidationErrorEnvelope')),
}
const taskResponse = (description: string) => ({
  description,
  content: jsonContent(successEnvelopeOf(ref('Task'))),
})
const idParameter = {
  in: 'path',
  name: 'id',
  required: true,
  description: 'Task id',
  schema: { type: 'string', format: 'uuid' },
}
const queryParameter = (
  name: string,
  description: string,
  schema: Record<string, unknown>
) => ({ in: 'query', name, required: false, description, schema })

/**
 * What the tasks routes accept and return. The route list and summaries come
 * from the controller annotations; the types come from here.
 */
const taskOperations: Record<
  'collection' | 'item',
  Record<string, OpenApiOperation>
> = {
  collection: {
    get: {
      parameters: [
        queryParameter('status', 'Filter by task status', {
          type: 'string',
          enum: [...TASK_STATUSES],
        }),
        queryParameter('priority', 'Filter by minimum priority', {
          type: 'integer',
          minimum: 0,
          maximum: 10,
        }),
        queryParameter('page', 'Page number', { type: 'integer', minimum: 1 }),
        queryParameter('pageSize', 'Page size', {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
        }),
      ],
      responses: {
        '200': {
          description: 'A page of tasks',
          content: jsonContent(successEnvelopeOf(ref('PaginatedTaskResponse'))),
        },
        '422': invalid,
      },
    },
    post: {
      parameters: [],
      requestBody: {
        required: true,
        content: jsonContent(ref('CreateTaskInput')),
      },
      responses: { '201': taskResponse('The created task'), '422': invalid },
    },
  },
  item: {
    get: {
      parameters: [idParameter],
      responses: { '200': taskResponse('The task'), '404': notFound },
    },
    patch: {
      parameters: [idParameter],
      requestBody: {
        required: true,
        content: jsonContent(ref('UpdateTaskInput')),
      },
      responses: {
        '200': taskResponse('The updated task'),
        '404': notFound,
        '422': invalid,
      },
    },
    delete: {
      parameters: [idParameter],
      responses: {
        '204': { description: 'Task deleted. 204 carries no body.' },
        '404': notFound,
      },
    },
  },
}

const patchTaskPaths = (schema: OpenApiDocument) => {
  for (const [path, item] of Object.entries(schema.paths ?? {})) {
    const kind = path.endsWith('/tasks/{id}')
      ? 'item'
      : path.endsWith('/tasks')
        ? 'collection'
        : undefined

    for (const [method, operation] of Object.entries(
      kind ? taskOperations[kind] : {}
    )) {
      item[method] = { ...item[method], ...operation }
    }
  }
}

export const generateOpenApiSchema = async (
  routes: unknown
): Promise<OpenApiDocument> => {
  // The generator caches what it returns; work on a copy so repeated calls
  // start from the same document.
  const schema = structuredClone(
    (await AutoSwagger.json(routes, swagger)) as OpenApiDocument
  )

  delete schema.components?.securitySchemes
  addContractSchemas(schema)
  patchTaskPaths(schema)

  return schema
}

export const stringifyOpenApiSchema = (schema: OpenApiDocument) => {
  return AutoSwagger.jsonToYaml(schema) as string
}
