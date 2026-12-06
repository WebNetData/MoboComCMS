// Real account guards and local storage. Use a disposable PostgreSQL database and isolated app directory.
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { mkdir, mkdtemp, readdir, rm } = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')
const { encode } = require('next-auth/jwt')
const sourceLoader = require('./connected-source-loader.cjs')

const database = URL.canParse(process.env.DATABASE_URL) ? new URL(process.env.DATABASE_URL) : null
assert.ok(database?.protocol === 'postgresql:' && /^\/mobocom_upload_test_[a-z0-9_]+$/.test(database.pathname),
  'Use a disposable mobocom_upload_test_* PostgreSQL database')
assert.ok(process.env.NEXTAUTH_SECRET)
const db = new PrismaClient()
const load = sourceLoader({ '@/platform/database/prisma': { db } })
const community = load('src/modules/community/server/http/routes.ts')
const forum = load('src/modules/forum/server/http/public.ts')
const email = `profile-upload-${randomUUID()}@example.invalid`
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==', 'base64')
const priorCwd = process.cwd()
let scratch
let userId

function request(route, body, cookie, headers = {}) {
  return new NextRequest(`https://localhost${route}`, { method: 'POST', body,
    headers: { ...headers, ...(cookie ? { cookie } : {}) }, duplex: 'half',
  })
}

async function main() {
  scratch = await mkdtemp(path.join(os.tmpdir(), 'mobocom-upload-test-'))
  process.chdir(scratch)
  const member = await db.user.create({ data: { email, passwordHash: '!', role: 'CUSTOMER' } })
  userId = member.id
  const token = await encode({ token: { uid: String(member.id), authAt: Date.now() }, secret: process.env.NEXTAUTH_SECRET })
  const cookie = `__Secure-next-auth.session-token=${token}`
  const forumState = 'extension.forum.state.v1'
  assert.equal(await db.setting.count({ where: { key: forumState } }), 0, 'Use an unseeded fixture database')
  await db.setting.create({ data: { key: forumState, value: JSON.stringify({ enabled: false, settings: {} }) } })
  try {
    assert.equal((await forum.POST_upload(request('/api/forum/upload', new FormData(), cookie))).status, 404)
  } finally { await db.setting.delete({ where: { key: forumState } }) }
  const types = [
    { folder: 'profile', route: '/api/profile/media', limit: 5 * 1024 * 1024, post: community.POST_media, get: community.GET_media, param: 'name' },
    { folder: 'forum', route: '/api/forum/upload', limit: 4 * 1024 * 1024, post: forum.POST_upload, get: forum.GET_media, param: 'file' },
  ]
  for (const { folder, route, limit, post, get, param } of types) {
    const uploads = path.join(scratch, 'storage', folder)
    await mkdir(uploads, { recursive: true })
    const headers = { 'content-type': 'multipart/form-data; boundary=fixture' }
    const plain = 'fixture'
    assert.equal((await post(request(route, plain, null, headers))).status, 401)
    assert.equal((await post(request(route, plain, cookie, { ...headers, 'content-length': String(limit + 1) }))).status, 413)
    for (const streamHeaders of [headers, { ...headers, 'content-length': '128' }]) {
      let cancelled = false
      const body = new ReadableStream({
        start(controller) { controller.enqueue(Buffer.alloc(limit)); controller.enqueue(Buffer.alloc(1)) },
        cancel() { cancelled = true },
      })
      assert.equal((await post(request(route, body, cookie, streamHeaders))).status, 413)
      assert.equal(cancelled, true)
    }
    const aborted = new ReadableStream({ start(controller) { controller.error(new Error('Fixture stream interrupted')) } })
    assert.equal((await post(request(route, aborted, cookie, headers))).status, 400)
    assert.deepEqual(await readdir(uploads), [])

    const form = new FormData()
    form.append('file', new Blob([png], { type: 'image/png' }), 'fixture.png')
    const response = await post(request(route, form, cookie))
    assert.equal(response.status, 200)
    const { url } = await response.json()
    assert.match(url, new RegExp(`^/api/${folder}/media/[a-f0-9-]{36}\\.png$`))
    const [file] = await readdir(uploads)
    const fetched = await get(new NextRequest(`https://localhost${url}`), { params: Promise.resolve({ [param]: file }) })
    assert.equal(fetched.status, 200)
    assert.equal(fetched.headers.get('content-type'), 'image/png')
    assert.deepEqual(Buffer.from(await fetched.arrayBuffer()), png)
  }
  console.log('Profile uploads: guest denial, length and stream caps, cancellation and actual PNG storage/read passed')
}

main().catch((error) => { console.error(error); process.exitCode = 1 }).finally(async () => {
  process.chdir(priorCwd)
  try {
    if (userId) {
      await db.forumProfile.deleteMany({ where: { userId } })
      await db.user.deleteMany({ where: { id: userId } })
    }
    if (scratch && path.dirname(scratch) === path.resolve(os.tmpdir()) && path.basename(scratch).startsWith('mobocom-upload-test-')) {
      await rm(scratch, { recursive: true, force: true })
    }
  } finally { await db.$disconnect() }
})
