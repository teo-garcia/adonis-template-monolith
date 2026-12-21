import { errors as vineErrors } from '@vinejs/vine'

/**
 * A single failed field, thrown the same way VineJS reports its own failures so
 * the exception handler renders every 422 with one shape.
 */
export const validationFailure = (field: string, message: string) =>
  new vineErrors.E_VALIDATION_ERROR([{ field, message, rule: 'invalid' }])
