import { Logger } from '@adonisjs/core/logger'

export const jsonOptions = {
  timestamp: () => `,"timestamp":"${new Date().toISOString()}"`,
  formatters: {
    level: (level: string) => ({ level }),
  },
}

// Environment validation and logger configuration may not have run yet.
export function reportFailure(
  kind: 'startup' | 'command' | 'test' | 'shutdown'
) {
  process.exitCode = 1
  new Logger({ enabled: true, ...jsonOptions }).error(
    { error_kind: kind },
    'app.error'
  )
}
