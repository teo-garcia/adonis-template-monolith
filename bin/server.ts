/*
|--------------------------------------------------------------------------
| HTTP server entrypoint
|--------------------------------------------------------------------------
|
| The "server.ts" file is the entrypoint for starting the AdonisJS HTTP
| server. Either you can run this file directly or use the "serve"
| command to run this file and monitor file changes.
|
*/

import 'reflect-metadata'

const APP_ROOT = new URL('../', import.meta.url)

const IMPORTER = (filePath: string) => {
  if (filePath.startsWith('./') || filePath.startsWith('../')) {
    return import(new URL(filePath, APP_ROOT).href)
  }

  return import(filePath)
}

try {
  const { startTelemetry, shutdownTelemetry } = await import('#start/telemetry')
  await startTelemetry()

  const { Ignitor } = await import('@adonisjs/core')
  const { reportFailure } = await import('#services/logging')

  await new Ignitor(APP_ROOT, { importer: IMPORTER })
    .tap((app) => {
      app.booting(async () => {
        await import('#start/env')
      })

      const shutdown = () => {
        void shutdownTelemetry()
          .finally(() => app.terminate())
          .catch(() => reportFailure('shutdown'))
      }
      app.listen('SIGTERM', shutdown)
      app.listenIf(app.managedByPm2, 'SIGINT', shutdown)
    })
    .httpServer()
    .start()
} catch {
  const { reportFailure } = await import('#services/logging')
  reportFailure('startup')
}
