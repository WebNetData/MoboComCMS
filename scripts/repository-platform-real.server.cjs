const assert = require('node:assert/strict')
const path = require('node:path')
const { spawn } = require('node:child_process')
const runtime = require('./repository-platform-real/runtime.cjs')
const { startMellatFixture } = require('./repository-platform-real/mellat-fixture.cjs')

async function main() {
  assert.equal(process.platform, 'linux', 'Linux required')
  if (process.getuid() === 0) {
    process.setgid(1000)
    process.setuid(1000)
  }
  assert.equal(process.getuid(), 1000)
  assert.equal(process.getgid(), 1000)

  const runtimeFile = process.argv[2]
  const c = runtime.readRuntime(runtimeFile)
  assert.equal(c.workspace, path.dirname(path.resolve(runtimeFile)))
  runtime.enter(c)

  const { PrismaClient } = require('@prisma/client')
  const db = new PrismaClient()
  try {
    await runtime.assertDatabase(db, c)
  } finally {
    await db.$disconnect()
  }

  const matched = runtime.sourceProof(c)
  let fixture
  try {
    fixture = await startMellatFixture(c)
  } catch (error) {
    console.error('OWNED_FIXTURE_START_FAILED')
    process.exitCode = 1
    return
  }

  console.log(JSON.stringify({ event: 'owned_next_start', sourceCommit: c.sourceCommit, matchedInputs: matched, childUID: 1000, dotenv: false, schedulers: false }))
  let stopping = false
  let finalized = false
  const child = spawn(process.execPath, [path.join(c.workspace, 'node_modules/next/dist/bin/next'), 'dev', '--webpack', '-p', '3000', '-H', '0.0.0.0'], {
    cwd: c.workspace,
    env: { ...runtime.environment(c), MELLAT_API_URL: fixture.url },
    stdio: 'inherit',
    detached: true,
    uid: 1000,
    gid: 1000,
  })

  async function stop(exitCode) {
    if (stopping) return
    stopping = true
    try {
      if (child.exitCode === null) process.kill(-child.pid, 'SIGTERM')
    } catch {}
    try { await fixture.close() } catch {}
    if (exitCode !== undefined) process.exitCode = exitCode
  }

  fixture.server.on('error', () => { stop(1).catch(() => { process.exitCode = 1 }) })
  fixture.server.on('close', () => { if (!stopping) stop(1).catch(() => { process.exitCode = 1 }) })
  process.on('SIGTERM', () => { stop().catch(() => { process.exitCode = 1 }) })
  process.on('SIGINT', () => { stop().catch(() => { process.exitCode = 1 }) })
  child.on('error', () => {
    console.error('OWNED_NEXT_LAUNCH_FAILED')
    stop(1).catch(() => { process.exitCode = 1 })
  })
  child.on('exit', (code) => {
    if (finalized) return
    finalized = true
    stop(code === null ? 1 : code).catch(() => { process.exitCode = 1 })
  })
}

main().catch(() => {
  console.error('OWNED_NEXT_PREFLIGHT_FAILED')
  process.exitCode = 1
})
