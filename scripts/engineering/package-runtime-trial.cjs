// Trusted entry point for the unpublished, networkless Package runtime container.
const { spawn } = require('node:child_process')
const { randomBytes } = require('node:crypto')
const { setTimeout: pause } = require('node:timers/promises')

const origin = 'http://127.0.0.1:3000'
const secret = () => randomBytes(32).toString('hex')

async function main() {
  if (process.getuid?.() !== 1000) throw new Error('Package runtime trial must run as UID 1000')
  const run = 'trial-' + randomBytes(16).toString('hex')
  const app = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', '3000'], {
    cwd: '/artifact', stdio: 'ignore',
    env: {
      PATH: process.env.PATH, HOME: '/tmp', NODE_ENV: 'production', NODE_OPTIONS: '--max-old-space-size=1024',
      DATABASE_URL: 'postgresql://engineering:isolated-fixture@localhost:5432/engineering?host=/dbsocket',
      NEXTAUTH_URL: 'https://package-trial.invalid', NEXTAUTH_SECRET: secret(), INTERNAL_JOBS_SECRET: secret(),
      INTERNAL_APP_ORIGIN: origin, PANEL_CREDENTIAL_KEY: secret(), STORE_DELIVERY_KEY: secret(),
      ENGINEERING_RUN_ID: run, NEXT_TELEMETRY_DISABLED: '1', BACKGROUND_JOBS: 'false', BACKUP_SCHEDULER: 'false',
      OPERATIONS_MONITOR_SCHEDULER: 'false', REMNAWAVE_CONTROL_SCHEDULER: 'false', SUBSCRIPTION_REMINDER_SCHEDULER: 'false',
    },
  })
  let stopped = false
  const done = new Promise(resolve => {
    app.once('error', () => { stopped = true; resolve() })
    app.once('close', () => { stopped = true; resolve() })
  })
  try {
    for (let attempt = 0; attempt < 30 && !stopped; attempt++) {
      const ready = await fetch(origin + '/api/health/ready', {
        redirect: 'error', signal: AbortSignal.timeout(1200),
      }).then(async response => {
        if (response.status !== 200 || response.headers.get('x-mobocom-runtime') !== run) {
          await response.body?.cancel()
          return false
        }
        const body = await response.json()
        return body?.ok === true && body.database === 'ready'
      }).catch(() => false)
      if (ready && !stopped) return process.stdout.write('Package runtime and fixture database ready\n')
      await pause(500)
    }
    throw new Error('Package runtime readiness failed')
  } finally {
    if (!stopped) app.kill('SIGKILL')
    await done
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1 })
