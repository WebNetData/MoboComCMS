const assert = require('node:assert/strict')
const test = require('node:test')
const loader = require('./connected-source-loader.cjs')
const common = {
  action: 'CREATE',
  operationId: 'job',
  observe: true,
  resourceId: '100',
  resourceName: 'owned',
  namespace: 'binding',
  name: 'example.org',
  config: { node: 'alpha' },
}
function drivers(request) {
  const load = loader({ '@/modules/hosting/server/drivers/http': { hostingRequest: request } })
  return (name) => load('src/modules/hosting/server/drivers/' + name + '.ts')
}
const json = (data) => ({ status: 200, text: JSON.stringify(data) })
test('Hetzner inspection checks marker, id, current capacity, PTR and backup configuration', async () => {
  const server = {
    id: 100,
    name: 'owned',
    labels: { mobocom: 'binding' },
    status: 'running',
    server_type: { name: 'small', memory: 2, cores: 1 },
    public_net: { ipv4: { dns_ptr: 'host.example.org' } },
    backup_window: '01-05',
  }
  const { hetznerOperation } = drivers(async (url, opts) => {
    assert.equal(opts.method, 'GET')
    return json({ server })
  })('compute-operations/hetzner')
  const read = () => hetznerOperation({}, common, '', true)
  const { reading } = await read()
  assert.equal(reading.memoryMB, 2048)
  assert.equal(reading.automaticBackup, true)
  assert.equal(reading.reverseDns, 'host.example.org')
  server.id = 200
  assert.equal((await read()).reading, undefined)
  server.id = 100
  server.labels.mobocom = 'other'
  assert.equal((await read()).reading, undefined)
})
test('Proxmox inspection counts stored snapshots only and refuses another tenant', async () => {
  const { proxmoxOperation } = drivers(async (url, opts) => {
    assert.equal(opts.method, 'GET')
    return json({
      data: url.endsWith('/snapshot')
        ? [{ name: 'current' }, { name: 'yesterday' }]
        : url.endsWith('/config')
          ? { description: 'binding' }
          : [{ name: 'owned', node: 'alpha', vmid: 100, status: 'running', uptime: 3600 }],
    })
  })('compute-operations/proxmox')
  const read = (namespace) =>
    proxmoxOperation({ url: 'https://pve.example.org:8006' }, { ...common, namespace }, '', true)
  assert.equal((await read('binding')).reading.snapshots, 1)
  assert.equal((await read('binding')).reading.uptimeSeconds, 3600)
  assert.equal((await read('other')).reading, undefined)
})
test('WHM account read requires exact owner and domain and does not leak credentials', async () => {
  const { whmOperation } = drivers(async (url, opts) => {
    assert.equal(opts.method, 'GET')
    return json({
      metadata: { result: 1 },
      data: {
        acct: [{ user: 'acct', domain: 'example.org', owner: 'owner', suspended: 0, diskused: '30M', plan: 'small' }],
      },
    })
  })('whm-operations')
  const read = (username) =>
    whmOperation(
      { username, url: 'https://whm.example.org:2087', config: {} },
      { ...common, username: 'acct', resourceId: 'acct', password: 'fixture' },
      true,
    )
  const result = await read('owner')
  assert.equal(result.reading.diskUsed, '30M')
  assert(!JSON.stringify(result).includes('fixture'))
  assert.equal((await read('different')).reading, undefined)
})
test('Joker inspects the exact domain, logs out, and never requests renewal', async () => {
  const calls = []
  const { jokerOperation } = drivers(async (url) => {
    const op = url.split('/').at(-1)
    calls.push(op)
    return { status: 200, text: 'Result: ACK\nAuth-Sid: synthetic\n\nexample.org 2030-01-01' }
  })('joker-operations')
  const read = (name) => jokerOperation({ config: {} }, { ...common, action: 'REGISTER', name }, '', true)
  assert.equal((await read('example.org')).reading.expiresAt, '2030-01-01T00:00:00.000Z')
  assert.equal((await read('other.org')).reading, undefined)
  assert.deepEqual(calls, ['login', 'query-domain-list', 'logout', 'login', 'query-domain-list', 'logout'])
})

