import { Logger } from '@adonisjs/core/logger'
import { test } from '@japa/runner'

import config from '#config/logger'
import { jsonOptions } from '#services/logging'

test('native JSON logger redacts framework errors and formats levels and timestamps', ({
  assert,
}) => {
  const lines: string[] = []
  const logger = new Logger({
    ...config.loggers.app,
    ...jsonOptions,
    level: 'info',
    destination: { write: (line: string) => lines.push(line) },
  })
  logger.fatal({ err: new Error('private-driver') }, 'private failure')
  assert.lengthOf(lines, 1)
  assert.notInclude(lines[0], 'private')
  const event = JSON.parse(lines[0])
  assert.equal(event.level, 'fatal')
  assert.equal(event.msg, 'framework.error')
  assert.equal(event.error_kind, 'framework')
  assert.isTrue(Number.isFinite(Date.parse(event.timestamp)))
})
