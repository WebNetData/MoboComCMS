'use strict'

const assert = require('node:assert/strict')
const { fork } = require('node:child_process')
const { resolve } = require('node:path')

function deferred() {
  const pending = {}
  pending.promise = new Promise((resolvePromise, rejectPromise) => {
    pending.resolve = resolvePromise
    pending.reject = rejectPromise
  })
  return pending
}

function startTranslationWorker({ pauseAtProvider = false } = {}) {
  const env = { ...process.env }
  delete env.REDIS_URL
  const child = fork(__filename, [pauseAtProvider ? 'pause' : 'finish'], {
    cwd: resolve(__dirname, '..'),
    env,
    execArgv: [],
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
  })
  const provider = deferred()
  const result = deferred()
  // The competing worker may finish without entering the provider, and the
  // interrupted worker intentionally never produces a result.
  void provider.promise.catch(() => {})
  void result.promise.catch(() => {})

  let outcome
  let failure
  child.on('message', message => {
    if (message?.type === 'provider') provider.resolve()
    if (message?.type === 'result') outcome = message.status
    if (message?.type === 'failure') failure = new Error('Translation worker failed during the fixture')
  })
  child.on('error', () => { failure = new Error('Could not launch or stop the translation worker') })

  const timeout = setTimeout(() => {
    failure = new Error('Translation worker exceeded the fixture deadline')
    child.kill('SIGKILL')
  }, 45_000)
  let closed = false
  const exit = new Promise(resolveExit => {
    child.once('close', (code, signal) => {
      closed = true
      clearTimeout(timeout)
      provider.reject(failure ?? new Error('Translation worker exited before entering the provider'))
      if (!failure && code === 0 && typeof outcome === 'string') result.resolve(outcome)
      else result.reject(failure ?? new Error(`Translation worker exited without a result (${signal ?? code})`))
      resolveExit({ code, signal })
    })
  })

  const terminate = () => {
    if (!closed) child.kill('SIGKILL')
    return exit
  }
  return { providerEntered: provider.promise, result: result.promise, terminate, close: terminate }
}

async function runWorker(mode) {
  assert.ok(['pause', 'finish'].includes(mode))
  assert.match(process.env.DATABASE_URL || '', /^postgres(?:ql)?:\/\//, 'The fixture requires PostgreSQL')
  const load = require('./connected-source-loader.cjs')({
    '@/modules/ai/server/generation': {
      AiError: class extends Error {},
      freeGenerationReady: async () => true,
      async generateWithoutPaidFallback(prompt, purpose) {
        assert.equal(purpose, 'translation')
        process.send({ type: 'provider' })
        if (mode === 'pause') {
          // Keep the worker alive without moving past the provider boundary.
          process.channel.ref()
          await new Promise(() => {})
        }
        const { segments } = JSON.parse(prompt.user)
        const translated = segments
          ? { segments: segments.map(({ id, text }) => ({
            id,
            text: 'Traducción de prueba ' + (text.match(/⟦\d+⟧/g) || []).join(' '),
          })) }
          : { title: 'Película traducida', summary: 'Una descripción de prueba' }
        return { text: JSON.stringify(translated) }
      },
      async generate() {
        throw new Error('This fixture allows only the free provider path')
      },
    },
  })
  const { db } = load('src/platform/database/prisma.ts')
  const { runBackgroundTranslation } = load('src/modules/content/server/translations/background.ts')
  try {
    const status = await runBackgroundTranslation()
    await db.$disconnect()
    process.send({ type: 'result', status }, () => process.disconnect())
  } catch (error) {
    await db.$disconnect().catch(() => {})
    throw error
  }
}

if (require.main === module && typeof process.send === 'function') {
  runWorker(process.argv[2]).catch(() => {
    process.exitCode = 1
    process.send({ type: 'failure' }, () => process.disconnect())
  })
}

module.exports = { startTranslationWorker }
