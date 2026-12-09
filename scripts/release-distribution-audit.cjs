// Publisher-side evidence for a specific signed release and an optional installed npm tree.
const fs = require('node:fs/promises')
const { constants } = require('node:fs')
const { createHash } = require('node:crypto')
const os = require('node:os')
const path = require('node:path')
const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const { verifyPackage } = require('./release-package.cjs')

const exec = promisify(execFile)
const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3')
const noticeName = /^(?:licen[cs]es?|notices?|copying|copyright|third[-_ ]party(?:[-_ ](?:licen[cs]es?|notices?))?)(?:[._ -].*)?$/i
const scriptOrSourceMap = /\.(?:[cm]?[jt]s|[jt]sx)(?:\.map)?$/i

function isNoticeDocument(name) {
  return noticeName.test(name) && !scriptOrSourceMap.test(name)
}

const fontFile = /\.(?:woff2?|ttf|otf|eot)$/i
const fontNotices = {
  inter: 'public/fonts/Inter-LICENSE.txt',
  vazirmatn: 'public/fonts/Vazirmatn-LICENSE.txt',
  editor: 'public/fonts/editor/LICENSES.md',
}
const namedNotices = new Set([...Object.values(fontNotices), 'docs/map-data.md'])
const specValidationReport = /^docs\/specs\/.+-validation-\d{4}-\d{2}-\d{2}\.json$/
// The hashed names are declared in src/app/fonts.css. A new subset needs attribution evidence.
const interSubsets = new Set([
  'ba9851c3c22cd980-s.woff2', '21350d82a1f187e9-s.woff2', 'c5fe6dc8356a8c31-s.woff2',
  '19cfc7226ec3afaa-s.woff2', 'df0a9ae256c0569c-s.woff2', '8e9860b6e62d6359-s.woff2',
  'e4af272ccee01ff0-s.p.woff2',
])
const vazirmatnSubsets = new Set([
  '1abbc144918f74fd-s.p.woff2', '17cf9497af825577-s.woff2', '8c96cc4bd2a39381-s.woff2',
])

function licenseEvidence(raw) {
  // npm may supply the legacy object form in an installed manifest.
  const declared = raw && typeof raw === 'object' ? raw.type : raw
  const license = typeof declared === 'string' && declared.trim() ? declared.trim() : null
  let review = null
  if (!license) review = 'missing-license'
  else if (/\b(?:SEE LICENSE IN|UNLICENSED|LicenseRef-)/i.test(license)) review = 'license-reference'
  else if (/\b(?:A?GPL|LGPL|MPL|EUPL|OSL)-/i.test(license)) review = 'copyleft-review'
  return { license, review }
}

function buildDependencyInventory(lock, installed = null) {
  if (![2, 3].includes(lock?.lockfileVersion) || !lock.packages?.['']) {
    throw Error('A supported npm package-lock inventory is required')
  }
  const lockedDependencies = Object.entries(lock.packages)
    .filter(([packagePath]) => packagePath.startsWith('node_modules/'))
    .sort(([a], [b]) => a.localeCompare(b, 'en'))
    .map(([packagePath, row]) => ({
      path: packagePath,
      name: row.name || packagePath.split('node_modules/').at(-1),
      version: row.version || null,
      scope: row.dev ? 'build-only' : 'production',
      optional: row.optional === true || row.devOptional === true,
      os: row.os || [],
      cpu: row.cpu || [],
      libc: row.libc || [],
      ...licenseEvidence(row.license),
    }))
  const byPath = new Map(lockedDependencies.map(row => [row.path, row]))
  const installedDependencies = installed?.map(row => {
    const expected = byPath.get(row.path)
    return {
      ...row,
      ...licenseEvidence(row.license),
      scope: expected?.scope || 'unclassified',
      lockStatus: !expected ? 'missing' : expected.version !== row.version ? 'version-mismatch' : 'matched',
    }
  }) ?? null
  return { lockedDependencies, installedDependencies }
}

