const path = require('node:path')
const { createHash } = require('node:crypto')
const createSourceLoader = require('../connected-source-loader.cjs')
const { pinnedGit, validDestination, privateFile, readStdinJson } = require('./package-host-input.cjs')
const { resealRetainedPackageBuild } = require('./package-build-containers.cjs')

const sha = /^[a-f0-9]{40}$/
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })

function assertHead(config, commit) {
  const current = pinnedGit(config, ['rev-parse', '--verify', `refs/heads/${config.branch}^{commit}`]).toString('ascii').trim()
  if (current !== commit) throw new Error('The candidate is not the current pinned branch commit')
}

function assertBase(config, base, commit, directory) {
  if (base === commit) return
  const header = pinnedGit(config, ['cat-file', 'commit', commit]).toString('utf8').split('\n\n', 1)[0]
  const parents = header.split('\n').filter(line => line.startsWith('parent '))
  if (parents.length !== 1 || parents[0] !== `parent ${base}`) throw new Error('The candidate must directly follow the tested base')
  const diff = pinnedGit(config, ['diff-tree', '--no-commit-id', '--name-only', '--no-renames', '--ignore-submodules=none',
    '--no-ext-diff', '--no-relative', '-r', '-z', base, commit])
  const changedPaths = decoder.decode(diff).split('\0').filter(Boolean)
  if (changedPaths.some(name => !name.startsWith(`${directory}/`))) throw new Error('The candidate changes paths outside the reviewed package')
}

function readPackageTree(config, commit, input) {
  const directories = new Set()
  for (const name of input.files.keys()) {
    let parent = path.posix.dirname(name)
    while (parent !== '.') {
      directories.add(parent)
      parent = path.posix.dirname(parent)
    }
  }
  const raw = pinnedGit(config, ['ls-tree', '-r', '-t', '-z', '--full-tree', `${commit}:${input.directory}`])
  const expectedFiles = new Map(input.files)
  const files = []
  for (const entry of decoder.decode(raw).split('\0').filter(Boolean)) {
    const parsed = /^(100644 blob|040000 tree) ([a-f0-9]{40})\t([^\r\n\t]+)$/.exec(entry)
    if (!parsed) throw new Error('The candidate has unsupported package entries')
    const [, type, id, name] = parsed
    if (type === '040000 tree' && directories.delete(name)) continue
    const bytes = type === '100644 blob' && expectedFiles.get(name)
    if (!bytes) throw new Error('The candidate has unreviewed package entries')
    expectedFiles.delete(name)
    files.push({ id, bytes })
  }
  if (expectedFiles.size || directories.size) throw new Error('The candidate is missing reviewed package files')
  return files
}

function assertPackageBytes(config, files) {
  const blobs = pinnedGit(config, ['cat-file', '--batch'], files.map(file => file.id + '\n').join(''))
  let offset = 0
  for (const { id, bytes } of files) {
    const header = Buffer.from(`${id} blob ${bytes.length}\n`, 'ascii')
    const end = offset + header.length + bytes.length
    if (!blobs.subarray(offset, offset + header.length).equals(header) ||
        !blobs.subarray(offset + header.length, end).equals(bytes) || blobs[end] !== 10) {
      throw new Error('The candidate bytes differ from the signed review')
    }
    offset = end + 1
  }
  if (offset !== blobs.length) throw new Error('Unexpected candidate Git data')
}

function verifyPackageSource(config, request) {
  if (!validDestination(config) || typeof config.publicKey !== 'string' || config.publicKey.length > 256 ||
      typeof request?.commit !== 'string' || !sha.test(request.commit)) {
    throw new Error('Invalid pinned package candidate configuration or commit')
  }
  const load = createSourceLoader()
  const { readBuildInputBundle } = load('src/modules/packages/domain/build-input.ts')
  const { verifyPackageBuildProof } = load('src/modules/packages/server/code-apply/build-proof.ts')
  const input = readBuildInputBundle(request.bundle, config)
  const proof = verifyPackageBuildProof(request.receipt, config.publicKey, input.reviewed)
  assertHead(config, request.commit)
  assertBase(config, proof.base, request.commit, input.directory)
  assertPackageBytes(config, readPackageTree(config, request.commit, input))
  const lockHash = createHash('sha256').update(pinnedGit(config, ['show', `${request.commit}:package-lock.json`])).digest('hex')
  if (lockHash !== proof.dependencies) throw new Error('The candidate dependency lock differs from the signed build')
  const tree = pinnedGit(config, ['rev-parse', '--verify', `${request.commit}^{tree}`]).toString('ascii').trim()
  if (!sha.test(tree)) throw new Error('Invalid candidate Git tree')
  return { ...proof, commit: request.commit, tree, reviewed: input.reviewed, target: config.target, packageId: input.manifest.id }
}

async function main() {
  const [filename, ...extra] = process.argv.slice(2)
  if (!filename || extra.length) throw new Error('Pass the trusted package candidate configuration path and send the input on stdin')
  const config = JSON.parse((await privateFile(path.resolve(filename), 8192)).toString('utf8'))
  const request = await readStdinJson()
  process.chdir(path.resolve(__dirname, '../..'))
  const candidate = verifyPackageSource(config, request)
  const artifact = resealRetainedPackageBuild(request.run, config.dependencyImage, path.join(__dirname, 'seal.cjs'))
  if (artifact !== candidate.artifact) throw new Error('The retained artifact differs from the signed build')
  assertHead(config, candidate.commit)
  process.stdout.write(JSON.stringify({ ...candidate, run: request.run }) + '\n')
}

if (require.main === module) main().catch(error => {
  const safe = typeof error.message === 'string' && /^(?:Pass the trusted|Use an owner-only|Package input exceeds|Invalid pinned|The candidate|The retained|The package|Package build resources|Unexpected candidate)/.test(error.message)
  console.error(safe ? error.message : 'Package candidate could not be verified')
  process.exitCode = 1
})

module.exports = { assertHead, verifyPackageSource }
