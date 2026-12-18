import vine from '@vinejs/vine'

import { TASK_STATUSES } from '#models/task'

const noNullCharacter = /^[^\0]*$/

const title = () =>
  vine.string().trim().minLength(1).maxLength(255).regex(noNullCharacter)
const description = () =>
  vine.string().trim().maxLength(2000).regex(noNullCharacter).nullable()
const priority = () => vine.number().withoutDecimals().min(0).max(10)

export const createTaskValidator = vine.create(
  vine.object({
    title: title(),
    description: description().optional(),
    status: vine.enum(TASK_STATUSES).optional(),
    priority: priority().optional(),
  })
)

export const updateTaskValidator = vine.create(
  vine.object({
    title: title().optional(),
    description: description().optional(),
    status: vine.enum(TASK_STATUSES).optional(),
    priority: priority().optional(),
  })
)

const taskFields = new Set(['title', 'description', 'status', 'priority'])

/**
 * VineJS drops unknown properties silently. Task payloads reject them instead,
 * so a typo such as "descripton" fails loudly rather than being ignored.
 */
export const unknownTaskFields = (body: unknown) =>
  typeof body === 'object' && body !== null && !Array.isArray(body)
    ? Object.keys(body).filter((field) => !taskFields.has(field))
    : []
