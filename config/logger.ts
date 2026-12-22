import { defineConfig, targets } from '@adonisjs/core/logger'
import app from '@adonisjs/core/services/app'

import { jsonOptions } from '#services/logging'
import env from '#start/env'

const loggerConfig = defineConfig({
  default: 'app',
  loggers: {
    app: {
      enabled: true,
      name: env.get('APP_NAME'),
      level: env.get('LOG_LEVEL'),
      ...(app.inProduction ? jsonOptions : { transport: targets.pretty() }),
      hooks: {
        // Framework failures (including Redis) may carry driver messages in
        // both the error object and the log message. Replace both together.
        logMethod(args, method) {
          const [first] = args
          if (
            first instanceof Error ||
            (first && typeof first === 'object' && 'err' in first)
          ) {
            return method.call(
              this,
              { error_kind: 'framework' },
              'framework.error'
            )
          }
          return method.apply(this, args)
        },
      },
    },
  },
})

export default loggerConfig
