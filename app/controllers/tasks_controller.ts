import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'
import { errors as vineErrors } from '@vinejs/vine'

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

const MAX_TASK_ID = 2147483647

// Ids are database integers, so anything else cannot name an existing task.
const parseTaskId = (value: string) => {
  const parsed = parseInteger(value)

  if (!Number.isInteger(parsed) || parsed < 1 || parsed > MAX_TASK_ID) {
    throw new Exception('Task not found', {
      code: 'E_TASK_NOT_FOUND',
      status: 404,
    })
  }

  return parsed
}

const rejectUnknownFields = (request: HttpContext['request']) => {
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
    throw new Exception('Priority filter must be an integer between 0 and 10', {
      code: 'E_INVALID_PRIORITY',
      status: 422,
    })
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
    throw new Exception(`${field} must be a positive integer${upperBound}`, {
      code: `E_INVALID_${field.toUpperCase()}`,
      status: 422,
    })
  }

  return parsed
}

const parseStatus = (value: unknown): TaskStatus | undefined => {
  if (value === undefined) {
    return undefined
  }

  const raw = Array.isArray(value) ? value.at(0) : value

  if (typeof raw !== 'string' || !TASK_STATUSES.includes(raw as TaskStatus)) {
    throw new Exception(
      `Status filter must be one of: ${TASK_STATUSES.join(', ')}`,
      {
        code: 'E_INVALID_STATUS',
        status: 422,
      }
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
   * @paramPath id - Task id - @type(number) @required
   * @responseBody 200 - <Task>
   * @responseBody 404 - Task not found
   */
  async show({ params }: HttpContext) {
    return tasksService.getOrFail(parseTaskId(params.id))
  }

  /**
   * @update
   * @summary Update a task
   * @paramPath id - Task id - @type(number) @required
   * @requestBody <updateTaskValidator>
   * @responseBody 200 - <Task>
   * @responseBody 404 - Task not found
   * @responseBody 422 - Validation failed
   */
  async update({ params, request }: HttpContext) {
    const id = parseTaskId(params.id)
    rejectUnknownFields(request)
    const payload = await request.validateUsing(updateTaskValidator)
    return tasksService.update(id, payload)
  }

  /**
   * @destroy
   * @summary Delete a task
   * @paramPath id - Task id - @type(number) @required
   * @responseBody 204 - Task deleted
   * @responseBody 404 - Task not found
   */
  async destroy({ params, response }: HttpContext) {
    await tasksService.delete(parseTaskId(params.id))
    return response.status(204).send('')
  }
}
