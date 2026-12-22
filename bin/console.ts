/*
|--------------------------------------------------------------------------
| Ace entry point
|--------------------------------------------------------------------------
|
| The "console.ts" file is the entrypoint for booting the AdonisJS
| command-line framework and executing commands.
|
*/

import 'reflect-metadata'

import { Ignitor } from '@adonisjs/core'

import { reportFailure } from '#services/logging'

const APP_ROOT = new URL('../', import.meta.url)

const IMPORTER = (filePath: string) => {
  if (filePath.startsWith('./') || filePath.startsWith('../')) {
    return import(new URL(filePath, APP_ROOT).href)
  }

  return import(filePath)
}

new Ignitor(APP_ROOT, { importer: IMPORTER })
  .tap((app) => {
    app.booting(async () => {
      await import('#start/env')
    })

    app.listen('SIGTERM', () => app.terminate())
    app.listenIf(app.managedByPm2, 'SIGINT', () => app.terminate())
  })
  .ace()
  .configure(async (app) => {
    // Ace handles boot errors internally before the outer rejection handler.
    const kernel = await app.container.make('ace')
    kernel.errorHandler = { render: async () => reportFailure('command') }
  })
  .handle(process.argv.splice(2))
  .catch(() => reportFailure('command'))
