import type { Instrumentation } from 'next'

export async function register() {
  // Everything below is Node.js only; keeping the imports inside this branch keeps them out of the Edge build.
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.NEXT_PHASE !== 'phase-production-build') {
    // The web installer runs before there is a database: nothing else may start, and the environment is not yet complete.
    if (process.env.SETUP_MODE === '1') return
    const { validateProductionEnvironment } = await import('@/platform/config/env')
    validateProductionEnvironment()
    const { startHttpTiming } = await import('@/platform/observability/http-timing')
    startHttpTiming()

    const startBackgroundWork = async () => {
      const { startMissingDocumentObserver } = await import('@/modules/analytics/server/missing-documents')
      startMissingDocumentObserver()
      const { startReminderScheduler } = await import('@/modules/notifications/server/reminder-scheduler')
      startReminderScheduler()
      const { startBackupScheduler } = await import('@/modules/notifications/server/backup-scheduler')
      startBackupScheduler()
      const { startOperationsMonitorScheduler } = await import('@/modules/notifications/server/operations-monitor-scheduler')
      startOperationsMonitorScheduler()
      const { startRemnaControlScheduler } = await import('@/modules/providers/server/remnawave-scheduler')
      startRemnaControlScheduler()
      const { startJobScheduler } = await import('@/modules/notifications/server/jobs-scheduler')
      startJobScheduler()
    }

    // Background jobs need the tables of an installed site; a site still being installed starts them when it is finished.
    const { installMode } = await import('@/modules/installer/server/state')
    const mode = await installMode().catch(() => 'unknown' as const)
    if (mode === 'installed' || mode === 'unknown') { await startBackgroundWork(); return }
    const wait = setInterval(() => {
      void installMode().then((now) => { if (now === 'installed') { clearInterval(wait); void startBackgroundWork() } }).catch(() => undefined)
    }, 5000)
    wait.unref?.()
  }
}

const requestMethods = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'])
const diagnosticNames = new Set(['Error', 'TypeError', 'ReferenceError', 'RangeError', 'SyntaxError', 'AbortError'])
const nodeDiagnosticCodes = new Set([
  'EACCES', 'EAI_AGAIN', 'EAUTH', 'ECONNREFUSED', 'ECONNRESET', 'ENOMEM', 'ENOENT', 'ENOSPC', 'ENOTFOUND', 'ETIMEDOUT',
  'ERR_HTTP_HEADERS_SENT', 'ERR_INVALID_URL', 'ERR_MODULE_NOT_FOUND', 'ERR_TLS_CERT_ALTNAME_INVALID',
])

/** Use Next's route template and fixed diagnostic codes; the request and thrown text can hold arbitrary input. */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const { logEvent } = await import('@/platform/observability/logger')
  let name = 'Error'
  let code = ''
  if (error instanceof Error) {
    if (diagnosticNames.has(error.name)) name = error.name
    const candidate = Object.getOwnPropertyDescriptor(error, 'code')?.value
    if (typeof candidate === 'string' && (/^P[0-9]{4}$/.test(candidate) || nodeDiagnosticCodes.has(candidate))) code = candidate
  }
  const route = context?.routePath
  const path = route && (requestMethods.has(request.method) ? `${request.method} ${route}` : route)
  logEvent('error', 'request.unhandled', { error: code ? `${name} ${code}` : name, path })
}
