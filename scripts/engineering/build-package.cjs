const fs = require('node:fs/promises')
const path = require('node:path')
const os = require('node:os')
const { createHash, createPrivateKey, randomUUID, sign } = require('node:crypto')
const createSourceLoader = require('../connected-source-loader.cjs')
const { runPackageBuild, checkDependencyImage, assertRetainedArtifact } = require('./package-build-containers.cjs')
const { pinnedGit, validDestination, privateFile, readStdinJson } = require('./package-host-input.cjs')

const NODE_ROOT = path.resolve(__dirname, '../..')
const TOOLS = ['materialize-package.cjs', 'validate.cjs', 'package-runtime-trial.cjs', 'seal.cjs']
const digest = value => createHash('sha256').update(value).digest('hex')
const imageId = /^sha256:[a-f0-9]{64}$/

async function configuration(file) {
  const config = JSON.parse((await privateFile(file, 8192)).toString('utf8'))
  if (!validDestination(config) || !imageId.test(config.dependencyImage ?? '') || !imageId.test(config.postgresImage ?? '') ||
      typeof config.keyFile !== 'string' || !path.isAbsolute(config.keyFile) ||
      !Number.isInteger(config.memoryMb) || config.memoryMb < 4096 || config.memoryMb > 16384 ||
      !Number.isInteger(config.heapMb) || config.heapMb < 2048 || config.heapMb > config.memoryMb - 256 ||
      !Number.isFinite(config.cpus) || config.cpus < 1 || config.cpus > 8) throw new Error('Invalid pinned package builder configuration')
  return config
}

async function stageInput(input, directory) {
  const tools = path.join(directory, 'tools')
  const manifest = path.join(directory, 'manifest')
  if (/[\r\n,]/.test(directory)) throw new Error('The scratch path is incompatible with container mounts')
  await Promise.all([fs.mkdir(tools, { mode: 0o755 }), fs.mkdir(path.join(manifest, 'package'), { recursive: true, mode: 0o755 })])
  const toolDigests = {}
  for (const file of TOOLS) {
    const bytes = await fs.readFile(path.join(__dirname, file))
    toolDigests[file] = digest(bytes)
    await fs.writeFile(path.join(tools, file), bytes, { mode: 0o644, flag: 'wx' })
  }
  const changed = []
  for (const [file, bytes] of input.files) {
    const filename = path.join(manifest, 'package', ...file.split('/'))
    await fs.mkdir(path.dirname(filename), { recursive: true, mode: 0o755 })
    await fs.writeFile(filename, bytes, { mode: 0o644, flag: 'wx' })
    changed.push(`${input.directory}/${file}`)
  }
  await fs.writeFile(path.join(manifest, 'changes.json'), JSON.stringify(changed.sort()), { mode: 0o644, flag: 'wx' })
  return { tools, manifest, toolDigests }
}

async function main() {
  const [filename, ...extra] = process.argv.slice(2)
  if (!filename || extra.length) throw new Error('Pass the trusted package builder configuration path and send the input on stdin')
  const file = path.resolve(filename)
  const config = await configuration(file)
  const key = createPrivateKey(await privateFile(config.keyFile, 2048))
  if (key.asymmetricKeyType !== 'ed25519') throw new Error('Package build issuer requires an Ed25519 private key')
  const raw = await readStdinJson()
  process.chdir(NODE_ROOT)
  const { readBuildInputBundle } = createSourceLoader()('src/modules/packages/domain/build-input.ts')
  const input = readBuildInputBundle(raw, { repo: config.repo, branch: config.branch, target: config.target })
  const base = pinnedGit(config, ['rev-parse', '--verify', `refs/heads/${config.branch}^{commit}`]).toString('ascii').trim()
  if (!/^[a-f0-9]{40}$/.test(base)) throw new Error('The pinned Git branch has no valid commit')
  const dependencies = digest(pinnedGit(config, ['show', `${base}:package-lock.json`]))
  const run = 'mc-pkg-' + randomUUID()
  const lock = path.join(path.dirname(file), '.package-build.lock')
  await fs.writeFile(lock, run + '\n', { mode: 0o600, flag: 'wx' })
  let directory
  try {
    checkDependencyImage(config.dependencyImage, dependencies)
    directory = await fs.mkdtemp(path.join(os.tmpdir(), 'mobocom-package-build-'))
    const paths = { ...await stageInput(input, directory), diagnosticFile: path.join(path.dirname(file), `${run}-builder.log`) }
    const result = await runPackageBuild(config, paths, input, base, run)
    assertRetainedArtifact(result.run, result.artifactVolume)
    const claims = { profile: 'mobocom.package-isolated-build.v1', reviewed: input.reviewed,
      base, artifact: result.artifact, dependencies, validatedAt: new Date().toISOString() }
    const payload = Buffer.from(JSON.stringify(claims)).toString('base64url')
    const receipt = payload + '.' + sign(null, Buffer.from(payload, 'ascii'), key).toString('base64url')
    const report = JSON.stringify({
      receipt, ...claims, artifactVolume: result.artifactVolume, run, sourceArchive: result.sourceArchive,
      packageFingerprint: input.fingerprint, dependencyImage: config.dependencyImage, postgresImage: config.postgresImage,
      tools: paths.toolDigests, runtimeTrial: result.runtimeTrial,
    }) + '\n'
    await fs.writeFile(path.join(path.dirname(file), `${run}-receipt.json`), report, { mode: 0o600, flag: 'wx' })
    process.stdout.write(report)
  } finally {
    if (directory) await fs.rm(directory, { recursive: true, force: true })
    await fs.unlink(lock)
  }
}

main().catch(error => {
  const known = typeof error.message === 'string' && /^(?:Use an owner-only|Invalid pinned|Package build issuer|Package input exceeds|The pinned|Dependency image lock|Another isolated build|Isolated checks or build failed|Package runtime trial failed|No sealed|Pass the trusted|The scratch path|Package build resources)/.test(error.message)
  console.error(known ? error.message : 'Package build stopped before issuing a receipt.')
  process.exitCode = 1
})
