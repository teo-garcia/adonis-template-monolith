import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'
import { errors as vineErrors } from '@vinejs/vine'

import { validationFailure } from '#exceptions/validation_failure'
import { TASK_STATUSES, type TaskStatus } from '#models/task'
import tasksService from '#services/tasks_service'
import {
  createTaskValidator,
  unknownTaskFields,
  updateTaskValidator,
} from '#validators/task_validators'

const parseInteger = (value: unknown) => {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    return Number.NaN
  }

  return Number.parseInt(value, 10)
}

const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i

// Ids are UUIDs, so anything else cannot name an existing task.
const parseTaskId = (value: string) => {
  if (!UUID.test(value)) {
    throw new Exception('Task not found', {
      code: 'E_TASK_NOT_FOUND',
      status: 404,
    })
  }

  return value.toLowerCase()
}

const rejectUnknownFields = (request: HttpContext['request']) => {
  const body = request.body() as unknown

  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw validationFailure('body', 'Request body must be a JSON object')
  }

  const unknown = unknownTaskFields(request.body())

  if (unknown.length > 0) {
    throw new vineErrors.E_VALIDATION_ERROR(
      unknown.map((field) => ({
        field,
        message: `The ${field} field is not allowed`,
        rule: 'unknownField',
      }))
    )
  }
}

const parsePriority = (value: unknown) => {
  if (value === undefined) {
    return undefined
  }

  const raw = Array.isArray(value) ? value.at(0) : value
  const parsed = parseInteger(raw)

  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 10) {
    throw validationFailure(
      'priority',
      'Priority filter must be an integer between 0 and 10'
    )
  }

  return parsed
}

const parsePositiveInteger = (
  value: unknown,
  field: string,
  defaultValue: number,
  max?: number
) => {
  if (value === undefined) {
    return defaultValue
  }

  const raw = Array.isArray(value) ? value.at(0) : value
  const parsed = parseInteger(raw)

  if (
    !Number.isInteger(parsed) ||
    parsed < 1 ||
    (max !== undefined && parsed > max)
  ) {
    const upperBound =
      max === undefined ? '' : ` and less than or equal to ${max}`
    throw validationFailure(
      field,
      `${field} must be a positive integer${upperBound}`
    )
  }

  return parsed
}

const parseStatus = (value: unknown): TaskStatus | undefined => {
  if (value === undefined) {
    return undefined
  }

  const raw = Array.isArray(value) ? value.at(0) : value

  if (typeof raw !== 'string' || !TASK_STATUSES.includes(raw as TaskStatus)) {
    throw validationFailure(
      'status',
      `Status filter must be one of: ${TASK_STATUSES.join(', ')}`
    )
  }

  return raw as TaskStatus
}

export default class TasksController {
  /**
   * @index
   * @summary List tasks
   * @description Returns tasks, optionally filtered by status and priority.
   * @paramQuery status - Filter by task status - @enum(PENDING, IN_PROGRESS, COMPLETED, CANCELLED)
   * @paramQuery priority - Filter by priority - @type(number)
   * @paramQuery page - Page number - @type(number)
   * @paramQuery pageSize - Page size - @type(number)
   * @responseBody 200 - <PaginatedTaskResponse>
   * @responseBody 422 - Invalid filter
   */
  async index({ request }: HttpContext) {
    const filters = {
      priority: parsePriority(request.input('priority')),
      status: parseStatus(request.input('status')),
    }
    const pagination = {
      page: parsePositiveInteger(request.input('page'), 'page', 1),
      pageSize: parsePositiveInteger(
        request.input('pageSize'),
        'pageSize',
        20,
        100
      ),
    }

    return tasksService.list(filters, pagination)
  }

  /**
   * @store
   * @summary Create a task
   * @requestBody <createTaskValidator>
   * @responseBody 201 - <Task>
   * @responseBody 422 - Validation failed
   */
  async store({ request, response }: HttpContext) {
    rejectUnknownFields(request)
    const payload = await request.validateUsing(createTaskValidator)
    const task = await tasksService.create(payload)

    return response.status(201).send(task)
  }

  /**
   * @show
   * @summary Read one task
   * @paramPath id - Task id - @type(string) @required
   * @responseBody 200 - <Task>
   * @responseBody 404 - Task not found
   */
  async show({ params }: HttpContext) {
    return tasksService.getOrFail(parseTaskId(params.id))
  }

  /**
   * @update
   * @summary Update a task
   * @paramPath id - Task id - @type(string) @required
   * @requestBody <updateTaskValidator>
   * @responseBody 200 - <Task>
   * @responseBody 404 - Task not found
   * @responseBody 422 - Validation failed
   */
  async update({ params, request }: HttpContext) {
    const id = parseTaskId(params.id)
    rejectUnknownFields(request)
    const payload = await request.validateUsing(updateTaskValidator)
    // VineJS treats a blank or null optional field as absent, which would
    // silently skip a title that cannot be cleared.
    if ('title' in request.body() && payload.title === undefined) {
      throw validationFailure('title', 'The title field must not be blank')
    }
    return tasksService.update(id, payload)
  }

  /**
   * @destroy
   * @summary Delete a task
   * @paramPath id - Task id - @type(string) @required
   * @responseBody 204 - Task deleted
   * @responseBody 404 - Task not found
   */
  async destroy({ params, response }: HttpContext) {
    await tasksService.delete(parseTaskId(params.id))
    return response.status(204).send('')
  }
}
