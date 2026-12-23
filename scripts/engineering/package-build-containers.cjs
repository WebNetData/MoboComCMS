const { execFileSync, spawn, spawnSync } = require('node:child_process')
const { pipeline } = require('node:stream/promises')
const { createHash } = require('node:crypto')
const { writeFileSync } = require('node:fs')
const { gitEnv } = require('./package-host-input.cjs')

const socket = process.platform === 'win32' ? 'npipe:////./pipe/docker_engine' : 'unix:///var/run/docker.sock'
const label = 'mobocom.package-build.run'
const cleanEnv = Object.fromEntries(['PATH', 'Path', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'HOME', 'USERPROFILE']
  .filter(key => process.env[key] !== undefined).map(key => [key, process.env[key]]))

const dockerArgs = args => ['--host', socket, ...args]
const docker = (args, timeout = 60_000) => execFileSync('docker', dockerArgs(args), {
  env: cleanEnv, encoding: 'utf8', windowsHide: true, timeout, maxBuffer: 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
}).trim()

const bind = (source, target) => ['--mount', `type=bind,source=${source},target=${target},readonly`]
const volume = (source, target, readOnly = false) => ['--mount', `type=volume,source=${source},target=${target}${readOnly ? ',readonly' : ''}`]
const disabled = ['--network', 'none', '--read-only', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', '--pull', 'never']
const isolated = [...disabled, '--user', '1000:1000']
const bounded = ['--memory', '512m', '--cpus', '1', '--pids-limit', '64']
const owns = (kind, name, run) => docker([
  kind, 'inspect', '--format', kind === 'volume' ? `{{ index .Labels "${label}" }}` : `{{ index .Config.Labels "${label}" }}`, name,
]) === run

function commandExit(child) {
  return new Promise((resolve, reject) => {
    child.once('error', reject)
    child.once('close', code => code === 0 ? resolve() : reject(new Error('Could not stream the pinned Git source into the work volume')))
  })
}

async function copyGitCommit(repository, base, run, work, dependencyImage) {
  const name = `${run}-archive`
  const archive = spawn('git', ['-C', repository, 'archive', '--format=tar', base], {
    env: gitEnv,
    stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true, timeout: 120_000,
  })
  const unpack = spawn('docker', dockerArgs(['run', '--rm', '-i', '--name', name, '--label', `${label}=${run}`,
    ...isolated, ...bounded, ...volume(work, '/work'), '--entrypoint', 'tar', dependencyImage,
    '-xf', '-', '--no-same-owner', '--no-same-permissions', '-C', '/work']), {
    env: cleanEnv, stdio: ['pipe', 'ignore', 'ignore'], windowsHide: true, timeout: 120_000,
  })
  const hash = createHash('sha256')
  archive.stdout.on('data', chunk => hash.update(chunk))
  try { await Promise.all([commandExit(archive), commandExit(unpack), pipeline(archive.stdout, unpack.stdin)]) }
  catch (error) { archive.kill(); unpack.kill(); throw error }
  return hash.digest('hex')
}

/** Reuse the fixed checks and runtime sealer without using the AI publication workflow. */
async function runPackageBuild(config, paths, input, base, run) {
  const work = `${run}-work`, socketVolume = `${run}-socket`
  const database = `${run}-pg`, builder = `${run}-builder`, trial = `${run}-trial`
  const runLabel = ['--label', `${label}=${run}`]
  let retained = false
  const cleanup = (kind, name) => {
    try {
      if (owns(kind, name, run)) docker([kind, 'rm', ...(kind === 'container' ? ['-f', '-v'] : []), name])
    } catch { /* Missing or busy resources remain owned by this identifiable run. */ }
  }
  try {
    if (docker(['ps', '--filter', 'label=mobocom.engineering.build=1', '--format', '{{.Names}}'])) {
      throw new Error('Another isolated build is active on this engine')
    }
    docker(['volume', 'create', ...runLabel, work])
    docker(['volume', 'create', ...runLabel, socketVolume])
    docker(['run', '--rm', '--name', `${run}-init`, ...runLabel, ...disabled, ...bounded, '--user', '0:0', '--cap-add', 'CHOWN',
      ...volume(work, '/work'), '--entrypoint', 'node', config.dependencyImage, '-e', "require('node:fs').chownSync('/work',1000,1000)"])
    const sourceArchive = await copyGitCommit(config.repositoryPath, base, run, work, config.dependencyImage)
    docker(['run', '--rm', '--name', `${run}-prepare`, ...runLabel, ...isolated, ...bounded,
      ...bind(paths.tools, '/tools'), ...bind(paths.manifest, '/manifest'), ...volume(work, '/work'),
      '--entrypoint', 'node', config.dependencyImage, '/tools/materialize-package.cjs', input.directory])
    docker(['run', '-d', '--name', database, ...runLabel, '--pull', 'never', '--network', 'none',
      '--memory', '384m', '--cpus', '0.5', '--pids-limit', '128', '--env', 'POSTGRES_USER=engineering',
      '--env', 'POSTGRES_PASSWORD=isolated-fixture', '--env', 'POSTGRES_DB=engineering',
      ...volume(socketVolume, '/var/run/postgresql'), config.postgresImage, 'postgres', '-c', 'listen_addresses='])
    docker(['run', '-d', '--name', builder, ...runLabel, '--label', 'mobocom.engineering.build=1',
      ...isolated, '--memory', `${config.memoryMb}m`, '--memory-swap', `${config.memoryMb}m`, '--cpus', String(config.cpus), '--pids-limit', '512',
      '--tmpfs', '/tmp:rw,nosuid,nodev,size=256m', '--env', `BUILD_HEAP_MB=${config.heapMb}`, '--env', 'BUILD_DEADLINE_MS=1800000',
      ...volume(socketVolume, '/dbsocket'), ...bind(paths.tools, '/tools'), ...bind(paths.manifest, '/manifest'), ...volume(work, '/work'),
      '--entrypoint', 'node', config.dependencyImage, '/tools/validate.cjs', '--prepared-package-source'])
    if (!owns('container', builder, run)) throw new Error('Isolated checks or build failed before the owned container was ready')
    if (docker(['wait', builder], 1_940_000) !== '0') {
      const log = spawnSync('docker', dockerArgs(['logs', '--tail', '100', builder]), {
        env: cleanEnv, encoding: 'utf8', windowsHide: true, timeout: 20_000, maxBuffer: 1024 * 1024,
      })
      const text = (log.stdout || '') + (log.stderr || '')
      writeFileSync(paths.diagnosticFile, text, { mode: 0o600, flag: 'wx' })
      const lastCheck = text.match(/^Failed isolated check: (extensions|prisma|empty PostgreSQL migrations|generated route types|typecheck|source:check|arch:check|security:check|audit:check|production build)$/m)?.[1]
      throw new Error(`Isolated checks or build failed${lastCheck ? ` (${lastCheck})` : ''} in ${builder}`)
    }
    try {
      const result = docker(['run', '--rm', '--name', trial, ...runLabel, '--label', 'mobocom.engineering.build=1', ...isolated,
        '--memory', '1536m', '--memory-swap', '1536m', '--cpus', '1', '--pids-limit', '128',
        '--tmpfs', '/tmp:rw,nosuid,nodev,size=256m', ...volume(socketVolume, '/dbsocket', true),
        ...bind(paths.tools, '/tools'), ...volume(work, '/artifact', true),
        '--entrypoint', 'node', config.dependencyImage, '/tools/package-runtime-trial.cjs'], 75_000)
      if (result !== 'Package runtime and fixture database ready') throw new Error('Missing readiness evidence')
    } catch {
      throw new Error(`Package runtime trial failed in ${trial}; no receipt was issued`)
    }
    cleanup('container', database)
    cleanup('volume', socketVolume)
    const artifact = docker(['run', '--rm', '--name', `${run}-seal`, ...runLabel, ...isolated, ...bounded,
      ...bind(paths.tools, '/tools'), ...bind(paths.manifest, '/manifest'), ...volume(work, '/artifact', true),
      '--entrypoint', 'node', config.dependencyImage, '/tools/seal.cjs', input.directory], 240_000)
    if (!/^[a-f0-9]{64}$/.test(artifact)) throw new Error('No sealed runtime artifact was produced')
    retained = true
    return { artifact, sourceArchive, artifactVolume: work, run, runtimeTrial: 'ready' }
  } finally {
    for (const name of [database, builder, trial, `${run}-init`, `${run}-archive`, `${run}-prepare`, `${run}-seal`]) {
      cleanup('container', name)
    }
    cleanup('volume', socketVolume)
    if (!retained) cleanup('volume', work)
  }
}

function checkDependencyImage(image, expectedLock) {
  const lock = docker(['run', '--rm', ...isolated, ...bounded, '--entrypoint', 'node', image, '-e',
    "console.log(require('node:crypto').createHash('sha256').update(require('node:fs').readFileSync('/opt/deps/package-lock.json')).digest('hex'))"])
  if (lock !== expectedLock) throw new Error('Dependency image lock does not match the pinned commit')
}

function assertRetainedArtifact(run, artifact) {
  const filter = ['--filter', `label=${label}=${run}`]
  if (!owns('volume', artifact, run) || docker(['ps', '-a', ...filter, '--format', '{{.Names}}'])
    || docker(['volume', 'ls', ...filter, '--format', '{{.Name}}']) !== artifact) {
    throw new Error(`Package build resources for ${run} require operator inspection before issuing a receipt`)
  }
}

function resealRetainedPackageBuild(run, dependencyImage, sealTool) {
  if (!/^mc-pkg-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(run) ||
      !/^sha256:[a-f0-9]{64}$/.test(dependencyImage) || /[\r\n,]/.test(sealTool)) {
    throw new Error('Invalid pinned package artifact configuration')
  }
  const artifactVolume = `${run}-work`
  assertRetainedArtifact(run, artifactVolume)
  const digest = docker(['run', '--rm', ...isolated, ...bounded, ...volume(artifactVolume, '/artifact', true),
    ...bind(sealTool, '/seal.cjs'), '--entrypoint', 'node', dependencyImage, '/seal.cjs'], 240_000)
  assertRetainedArtifact(run, artifactVolume)
  return digest
}

module.exports = { runPackageBuild, checkDependencyImage, assertRetainedArtifact, resealRetainedPackageBuild }