test('compute writes require owned resources and independent confirmation', async () => {
  const server = {
    id: 100,
    name: 'owned',
    labels: { mobocom: 'binding' },
    status: 'off',
    server_type: { name: 'a', architecture: 'x86', memory: 2, cores: 2, disk: 20 },
  }
  const commands = []
  const { hetznerOperation } = drivers(async (url, opts) => {
    if (opts.method === 'POST') {
      commands.push({ url, body: JSON.parse(opts.body) })
      return json({ action: { id: 77 } })
    }
    if (url.includes('server_types?')) return json({ server_types: [{ ...server.server_type, name: 'b', memory: 4 }] })
    if (url.endsWith('/actions/77')) return json({ action: { status: 'success' } })
    return json({ server })
  })('compute-operations/hetzner')
  const run = (action, inspect = false) =>
    hetznerOperation({}, { ...common, observe: false, action, plan: 'b' }, inspect ? '77' : '', inspect)
  assert.equal((await run('SNAPSHOT')).state, 'PENDING')
  assert.equal((await run('SNAPSHOT', true)).state, 'DONE')
  assert.equal((await run('ENABLE_BACKUP')).state, 'PENDING')
  assert.equal((await run('ENABLE_BACKUP', true)).state, 'UNKNOWN')
  server.backup_window = '01-05'
  assert.equal((await run('ENABLE_BACKUP', true)).state, 'DONE')
  assert.equal((await run('SYNC_PLAN')).state, 'PENDING')
  assert.equal((await run('SYNC_PLAN', true)).state, 'UNKNOWN')
  server.server_type.name = 'b'
  assert.equal((await run('SYNC_PLAN', true)).state, 'DONE')
  server.labels.mobocom = 'different'
  assert.equal((await run('SNAPSHOT')).state, 'FAILED')
  assert.deepEqual(
    commands.map((row) => row.url.split('/').at(-1)),
    ['create_image', 'enable_backup', 'change_type'],
  )
  assert.equal(commands[2].body.upgrade_disk, false)
})
test('WHM sends only the confirmed package and checks actual package on reconciliation', async () => {
  const account = { user: 'acct', owner: 'owner', domain: common.name, suspended: 0, plan: 'basic' }
  const calls = []
  const { whmOperation } = drivers(async (url, opts) => {
    if (opts.method === 'POST') calls.push([new URL(url).pathname, new URLSearchParams(opts.body).get('pkg')])
    return json({ metadata: { result: 1 }, data: { acct: [account] } })
  })('whm-operations')
  const run = (inspect) =>
    whmOperation(
      { username: 'owner', url: 'https://whm.example.org:2087', config: {} },
      { ...common, observe: false, resourceId: 'acct', action: 'SYNC_PLAN', plan: 'new' },
      inspect,
    )
  assert.equal((await run(false)).state, 'PENDING')
  assert.equal((await run(true)).state, 'UNKNOWN')
  account.plan = 'new'
  assert.equal((await run(true)).state, 'DONE')
  assert.deepEqual(calls, [['/json-api/changepackage', 'new']])
})
test('Proxmox snapshot does not include RAM and only accepts its own operation marker', async () => {
  const shots = []
  const operationId = 'ddcdd506-97a6-4a68-b1d5-6391ae8dddc0'
  const { proxmoxOperation } = drivers(async (url, opts) => {
    if (opts.method === 'POST') {
      const data = new URLSearchParams(opts.body)
      assert.equal(data.get('vmstate'), '0')
      shots.push({ name: data.get('snapname'), description: data.get('description') })
      return json({ data: 'UPID:job' })
    }
    return json({
      data: url.endsWith('/snapshot')
        ? shots
        : url.endsWith('/config')
          ? { description: 'binding' }
          : [{ name: 'owned', node: 'alpha', vmid: 100, status: 'running' }],
    })
  })('compute-operations/proxmox')
  const run = (inspect) =>
    proxmoxOperation(
      { url: 'https://pve.example.org:8006' },
      { ...common, action: 'SNAPSHOT', operationId, observe: false },
      '',
      inspect,
    )
  assert.equal((await run(false)).state, 'PENDING')
  assert.equal((await run(true)).state, 'DONE')
  shots[0].description = 'unexpected'
  assert.equal((await run(true)).state, 'UNKNOWN')
  assert.equal(shots.length, 1)
})