function fontNotice(file) {
  const name = path.posix.basename(file)
  if (file.startsWith('public/fonts/editor/')) return fontNotices.editor
  if (interSubsets.has(name) || /^Inter[-.]/i.test(name)) return fontNotices.inter
  if (vazirmatnSubsets.has(name) || /^Vazirmatn[-.]/i.test(name)) return fontNotices.vazirmatn
  return null
}

function identifyAssets(files) {
  const notices = [], fonts = [], flags = [], otherAssets = []
  const present = new Set(files.map(row => row.path))
  const shippedNotice = candidate => present.has(candidate) ? candidate : null
  for (const file of files) {
    if (namedNotices.has(file.path) || file.path.startsWith('public/core/licenses/') ||
        (!specValidationReport.test(file.path) && isNoticeDocument(path.posix.basename(file.path)))) notices.push(file)
    else if (fontFile.test(file.path)) fonts.push({ ...file, notice: shippedNotice(fontNotice(file.path)) })
    else if (file.path.startsWith('public/flags/')) flags.push({ ...file, notice: shippedNotice('public/flags/LICENSE.txt') })
    else if (file.path.startsWith('public/')) otherAssets.push(file)
  }
  return { notices, fonts, flags, otherAssets }
}

const MAX_NOTICE_BYTES = 1024 * 1024

async function hashNotice(location, name) {
  const file = path.join(location, name)
  const before = await fs.lstat(file)
  if (!before.isFile()) return { name, status: 'not-regular' }
  const sameFile = (a, b) => a.isFile() && b.isFile() &&
    a.dev === b.dev && a.ino === b.ino && a.size === b.size &&
    a.mtimeMs === b.mtimeMs && a.ctimeMs === b.ctimeMs
  const handle = await fs.open(file,
    constants.O_RDONLY | (constants.O_NOFOLLOW || 0) | (constants.O_NONBLOCK || 0))
  try {
    const stat = await handle.stat()
    if (!sameFile(before, stat)) throw Error('Installed notice changed during inventory')
    if (stat.size > MAX_NOTICE_BYTES) return { name, bytes: stat.size, status: 'size-limit' }
    const buffer = Buffer.alloc(stat.size + 1)
    let offset = 0
    while (offset < buffer.length) {
      const { bytesRead } = await handle.read(buffer, offset, buffer.length - offset, offset)
      if (!bytesRead) break
      offset += bytesRead
    }
    const after = await handle.stat()
    if (offset !== stat.size || !sameFile(stat, after) || !sameFile(after, await fs.lstat(file))) {
      throw Error('Installed notice changed during inventory')
    }
    return { name, bytes: offset, sha256: createHash('sha256').update(buffer.subarray(0, offset)).digest('hex'), status: offset ? 'hashed' : 'empty' }
  } finally {
    await handle.close()
  }
}

async function observeNotices(location, rawLicense) {
  const { license } = licenseEvidence(rawLicense)
  const reference = /^SEE LICENSE IN\s+(.+)$/i.exec(license || '')?.[1]
  // Use the entry's exact stored name on every platform and keep references inside the package root.
  const supported = reference && /^[a-z0-9][a-z0-9._ -]{0,127}$/i.test(reference) && !scriptOrSourceMap.test(reference)
  const entries = await fs.readdir(location, { withFileTypes: true })
  const notices = entries.filter(file => file.isFile() && isNoticeDocument(file.name)).map(file => file.name).sort()
  const candidates = entries.filter(file => isNoticeDocument(file.name) || (supported && file.name === reference))
  const noticeEvidence = []
  for (const file of candidates.sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
    noticeEvidence.push(file.isFile() ? await hashNotice(location, file.name) : { name: file.name, status: 'not-regular' })
  }
  const exact = noticeEvidence.find(file => file.name === reference)
  const licenseReference = reference ? {
    status: !supported ? 'unsupported' : exact?.status || 'missing-or-not-regular',
    ...(supported ? { name: reference } : {}),
  } : null
  return { notices, noticeEvidence, licenseReference }
}

