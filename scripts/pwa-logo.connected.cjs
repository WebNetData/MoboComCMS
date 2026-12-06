// Real icon renders using disposable PostgreSQL settings and private temporary storage.
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { mkdir, mkdtemp, rm, truncate, writeFile } = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { PrismaClient } = require('@prisma/client')
const sharp = require('sharp')
const sourceLoader = require('./connected-source-loader.cjs')

const database = URL.canParse(process.env.DATABASE_URL) ? new URL(process.env.DATABASE_URL) : null
assert.ok(database?.protocol === 'postgresql:' && /^\/mobocom_pwa_test_[a-z0-9_]+$/.test(database.pathname),
  'Use a disposable mobocom_pwa_test_* PostgreSQL database')
const db = new PrismaClient()
const load = sourceLoader({ '@/platform/database/prisma': { db } })
const { GET } = load('src/app/pwa-icon/[size]/route.ts')
const { defaultSite } = load('src/modules/site/config/defaults.ts')
const key = 'site.config.v1'
const cwd = process.cwd()
const sizeLimit = 15 * 1024 * 1024
let scratch
let ownsSetting = false

async function setLogo(logo) {
  const value = JSON.stringify({ ...defaultSite, logo })
  await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } })
}

function getIcon(size, maskable = false) {
  return GET(new Request(`https://site.example.invalid/pwa-icon/${size}${maskable ? '?maskable=1' : ''}`),
    { params: Promise.resolve({ size: String(size) }) })
}

async function pngBytes(size, maskable) {
  const response = await getIcon(size, maskable)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('content-type'), 'image/png')
  const bytes = Buffer.from(await response.arrayBuffer())
  const meta = await sharp(bytes).metadata()
  assert.deepEqual([meta.width, meta.height], [size, size])
  return bytes
}

async function main() {
  assert.equal(await db.setting.count({ where: { key } }), 0, 'Use an unseeded PWA fixture database')
  ownsSetting = true
  scratch = await mkdtemp(path.join(os.tmpdir(), 'mobocom-pwa-test-'))
  await mkdir(path.join(scratch, 'public'), { recursive: true })
  await mkdir(path.join(scratch, 'storage', 'covers'), { recursive: true })
  process.chdir(scratch)
  const name = `${randomUUID()}.png`
  const image = await sharp({ create: { width: 32, height: 32, channels: 3, background: '#208060' } }).png().toBuffer()
  await writeFile(path.join('public', 'sample.png'), image)
  await writeFile(path.join('storage', 'covers', name), image)
  await setLogo('')
  const fallback = await pngBytes(192)
  assert.equal((await getIcon(193)).status, 404)

  await setLogo('/sample.png')
  const staticIcon = await pngBytes(192)
  assert.notDeepEqual(staticIcon, fallback)
  await setLogo(`/api/media/covers/${name}`)
  assert.deepEqual(await pngBytes(192), staticIcon)
  const safe = await sharp(await pngBytes(512, true)).raw().toBuffer({ resolveWithObject: true })
  assert.deepEqual([...safe.data.subarray(0, 3)], [255, 255, 255])
  const center = (256 * safe.info.width + 256) * safe.info.channels
  assert.deepEqual([...safe.data.subarray(center, center + 3)], [32, 128, 96])

  await truncate(path.join('public', 'sample.png'), sizeLimit + 1)
  await setLogo('/sample.png')
  assert.deepEqual(await pngBytes(192), fallback)
  await setLogo('https://127.0.0.1/logo.png')
  assert.deepEqual(await pngBytes(192), fallback)
  await setLogo('/missing.png')
  assert.deepEqual(await pngBytes(192), fallback)
  console.log('PWA icon: bounded public files and covers, maskable padding, private-host refusal and monogram fallbacks passed')
}

main().catch((error) => { console.error(error); process.exitCode = 1 }).finally(async () => {
  process.chdir(cwd)
  try {
    if (ownsSetting) await db.setting.deleteMany({ where: { key } })
    if (scratch && path.dirname(scratch) === path.resolve(os.tmpdir()) && path.basename(scratch).startsWith('mobocom-pwa-test-')) {
      await rm(scratch, { recursive: true, force: true })
    }
  } finally { await db.$disconnect() }
})