async function installedTree(nodeModules) {
  const packages = []
  const junctions = []
  async function visit(directory, prefix, required = false) {
    const entries = await fs.readdir(directory, { withFileTypes: true }).catch(error => {
      if (!required && error.code === 'ENOENT') return []
      throw error
    })
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
      if (entry.name.startsWith('.')) continue
      const location = path.join(directory, entry.name)
      const packagePath = prefix + entry.name
      if (entry.isSymbolicLink()) { junctions.push(packagePath); continue }
      if (!entry.isDirectory()) continue
      if (entry.name.startsWith('@')) { await visit(location, packagePath + '/'); continue }
      const manifestFile = path.join(location, 'package.json')
      const manifestInfo = await fs.lstat(manifestFile).catch(error => {
        if (error.code === 'ENOENT') return null
        throw error
      })
      if (manifestInfo?.isSymbolicLink()) junctions.push(packagePath + '/package.json')
      if (!manifestInfo?.isFile()) continue
      const manifest = JSON.parse(await fs.readFile(manifestFile, 'utf8'))
      packages.push({
        path: packagePath, name: manifest.name || entry.name, version: manifest.version || null,
        license: manifest.license, ...await observeNotices(location, manifest.license),
      })
      const nested = path.join(location, 'node_modules')
      const info = await fs.lstat(nested).catch(error => {
        if (error.code === 'ENOENT') return null
        throw error
      })
      if (info?.isSymbolicLink()) junctions.push(packagePath + '/node_modules')
      if (info?.isDirectory()) await visit(nested, packagePath + '/node_modules/')
    }
  }
  if (!(await fs.lstat(nodeModules)).isDirectory()) throw Error('Expected an installed node_modules directory')
  await visit(nodeModules, 'node_modules/', true)
  return { packages, junctions }
}

async function distributionAudit(releaseFile, publicKeyFile, nodeModules) {
  const tempRoot = await fs.realpath(os.tmpdir())
  const stage = await fs.mkdtemp(path.join(tempRoot, 'mobocom-release-inventory-'))
  try {
    const payload = path.join(stage, 'payload.tar.gz')
    const release = await verifyPackage(releaseFile, await fs.readFile(publicKeyFile), payload)
    const { stdout } = await exec(python, [path.join(__dirname, 'release-distribution-inventory.py'), payload], {
      maxBuffer: 32 * 1024 ** 2,
      timeout: 300_000,
      windowsHide: true,
    })
    const { files, manifests } = JSON.parse(stdout)
    const packageManifest = manifests['package.json']
    const lock = manifests['package-lock.json']
    if (packageManifest.version !== release.version || lock.packages?.['']?.version !== release.version ||
        packageManifest.name !== lock.packages?.['']?.name) throw Error('Signed release package and lock identity do not match')
    const installed = nodeModules ? await installedTree(nodeModules) : null
    const dependencies = buildDependencyInventory(lock, installed?.packages)
    return {
      format: 1,
      release,
      archiveFiles: files,
      assets: identifyAssets(files),
      lockfileVersion: lock.lockfileVersion,
      ...dependencies,
      installedObservation: installed ? {
        platform: process.platform, arch: process.arch, skippedLinks: installed.junctions,
      } : null,
    }
  } finally {
    if (path.dirname(stage) === tempRoot && path.basename(stage).startsWith('mobocom-release-inventory-')) {
      await fs.rm(stage, { recursive: true, force: true })
    }
  }
}

module.exports = { buildDependencyInventory, identifyAssets, distributionAudit, installedTree }
if (require.main === module) {
  const [releaseFile, publicKeyFile, nodeModules, extra] = process.argv.slice(2)
  if (!releaseFile || !publicKeyFile || extra) {
    console.error('Usage: node scripts/release-distribution-audit.cjs <release.mbrelease> <public-key.pem> [node_modules]')
    process.exitCode = 1
  } else {
    distributionAudit(releaseFile, publicKeyFile, nodeModules).then(report => {
      console.log(JSON.stringify(report, null, 2))
    }).catch(() => {
      console.error('Release inventory refused. Check the trusted key, signed release, Python and optional installed tree.')
      process.exitCode = 1
    })
  }
}
