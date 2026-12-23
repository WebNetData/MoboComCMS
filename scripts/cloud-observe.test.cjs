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

test('Proxmox rates use observed counter deltas while alerts compare the exact fraction of port speed', () => {
  const { proxmoxNetworkInterval } = loader({})('src/modules/hosting/domain/resource-usage.ts')
  const start = {
    observedAt: new Date('2026-12-17T12:00:00Z'), uptimeSeconds: 900,
    portMbps: 100, metrics: { sentBytes: 1, receivedBytes: 50 },
  }
  const end = {
    observedAt: new Date('2026-12-17T12:15:00Z'), uptimeSeconds: 1800,
    portMbps: 100, metrics: { sentBytes: 10_125_000_001, receivedBytes: 50 },
  }
  const measure = (overrides, percent = 90) => proxmoxNetworkInterval(start, { ...end, ...overrides }, percent)
  assert.deepEqual(measure({}), { metrics: { sentMbps: 90, receivedMbps: 0 }, high: true })
  assert.deepEqual(measure({ metrics: { sentBytes: end.metrics.sentBytes - 1 } }), {
    metrics: { sentMbps: 90 }, high: false,
  })
  assert.deepEqual(measure({ metrics: { sentBytes: 0, receivedBytes: 50 } }), {
    metrics: { receivedMbps: 0 }, high: false,
  })
  assert.equal(measure({ portMbps: 50 }).high, false)
  assert.equal(measure({ portMbps: null }).metrics.sentMbps, 90)
  assert.equal(measure({}, null).high, false)
  assert.equal(measure({ uptimeSeconds: 901 }), undefined)
  assert.equal(measure({ observedAt: new Date('2026-12-17T12:30:00Z'), uptimeSeconds: 2700 }), undefined)
})

test('domain DNS record requests validate relative owners and each actionable value', () => {
  class HostingRefusal extends Error {}
  const load = loader({
    '@/platform/database/prisma': {}, '@/modules/notifications/server/inbox': {},
    './cloud-operations': {}, './domain-nameservers': {}, './services': { HostingRefusal },
  })
  const { normalizeDnsRecordChange } = load('src/modules/hosting/server/domain-dns-records.ts')
  const zone = 'example.invalid'
  const change = (overrides = {}) => normalizeDnsRecordChange({
    operation: 'add', label: 'WWW', type: 'A', proposed: { value: '192.0.2.10', ttl: 3600 }, ...overrides,
  }, zone)
  assert.deepEqual(change(), {
    operation: 'add', label: 'www', type: 'A', expected: null, proposed: { value: '192.0.2.10', ttl: 3600 },
  })
  assert.deepEqual(change({
    operation: 'replace', type: 'MX', label: '@', expected: { value: 'Old.Example.Invalid', priority: 0 },
    proposed: { value: 'Mail.Example.Invalid.', priority: 10, ttl: 300 },
  }), {
    operation: 'replace', type: 'MX', label: '@', expected: { value: 'old.example.invalid.', priority: 0 },
    proposed: { value: 'mail.example.invalid.', priority: 10, ttl: 300 },
  })
  assert.deepEqual(change({ operation: 'remove', type: 'AAAA', expected: { value: '2001:0db8::1' } }).expected, { value: '2001:db8::1' })
  assert.equal(change({ type: 'TXT', label: '_dmarc', proposed: { value: '  fixture with spaces ', ttl: 300 } }).proposed.value, '  fixture with spaces ')
  for (const invalid of [
    { label: 'bad..name' },
    { label: 'www.example.invalid' },
    { operation: 'remove' },
    { proposed: { value: '192.0.2.10', ttl: 59 } },
    { proposed: { value: '192.0.2.10', ttl: 86401 } },
    { type: 'CNAME', label: '@', proposed: { value: 'other.invalid', ttl: 3600 } },
    { type: 'CNAME', proposed: { value: 'https://other.invalid/', ttl: 3600 } },
    { type: 'CNAME', proposed: { value: 'other%2Einvalid', ttl: 3600 } },
    { type: 'AAAA', proposed: { value: 'fe80::1%eth0', ttl: 3600 } },
    { type: 'MX', proposed: { value: 'mail.example.invalid.', priority: 65536, ttl: 300 } },
    { type: 'TXT', proposed: { value: 'unsafe\nline', ttl: 300 } },
    { type: 'TXT', proposed: { value: 'آ'.repeat(128), ttl: 300 } },
  ]) assert.throws(() => change(invalid), HostingRefusal)
})

test('Joker DNS confirmation only provides fresh binding evidence to the domain review', async () => {
  class HostingRefusal extends Error {}
  const provider = { id: 8, driver: 'JOKER', url: 'https://registrar.invalid', username: 'fixture', secret: 'fixture', config: '{}' }
  const domain = { id: 2, userId: 3, name: 'example.org', status: 'ACTIVE', tld: { registrar: provider },
    cloudOperations: [{ providerId: provider.id, snapshot: 'fixture-registration' }] }
  const action = { id: 4, actorId: domain.userId, actor: 'CUSTOMER', status: 'WAITING', detail: JSON.stringify({ operation: 'add' }), domain }
  const db = { domainAction: { findUnique: async () => structuredClone(action) } }
  let status = 'matches', delegated = ['a.ns.joker.com', 'b.ns.joker.com', 'c.ns.joker.com']
  let reads = 0, reviewed = 0, mutateAtLock = false
  const tx = { domainAction: { findUnique: async () => {
    const row = structuredClone(action)
    if (mutateAtLock) row.domain.tld.registrar.username = 'changed'
    return row
  } } }
  const load = loader({
    '@/platform/database/prisma': { db }, '@/extensions/server/modules': { isModuleEnabled: async () => true },
    '@/modules/providers/server/panel-credentials': { decryptPanelCredential: value => value },
    './cloud-operations': { assertNoCloudOperation: async () => {} },
    './cloud-operations/common': { binding: value => JSON.stringify(value), config: JSON.parse, hash: JSON.stringify },
    './cloud-operations/domain-nameserver-intents': { canQueueNameservers: () => true, registrationProof: {} },
    './domain-nameservers': { resolveNameservers: async () => delegated },
    './drivers/joker-operations': { observeJokerDnsRecord: async () => { reads++; return status } },
    './services': { HostingRefusal },
    './domain-dns-records': { normalizeDnsRecordChange: input => input, reviewDnsRecordRequest: async (id, decision, note, audit, verify) => {
      assert.deepEqual({ id, decision, note }, { id: action.id, decision: 'applied', note: 'fixture' })
      const evidence = await verify(tx)
      await audit(tx)
      reviewed++
      return evidence
    } },
  })
  const { confirmPendingDnsRecord, observePendingDnsRecord } = load('src/modules/hosting/server/domain-dns-readback.ts')
  const audit = async reader => assert.equal(reader, tx)
  const confirm = () => confirmPendingDnsRecord(action.id, 'fixture', audit)
  await assert.rejects(confirmPendingDnsRecord(action.id, 'x'.repeat(501), audit), HostingRefusal)
  assert.equal(reads, 0)
  delegated = ['a.ns.joker.com']
  await assert.rejects(confirm(), HostingRefusal)
  assert.equal(reads, 0)
  delegated = ['a.ns.joker.com', 'b.ns.joker.com', 'c.ns.joker.com']
  status = 'differs'
  assert.deepEqual(await observePendingDnsRecord(action.id), { status: 'differs' })
  await assert.rejects(confirm(), HostingRefusal)
  status = 'matches'
  mutateAtLock = true
  await assert.rejects(confirm(), HostingRefusal)
  assert.equal(reviewed, 0)
  mutateAtLock = false
  const begin = Date.now()
  const evidence = await confirm()
  assert.equal(evidence.source, 'JOKER')
  assert.ok(Date.parse(evidence.checkedAt) >= begin)
  assert.equal(reviewed, 1)
})

test('Hetzner inspection checks marker, id, current capacity, PTR and backup configuration', async () => {
  const server = {
    id: 100,
    name: 'owned',
    labels: { mobocom: 'binding' },
    status: 'running',
    server_type: { name: 'small', memory: 2, cores: 1 },
    ingoing_traffic: 0,
    outgoing_traffic: 7_500,
    included_traffic: 10_000,
    public_net: { ipv4: { dns_ptr: 'host.example.org' } },
    backup_window: '01-05',
  }
  let cpuValues, metricsCalls = 0
  const { hetznerOperation } = drivers(async (url, opts) => {
    assert.equal(opts.method, 'GET')
    const request = new URL(url)
    if (request.pathname.endsWith('/metrics')) {
      assert.equal(request.pathname, '/v1/servers/100/metrics')
      assert.equal(request.searchParams.get('type'), 'cpu')
      assert.equal(request.searchParams.get('step'), '60')
      assert.equal(opts.timeoutMs, 5000)
      metricsCalls++
      if (!cpuValues) throw Error('Fixture metric unavailable')
      const end = Date.parse(request.searchParams.get('end')) / 1000
      return json({ metrics: { time_series: { cpu: { values: cpuValues(end) } } } })
    }
    return json({ server })
  })('compute-operations/hetzner')
  const read = () => hetznerOperation({}, common, '', true)
  const { reading } = await read()
  assert.equal(reading.memoryMB, 2048)
  assert.equal(reading.automaticBackup, true)
  assert.equal(reading.reverseDns, 'host.example.org')
  assert.deepEqual(reading.metrics, { receivedBytes: 0, sentBytes: 7_500 })
  assert.deepEqual(reading.includedTraffic, { sentBytes: 7_500, includedBytes: 10_000 })
  server.server_type.cores = 2
  cpuValues = end => [[end - 30, '180'], [end - 600, '200'], [end - 60, '60'], [end + 60, '200']]
  assert.equal((await read()).reading.metrics.cpuPercent, 90)
  cpuValues = end => [[end - 30, '0']]
  assert.equal((await read()).reading.metrics.cpuPercent, 0)
  cpuValues = end => [[end - 30, '201'], [end - 60, 'NaN'], [end - 600, '90']]
  assert.equal((await read()).reading.metrics.cpuPercent, undefined)
  server.included_traffic = 0
  assert.equal((await read()).reading.includedTraffic, undefined)
  const before = metricsCalls
  server.id = 200
  assert.equal((await read()).reading, undefined)
  server.id = 100
  server.labels.mobocom = 'other'
  assert.equal((await read()).reading, undefined)
  assert.equal(metricsCalls, before)
})
test('Proxmox inspection counts stored snapshots only and refuses another tenant', async () => {
  let snapshotRequests = 0
  const vm = { name: 'owned', node: 'alpha', vmid: 100, status: 'running', uptime: 3600,
    cpu: 0.24, mem: 2048, maxmem: 4096, disk: 4096, maxdisk: 4096, netin: 77, netout: 88 }
  const { proxmoxOperation } = drivers(async (url, opts) => {
    assert.equal(opts.method, 'GET')
    if (url.endsWith('/snapshot')) snapshotRequests++
    return json({
      data: url.endsWith('/snapshot')
        ? [{ name: 'current' }, { name: 'yesterday' }]
        : url.endsWith('/config')
          ? { description: 'binding' }
          : [vm],
    })
  })('compute-operations/proxmox')
  const read = (namespace) =>
    proxmoxOperation({ url: 'https://pve.example.org:8006' }, { ...common, namespace }, '', true)
  assert.equal((await read('binding')).reading.snapshots, 1)
  assert.equal((await read('binding')).reading.uptimeSeconds, 3600)
  assert.deepEqual((await read('binding')).reading.metrics, {
    cpuPercent: 24, memoryBytes: 2048, diskBytes: 4096, receivedBytes: 77, sentBytes: 88,
  })
  const initial = snapshotRequests
  const sampleOnly = () => proxmoxOperation({ url: 'https://pve.example.org:8006' }, { ...common, metricsOnly: true }, '', true)
  const sample = await sampleOnly()
  assert.equal(sample.reading.snapshots, undefined)
  assert.equal(sample.reading.metrics.cpuPercent, 24)
  assert.deepEqual(sample.reading.capacityPercent, { memory: 50, disk: 100 })
  vm.maxmem = 0
  vm.maxdisk = 1024
  assert.deepEqual((await sampleOnly()).reading.capacityPercent, { memory: undefined, disk: undefined })
  assert.equal(snapshotRequests, initial)
  assert.equal((await read('binding')).reading.capacityPercent, undefined)
  assert.equal((await read('other')).reading, undefined)
  vm.status = 'stopped'
  assert.equal((await read('binding')).reading.metrics, undefined)
  assert.equal((await sampleOnly()).reading.capacityPercent, undefined)
})
test('WHM account read requires exact owner and domain and does not leak credentials', async () => {
  let bandwidthCalls = 0
  const { whmOperation } = drivers(async (url, opts) => {
    assert.equal(opts.method, 'GET')
    if (new URL(url).pathname === '/json-api/showbw') bandwidthCalls++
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
  assert.equal(bandwidthCalls, 1)
})

test('WHM reads monthly bandwidth for the verified cPanel account and keeps disk data when bandwidth is unavailable', async () => {
  const account = { user: 'acct', domain: 'example.org', owner: 'owner', suspended: 0, diskused: '90M', disklimit: 100 }
  const bandwidth = { user: 'acct', maindomain: 'example.org', owner: 'owner', deleted: 0, totalbytes: 0, limit: 10000 }
  let failed = false, wrongPeriod = false, repeated = false
  const { whmOperation } = drivers(async (url, opts) => {
    assert.equal(opts.method, 'GET')
    const request = new URL(url)
    if (request.pathname === '/json-api/listaccts') return json({ metadata: { result: 1 }, data: { acct: [account] } })
    assert.equal(request.pathname, '/json-api/showbw')
    assert.equal(request.searchParams.get('search'), '^acct$')
    assert.equal(request.searchParams.get('searchtype'), 'user')
    assert.equal(request.searchParams.get('showres'), 'owner')
    assert.equal(opts.timeoutMs, 5000)
    const month = Number(request.searchParams.get('month'))
    const year = Number(request.searchParams.get('year'))
    if (failed) return { status: 403, text: '{}' }
    return json({ metadata: { result: 1 }, data: {
      year, month: wrongPeriod ? 0 : month, acct: repeated ? [bandwidth, bandwidth] : [bandwidth],
    } })
  })('whm-operations')
  const read = async (username = 'owner') => (await whmOperation(
    { username, url: 'https://whm.example.org:2087', config: {} },
    { ...common, username: 'acct', resourceId: 'acct' }, true,
  )).reading
  const initial = await read()
  assert.deepEqual(initial.metrics, { diskMegabytes: 90 })
  assert.deepEqual(initial.capacityPercent, { disk: 90 })
  assert.equal(initial.diskLimit, '100M')
  assert.equal(initial.accountTraffic.usedBytes, 0)
  assert.equal(initial.accountTraffic.limitBytes, 10000)
  assert.deepEqual((await read('root')).accountTraffic, initial.accountTraffic)
  bandwidth.owner = 'other'
  assert.equal((await read()).accountTraffic, undefined)
  bandwidth.owner = 'owner'
  repeated = true
  assert.equal((await read()).accountTraffic, undefined)
  repeated = false
  wrongPeriod = true
  assert.equal((await read()).accountTraffic, undefined)
  wrongPeriod = false
  bandwidth.deleted = 1
  assert.equal((await read()).accountTraffic, undefined)
  bandwidth.deleted = 0
  bandwidth.limit = 0
  assert.equal((await read()).accountTraffic.limitBytes, undefined)
  account.disklimit = 'unlimited'
  failed = true
  const partial = await read()
  assert.equal(partial.accountTraffic, undefined)
  assert.equal(partial.capacityPercent, undefined)
  assert.deepEqual(partial.metrics, { diskMegabytes: 90 })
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

const jokerDnsChange = {
  operation: 'add', type: 'A', label: 'www', expected: null, proposed: { value: '192.0.2.10', ttl: 300 },
}

async function readJokerDns(zone, { change = jokerDnsChange, overrides = {} } = {}) {
  const calls = []
  const reply = (body = '', headers = 'Status-Code: 1000') => ({ status: 200, text: headers + '\n\n' + body })
  const nameservers = ['C.NS.JOKER.COM.', 'a.ns.joker.com', 'b.ns.joker.com']
  const replies = {
    login: reply('', 'Status-Code: 0\nAuth-Sid: dns-fixture'),
    'query-domain-list': reply('example.org 2099-01-01\nother.org 2099-01-01'),
    'query-whois': reply(['Domain Name: EXAMPLE.ORG', ...nameservers.map(host => 'Name Server: ' + host)].join('\n')),
    'dns-zone-get': reply(zone),
    logout: reply(),
    ...overrides,
  }
  const { observeJokerDnsRecord } = drivers(async (url, options) => {
    const command = new URL(url).pathname.split('/').at(-1)
    calls.push({ url, command, method: options.method, fields: Object.fromEntries(new URLSearchParams(options.body)) })
    if (!Object.hasOwn(replies, command)) throw new Error('Unexpected Joker command')
    return replies[command]
  })('joker-operations')
  const status = await observeJokerDnsRecord({
    driver: 'JOKER', url: 'https://other.example', username: '', secret: 'synthetic-key', config: {},
  }, 'example.org', change)
  return { status, calls }
}

test('Joker observes the exact owned zone over fixed DMAPI read commands', async () => {
  const { status, calls } = await readJokerDns('WWW A 0 192.0.2.10 300\n$dyndns=yes:fixture-user:fixture-secret')
  assert.equal(status, 'matches')
  assert.deepEqual(calls.map(call => [call.command, call.fields]), [
    ['login', { 'api-key': 'synthetic-key' }],
    ['query-domain-list', { pattern: 'example.org', from: '0', to: '5', 'auth-sid': 'dns-fixture' }],
    ['query-whois', { domain: 'example.org', 'auth-sid': 'dns-fixture' }],
    ['dns-zone-get', { domain: 'example.org', 'include-defaults': '1', 'auth-sid': 'dns-fixture' }],
    ['logout', { 'auth-sid': 'dns-fixture' }],
  ])
  for (const call of calls) {
    assert.equal(call.url, 'https://dmapi.joker.com/request/' + call.command)
    assert.equal(call.method, 'POST')
  }
})

test('Joker DNS evidence compares additions, deletions and replacements of the specific record', async () => {
  const proposed = 'www A 0 192.0.2.10 300'
  const previous = 'www A 0 192.0.2.1 300'
  const expected = { value: '192.0.2.1' }
  const remove = { ...jokerDnsChange, operation: 'remove', expected, proposed: null }
  const replace = { ...jokerDnsChange, operation: 'replace', expected }
  const ttlChange = { ...replace, expected: { value: '192.0.2.10' } }
  const ipv6 = { ...jokerDnsChange, type: 'AAAA', proposed: { value: '2001:db8::1', ttl: 300 } }
  const mx = { ...jokerDnsChange, type: 'MX', label: '@', proposed: { value: 'mail.example.org.', priority: 10, ttl: 300 } }
  const txt = { ...jokerDnsChange, type: 'TXT', label: 'txt', proposed: { value: '  case Matters ', ttl: 300 } }
  for (const [zone, change, expectedStatus] of [
    [proposed + '\nmail A 0 192.0.2.10 86400', jokerDnsChange, 'matches'],
    ['mail A 0 192.0.2.10 300\n' + previous, jokerDnsChange, 'differs'],
    ['www A 0 192.0.2.10 600', jokerDnsChange, 'differs'],
    [proposed + '\nmail A 0 192.0.2.1 300', remove, 'matches'],
    ['other A 0 999.999.999.999 broken', remove, 'unavailable'],
    ['other A 0 192.0.2.30 300', remove, 'matches'],
    [previous, remove, 'differs'],
    [proposed, replace, 'matches'],
    [previous + '\n' + proposed, replace, 'differs'],
    [proposed, ttlChange, 'matches'],
    ['www A 0 192.0.2.10 600', ttlChange, 'differs'],
    ['www AAAA 0 2001:0db8:0:0:0:0:0:1 300', ipv6, 'matches'],
    ['@ MX 10 Mail.Example.Org. 300', mx, 'matches'],
    ['@ MX 20 Mail.Example.Org. 300', mx, 'differs'],
    ['txt TXT 0 "  case Matters " 300', txt, 'matches'],
    ['txt TXT 0 "  case matters " 300', txt, 'differs'],
  ]) {
    assert.equal((await readJokerDns(zone, { change })).status, expectedStatus, zone)
  }
})

test('Joker DNS evidence refuses malformed and ambiguous records or provider replies', async () => {
  for (const zone of [
    '', '$dyndns=yes:fixture-user:fixture-secret', 'www A 0 not-an-ip 300', 'www A 0 192.0.2.10',
    'www A 0 192.0.2.10 300 20271231235959 0', 'www A 0 192.0.2.10 300 0 0 unexpected',
    'www BOGUS 0 192.0.2.10 300', 'www DYNA 0 192.0.2.10 300', 'www CNAME 0 elsewhere.example.net. 300',
  ]) assert.equal((await readJokerDns(zone)).status, 'unavailable')
  const zone = 'www A 0 192.0.2.10 300'
  const ok = (body) => ({ status: 200, text: 'Status-Code: 1000\n\n' + body })
  const own = 'example.org 2099-01-01'
  const jokerNameservers = 'Name Server: a.ns.joker.com\nName Server: b.ns.joker.com\nName Server: c.ns.joker.com'
  for (const [command, reply] of [
    ['login', { status: 200, text: 'Auth-Sid: dns-fixture\n\n' }],
    ['query-domain-list', ok('another-example.org 2099-01-01')],
    ['query-domain-list', ok(own + '\n' + own)],
    ['query-domain-list', ok('example.org 2099-02-31')],
    ['query-whois', ok('Domain Name: other.org\n' + jokerNameservers)],
    ['query-whois', ok('Domain Name: example.org\n' + jokerNameservers.replace('c.ns.joker.com', 'ns.other.org'))],
    ['query-whois', ok('Domain Name: example.org\n' + jokerNameservers + '\nName Server: ns.other.org extra')],
    ['dns-zone-get', { status: 200, text: 'Result: ACK\n\n' + zone }],
    ['dns-zone-get', { status: 200, text: 'Status-Code: 2200\nResult: NACK\n\n' + zone }],
    ['dns-zone-get', { status: 503, text: 'Status-Code: 1000\n\n' + zone }],
  ]) {
    const { status, calls } = await readJokerDns(zone, { overrides: { [command]: reply } })
    assert.equal(status, 'unavailable', command)
    const sequence = ['login', 'query-domain-list', 'query-whois', 'dns-zone-get']
    assert.deepEqual(calls.map(call => call.command), [...sequence.slice(0, sequence.indexOf(command) + 1), 'logout'])
  }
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
test('Hetzner recovery lists and dispatches only compatible images of the bound server', async () => {
  const server = { id: 100, name: 'owned', labels: { mobocom: 'binding' }, status: 'off', locked: false,
    protection: { rebuild: false }, primary_disk_size: 50, server_type: { architecture: 'x86' } }
  const backup = { id: 10, type: 'backup', bound_to: 100, created: '2026-11-30T12:00:00Z',
    status: 'available', architecture: 'x86', disk_size: 40, description: 'synthetic-private-description' }
  const snapshot = { ...backup, id: 20, type: 'snapshot', bound_to: null, created_from: { id: 100 } }
  const writes = []
  let selected = backup, actionStatus = 'running', actionServer = 100, loseResponse = false
  const action = () => ({ id: 77, command: 'rebuild_server', status: actionStatus, resources: [{ id: actionServer, type: 'server' }] })
  const { hetznerOperation } = drivers(async (url, options) => {
    const { pathname, searchParams } = new URL(url)
    if (pathname === '/v1/servers/100') return json({ server })
    if (pathname === '/v1/images' && searchParams.get('type') === 'backup') {
      assert.equal(searchParams.get('bound_to'), '100')
      return json({ images: [backup, { ...backup, id: 11, bound_to: 888 }, { ...backup, id: 12, architecture: 'arm' }] })
    }
    if (pathname === '/v1/images' && searchParams.get('page') === '2')
      return json({ images: [{ ...snapshot, id: 24 }] })
    if (pathname === '/v1/images') return json({ images: [snapshot,
      { ...snapshot, id: 21, created_from: null }, { ...snapshot, id: 22, disk_size: 55 },
      { ...snapshot, id: 23, status: 'creating' }], meta: { pagination: { next_page: 2 } } })
    if (pathname === '/v1/images/10') return json({ image: selected })
    if (pathname === '/v1/servers/100/actions/77') return json({ action: action() })
    if (pathname === '/v1/servers/100/actions/rebuild') {
      assert.equal(options.method, 'POST')
      writes.push(JSON.parse(options.body))
      if (loseResponse) throw Error('fixture response lost')
      return json({ action: action(), root_password: 'synthetic-private-password' })
    }
    throw Error('Unexpected recovery fixture request')
  })('compute-operations/hetzner')
  const read = (page = 1) => hetznerOperation({}, { ...common, recoverySnapshotPage: page }, '', true)
  const run = (inspect = false, ref = '') =>
    hetznerOperation({}, { ...common, observe: false, action: 'RESTORE_BACKUP', restoreImageId: '10' }, ref, inspect)
  const { recovery } = await read()
  assert.deepEqual(recovery, { readiness: 'ready', snapshotPage: 1, hasOlderSnapshots: true, images: [
    { id: '10', kind: 'backup', createdAt: '2026-11-30T12:00:00.000Z' },
    { id: '20', kind: 'snapshot', createdAt: '2026-11-30T12:00:00.000Z' },
  ] })
  const older = (await read(2)).recovery
  assert.equal(older.snapshotPage, 2)
  assert.equal(older.hasOlderSnapshots, false)
  assert.deepEqual(older.images.map(row => row.id), ['10', '24'])
  selected = { ...backup, bound_to: 999 }
  assert.equal((await run()).code, 'RESTORE_IMAGE_INELIGIBLE')
  selected = { ...backup, type: 'system' }
  assert.equal((await run()).code, 'RESTORE_IMAGE_INELIGIBLE')
  selected = backup
  server.status = 'running'
  assert.equal((await run()).code, 'SERVER_MUST_BE_OFF')
  server.status = 'off'
  server.protection.rebuild = true
  assert.equal((await read()).recovery.readiness, 'protected')
  assert.equal((await run()).state, 'FAILED')
  server.protection.rebuild = false
  server.labels.mobocom = 'different'
  assert.equal((await read()).recovery, undefined)
  assert.equal((await run()).code, 'SERVER_OWNERSHIP')
  assert.equal(writes.length, 0)
  server.labels.mobocom = 'binding'
  const queued = await run()
  assert.equal(queued.reference, '77')
  assert.doesNotMatch(JSON.stringify(queued), /synthetic-private/)
  assert.equal((await run(true, '77')).state, 'PENDING')
  actionServer = 999
  actionStatus = 'success'
  assert.equal((await run(true, '77')).state, 'UNKNOWN')
  actionServer = 100
  assert.equal((await run(true, '77')).code, 'RESTORE_CONFIRMED')
  loseResponse = true
  assert.equal((await run()).state, 'UNKNOWN')
  assert.equal((await run(true)).state, 'UNKNOWN')
  assert.deepEqual(writes, [{ image: 10 }, { image: 10 }])
})

test('Hetzner hourly recovery waits for confirmed graceful shutdown and reconciles lost replies by reads', async () => {
  const server = { id: 100, name: 'owned', labels: { mobocom: 'binding' }, status: 'off', locked: false,
    protection: { rebuild: false }, primary_disk_size: 50, server_type: { architecture: 'x86' } }
  const image = { id: 10, type: 'backup', bound_to: 100, created: '2026-11-30T12:00:00Z',
    status: 'available', architecture: 'x86', disk_size: 40 }
  const rebuild = { id: 77, command: 'rebuild_server', status: 'running', resources: [{ id: 100, type: 'server' }] }
  const shutdown = { id: 78, command: 'shutdown_server', status: 'running', resources: [{ id: 100, type: 'server' }] }
  const writes = []
  let loseShutdownReply = false
  const { hetznerOperation } = drivers(async (url, opts) => {
    const path = new URL(url).pathname
    if (opts.method === 'POST') writes.push(path.split('/').at(-1))
    switch (path) {
      case '/v1/servers/100': return json({ server })
      case '/v1/images/10': return json({ image })
      case '/v1/servers/100/actions/rebuild':
      case '/v1/servers/100/actions/77': return json({ action: rebuild })
      case '/v1/servers/100/actions/shutdown':
        if (loseShutdownReply) throw Error('shutdown reply lost')
        return json({ action: shutdown })
      case '/v1/servers/100/actions/78': return json({ action: shutdown })
      default: throw Error('Unexpected request: ' + path)
    }
  })('compute-operations/hetzner')
  const input = { ...common, observe: false, action: 'RESTORE_BACKUP', restoreImageId: '10', restoreKeepStopped: true }
  const run = (inspect = false, ref = '', next = {}) => hetznerOperation({}, { ...input, ...next }, ref, inspect)
  assert.equal((await run()).reference, '77')
  assert.equal((await run(true, '77')).state, 'PENDING')
  rebuild.status = 'success'
  assert.equal((await run(true, '77')).data.powerState, 'STOPPED')
  server.status = 'running'
  server.locked = true
  assert.equal((await run(true, '77')).state, 'PENDING')
  server.locked = false
  const next = await run(true, '77')
  assert.equal(next.state, 'NEXT')
  assert.deepEqual(writes, ['rebuild'])
  rebuild.resources[0].id = 999
  assert.equal((await run(false, '', next.next)).state, 'UNKNOWN')
  rebuild.resources[0].id = 100
  assert.equal((await run(false, '', next.next)).reference, '78')
  assert.equal((await run(true, '78', next.next)).state, 'PENDING')
  shutdown.status = 'success'
  assert.equal((await run(true, '78', next.next)).state, 'PENDING')
  server.status = 'off'
  shutdown.resources[0].id = 999
  assert.equal((await run(true, '78', next.next)).state, 'UNKNOWN')
  shutdown.resources[0].id = 100
  assert.equal((await run(true, '78', next.next)).data.powerState, 'STOPPED')
  assert.deepEqual(writes, ['rebuild', 'shutdown'])

  server.status = 'running'
  loseShutdownReply = true
  assert.equal((await run(false, '', next.next)).state, 'UNKNOWN')
  assert.equal((await run(true, '', next.next)).state, 'UNKNOWN')
  server.status = 'off'
  assert.equal((await run(true, '', next.next)).data.powerState, 'STOPPED')
  assert.deepEqual(writes, ['rebuild', 'shutdown', 'shutdown'])
})

test('Proxmox restores a completed disk-only snapshot with a stopped guest and its own task', async () => {
  const snapshotId = '2f307f24-1fa9-4cc0-9efe-53ad4894e126'
  const name = 'mc' + snapshotId.replaceAll('-', '').slice(0, 28)
  const vm = { name: 'owned', node: 'alpha', vmid: 100 }
  const config = { description: 'binding' }
  const snapshot = { name, description: snapshotId, snaptime: 1796040000, vmstate: 0 }
  const current = { name: 'current', parent: name }
  const valid = 'UPID:alpha:00000225:0001ABCD:60610000:qmrollback:100:root@pam!token:'
  const task = { upid: valid, node: 'alpha', id: '100', type: 'qmrollback', status: 'running' }
  const writes = []
  let vmStatus = 'stopped', lost = false, returned = valid
  let snapshotRows = [current, snapshot,
    { ...snapshot, name: 'external', description: 'foreign config' },
    { ...snapshot, name: 'mcwrongmarker', description: '5f307f24-1fa9-4cc0-9efe-53ad4894e196' },
  ]
  const { proxmoxOperation } = drivers(async (url, opts) => {
    const { pathname } = new URL(url)
    if (pathname.endsWith('/cluster/resources')) return json({ data: [vm] })
    if (pathname.endsWith('/config')) return json({ data: config })
    if (pathname.endsWith('/status/current')) return json({ data: { status: vmStatus } })
    if (pathname.endsWith('/snapshot')) return json({ data: snapshotRows })
    if (pathname.endsWith('/storage')) return json({ data: [] })
    if (pathname.includes('/tasks/')) {
      assert.equal(opts.method, 'GET')
      assert.ok(pathname.includes(encodeURIComponent(valid)))
      return json({ data: task })
    }
    if (pathname.endsWith('/rollback')) {
      assert.equal(opts.method, 'POST')
      writes.push([pathname, Object.fromEntries(new URLSearchParams(opts.body))])
      if (lost) throw Error('response was lost')
      return json({ data: returned })
    }
    throw Error('Unexpected request')
  })('compute-operations/proxmox')
  const conn = { url: 'https://pve.example.invalid:8006' }
  const read = (page = 1) => proxmoxOperation(conn, { ...common, recoverySnapshotPage: page }, '', true)
  const restore = (inspect = false, ref = '') => proxmoxOperation(conn,
    { ...common, action: 'RESTORE_BACKUP', restoreImageId: snapshotId, observe: false }, ref, inspect)
  assert.deepEqual((await read()).recovery, {
    images: [{ id: snapshotId, kind: 'snapshot', createdAt: new Date(snapshot.snaptime * 1000).toISOString() }],
    snapshotPage: 1, hasOlderSnapshots: false, readiness: 'ready',
  })
  assert.deepEqual((await read(2)).recovery.images, [])
  snapshotRows.push({ ...snapshot, description: '2f307f24-1fa9-4cc0-9efe-53ad4894e196' })
  assert.equal((await restore()).state, 'FAILED')
  snapshotRows.pop()
  snapshot.vmstate = 1
  assert.equal((await restore()).code, 'RESTORE_IMAGE_INELIGIBLE')
  delete snapshot.vmstate
  assert.equal((await restore()).code, 'RESTORE_IMAGE_INELIGIBLE')
  snapshot.vmstate = 0
  snapshot.snapstate = 'prepare'
  assert.equal((await restore()).code, 'RESTORE_IMAGE_INELIGIBLE')
  delete snapshot.snapstate
  vmStatus = 'running'
  assert.equal((await restore()).code, 'SERVER_MUST_BE_OFF')
  vmStatus = 'stopped'
  config.protection = 1
  assert.equal((await read()).recovery.readiness, 'protected')
  assert.equal((await restore()).code, 'RESTORE_SERVER_UNAVAILABLE')
  delete config.protection
  config.description = 'other-mobocom-guest'
  assert.equal((await restore()).code, 'VM_MARKER_MISMATCH')
  assert.equal(writes.length, 0)
  config.description = 'binding'
  assert.equal((await restore()).reference, valid)
  assert.equal((await restore(true, valid)).state, 'PENDING')
  assert.equal((await restore(true, valid.replace('alpha', 'other'))).state, 'UNKNOWN')
  assert.equal((await restore(true, valid.replace(':100:', ':101:'))).state, 'UNKNOWN')
  task.status = 'stopped'
  task.exitstatus = 'incomplete'
  assert.equal((await restore(true, valid)).state, 'UNKNOWN')
  task.exitstatus = 'OK'
  current.parent = 'other'
  assert.equal((await restore(true, valid)).state, 'UNKNOWN')
  current.parent = name
  vmStatus = 'running'
  assert.equal((await restore(true, valid)).state, 'UNKNOWN')
  vmStatus = 'stopped'
  assert.deepEqual(await restore(true, valid), { state: 'DONE', code: 'RESTORE_CONFIRMED', resourceId: '100', data: { powerState: 'STOPPED' } })
  returned = valid.replace('qmrollback', 'qmstart')
  assert.equal((await restore()).state, 'UNKNOWN')
  lost = true
  assert.equal((await restore()).state, 'UNKNOWN')
  assert.equal((await restore(true)).state, 'UNKNOWN')
  assert.deepEqual(writes, Array.from({ length: 3 }, () => ['/api2/json/nodes/alpha/qemu/100/snapshot/' + name + '/rollback', { start: '0' }]))
})

test('Proxmox restores an owned VMA or PBS archive in place and reconciles the exact restore task', async () => {
  const file = 'local:backup/vzdump-qemu-100-2026_12_10-18_00_00.vma.zst'
  const pbs = 'remote:backup/vm/100/2026-12-11T18:00:00Z'
  const stale = 'local:backup/vzdump-qemu-100-2026_12_09-18_00_00.vma'
  const foreign = 'local:backup/vzdump-qemu-101-2026_12_10-18_00_00.vma.zst'
  const fileRow = { volid: file, ctime: 1796925600, size: 8192, vmid: 100 }
  const taskId = 'UPID:alpha:00000225:0001ABCD:60610000:qmrestore:100:root@pam!token:'
  const task = { upid: taskId, node: 'alpha', id: '100', type: 'qmrestore', status: 'running' }
  const config = { description: 'binding' }
  const owned = '#binding\nname: owned\nscsi0: local:vm-100-disk-0\n'
  const contents = new Map([[file, owned], [pbs, owned], [stale, '#previous-owner\nname: owned\n[old]\n#binding\n']])
  const writes = [], extracted = []
  let power = 'stopped', lost = false, unreadable = false, duplicate = false
  const { proxmoxOperation } = drivers(async (url, opts) => {
    const { pathname, searchParams } = new URL(url)
    if (pathname.endsWith('/cluster/resources')) return json({ data: [{ name: 'owned', node: 'alpha', vmid: 100 }] })
    if (pathname.endsWith('/qemu/100/config')) return json({ data: config })
    if (pathname.endsWith('/status/current')) return json({ data: { status: power } })
    if (pathname.endsWith('/snapshot')) return json({ data: [] })
    if (pathname.endsWith('/storage')) {
      assert.deepEqual(Object.fromEntries(searchParams), { content: 'backup', enabled: '1' })
      return json({ data: [{ storage: 'remote', active: 1 }, { storage: 'local', active: 1 }, { storage: 'offline', active: 0 }] })
    }
    if (pathname.endsWith('/content')) {
      assert.deepEqual(Object.fromEntries(searchParams), { content: 'backup', vmid: '100' })
      if (pathname.endsWith('/remote/content')) {
        return unreadable ? { status: 403 } : json({ data: [{ volid: pbs, ctime: 1797012000, vmid: 100 }] })
      }
      assert.ok(pathname.endsWith('/local/content'))
      return json({ data: [fileRow, { ...fileRow, volid: stale }, { ...fileRow, volid: foreign }, ...(duplicate ? [fileRow] : [])] })
    }
    if (pathname.endsWith('/vzdump/extractconfig')) {
      const volume = searchParams.get('volume')
      extracted.push(volume)
      return json({ data: contents.get(volume) })
    }
    if (pathname.endsWith('/qemu')) {
      assert.equal(opts.method, 'POST')
      writes.push(Object.fromEntries(new URLSearchParams(opts.body)))
      if (lost) throw Error('lost provider response')
      return json({ data: taskId })
    }
    assert.ok(pathname.endsWith('/tasks/' + encodeURIComponent(taskId) + '/status'))
    assert.equal(opts.method, 'GET')
    return json({ data: task })
  })('compute-operations/proxmox')
  const conn = { url: 'https://pve.example.invalid:8006' }
  const read = async () => (await proxmoxOperation(conn, { ...common, recoverySnapshotPage: 1 }, '', true)).recovery
  const restore = (id, inspect = false, reference = '') => proxmoxOperation(conn,
    { ...common, action: 'RESTORE_BACKUP', restoreImageId: id }, reference, inspect)
  const inventory = await read()
  assert.equal(inventory.images.length, 2)
  const [pbsImage, fileImage] = inventory.images
  assert.ok(inventory.images.every(image => image.kind === 'backup' && /^pve-archive-[a-f0-9]{64}$/.test(image.id)))
  assert.ok(!JSON.stringify(inventory).includes(file))
  assert.ok(extracted.includes(stale) && !extracted.includes(foreign))
  unreadable = true
  assert.deepEqual((await read()).images, [fileImage])
  assert.equal((await read()).archivesUnavailable, true)
  unreadable = false
  duplicate = true
  assert.deepEqual((await read()).images, [pbsImage])
  assert.equal((await restore(fileImage.id)).code, 'RESTORE_IMAGE_INELIGIBLE')
  duplicate = false
  contents.set(file, '#other\nname: owned\n[old]\n#binding\n')
  assert.equal((await restore(fileImage.id)).code, 'RESTORE_IMAGE_INELIGIBLE')
  contents.set(file, owned)
  power = 'running'
  assert.equal((await restore(fileImage.id)).code, 'SERVER_MUST_BE_OFF')
  power = 'stopped'
  config.protection = 1
  assert.equal((await restore(fileImage.id)).code, 'RESTORE_SERVER_UNAVAILABLE')
  delete config.protection
  assert.equal((await restore(pbs)).code, 'RESTORE_IMAGE_INVALID')
  assert.equal(writes.length, 0)
  assert.equal((await restore(fileImage.id)).reference, taskId)
  assert.equal((await restore(fileImage.id, true, taskId)).state, 'PENDING')
  assert.equal((await restore(fileImage.id, true, taskId.replace('qmrestore', 'qmrollback'))).state, 'UNKNOWN')
  task.status = 'stopped'
  task.exitstatus = 'incomplete'
  assert.equal((await restore(fileImage.id, true, taskId)).state, 'UNKNOWN')
  task.exitstatus = 'OK'
  assert.equal((await restore(fileImage.id, true, taskId)).data.powerState, 'STOPPED')
  assert.equal((await restore(pbsImage.id)).reference, taskId)
  lost = true
  assert.equal((await restore(pbsImage.id)).state, 'UNKNOWN')
  assert.equal((await restore(pbsImage.id, true)).state, 'UNKNOWN')
  assert.deepEqual(writes, [file, pbs, pbs].map(archive => ({ vmid: '100', archive, force: '1', start: '0' })))
})

test('WHM backs up and restores only the verified account through one dedicated session', async () => {
  const username = 'mc17a2f9'
  const id = '2f307f24-1fa9-4cc0-9efe-53ad4894e126'
  const archive = '/var/lib/mobocom/whm-recovery/' + id + '/cpmove-' + username + '.tar.gz'
  const backupRef = 'mc17a2f920261219101000abcdef'
  const transferRef = 'localrestore20261219101200abcdef'
  const account = { user: username, owner: 'root', suspended: 0, domain: common.name }
  const writes = []
  let duplicate = false, lost = false, absent = false
  let backupState = 'INPROGRESS', transferState = 'RESTORE_INPROGRESS'
  let exitCode
  let backupLog = 'pkgacctfile is: ' + archive + '\npkgacct completed\n'
  const item = { queue: 'RESTORE', item: username, logfile: 'item-RESTORE-AccountLocal-' + username }
  const counts = { warnings: 0, skipped_items: 0, altered_items: 0, dangerous_items: 0 }
  const entries = [
    { type: 'control', contents: { ...item, action: 'process-item' } },
    { type: 'control', contents: { ...item, action: 'success-item', msg: counts } },
  ]
  const { whmOperation } = drivers(async (url, opts) => {
    const parsed = new URL(url)
    const command = parsed.pathname.split('/').pop()
    parsed.searchParams.delete('api.version')
    const args = Object.fromEntries(parsed.searchParams)
    assert.equal(opts.method, 'GET')
    let data
    switch (command) {
      case 'listaccts':
        assert.deepEqual(args, { search: username, searchtype: 'user', searchmethod: 'exact' })
        data = { acct: absent ? [] : duplicate ? [account, account] : [account] }
        break
      case 'start_background_pkgacct':
        writes.push([command, args])
        data = { session_id: backupRef }
        break
      case 'get_pkgacct_session_state':
        assert.deepEqual(args, { session_id: backupRef })
        data = { state: backupState, exit_code: exitCode }
        break
      case 'fetch_pkgacct_master_log':
        assert.deepEqual(args, { session_id: backupRef })
        data = { log: backupLog }
        break
      case 'start_local_cpmove_restore':
        writes.push([command, args])
        if (lost) throw Error('Lost provider response')
        data = { transfer_session_id: transferRef }
        break
      case 'get_transfer_session_state':
        assert.deepEqual(args, { transfer_session_id: transferRef })
        data = { state_name: transferState }
        break
      case 'fetch_transfer_session_log':
        assert.deepEqual(args, { transfer_session_id: transferRef, logfile: 'master.log' })
        data = { log: entries.map(entry => JSON.stringify(entry)).join('\n') }
        break
      default: assert.fail('Unexpected WHM command: ' + command)
    }
    return json({ metadata: { result: 1 }, data })
  })('whm-operations')
  const conn = { url: 'https://whm.example.invalid:2087', username: 'root', config: {} }
  const snap = { ...common, action: 'SNAPSHOT', observe: false, operationId: id, username, resourceId: username }
  const target = { ...snap, action: 'RESTORE_BACKUP', restoreImageId: id, restoreBackupSession: backupRef }
  const restore = (inspect = false, reference = '') => whmOperation(conn, target, inspect, reference)
  duplicate = true
  assert.equal((await restore()).state, 'FAILED')
  duplicate = false
  account.owner = 'other'
  assert.equal((await restore()).state, 'FAILED')
  account.owner = 'root'
  account.suspended = 1
  assert.equal((await restore()).state, 'FAILED')
  account.suspended = 0
  assert.equal((await whmOperation(conn, { ...target, restoreBackupSession: '/tmp/test' })).state, 'FAILED')
  assert.equal(writes.length, 0)
  assert.equal((await whmOperation(conn, snap)).reference, backupRef)
  assert.equal((await whmOperation(conn, snap, true, backupRef)).state, 'PENDING')
  backupState = 'COMPLETED'
  assert.equal((await whmOperation(conn, snap, true, backupRef)).code, 'WHM_BACKUP_CONFIRMED')
  exitCode = 2
  assert.equal((await whmOperation(conn, snap, true, backupRef)).state, 'UNKNOWN')
  assert.equal((await restore()).state, 'FAILED')
  exitCode = 0
  backupLog += JSON.stringify({ type: 'error', contents: { msg: 'Database backup failed' } })
  assert.equal((await restore()).state, 'FAILED')
  backupLog = 'pkgacctfile is: ' + archive + '\npkgacct completed\n'
  backupLog = backupLog.replace('cpmove-' + username, 'cpmove-foreign')
  assert.equal((await whmOperation(conn, snap, true, backupRef)).state, 'UNKNOWN')
  assert.equal((await restore()).state, 'FAILED')
  backupLog = 'pkgacctfile is: ' + archive + '\npkgacct completed\n'
  assert.equal((await restore()).reference, transferRef)
  absent = true
  assert.equal((await restore(true, transferRef)).state, 'PENDING')
  transferState = 'COMPLETED'
  assert.equal((await restore(true, transferRef)).state, 'UNKNOWN')
  absent = false
  entries[1].contents.item = 'foreign'
  assert.equal((await restore(true, transferRef)).state, 'UNKNOWN')
  entries[1].contents.item = username
  counts.skipped_items = 1
  assert.equal((await restore(true, transferRef)).state, 'UNKNOWN')
  counts.skipped_items = 0
  assert.equal((await restore(true, transferRef)).code, 'RESTORE_CONFIRMED')
  lost = true
  assert.equal((await restore()).state, 'UNKNOWN')
  assert.equal((await restore(true)).state, 'UNKNOWN')
  assert.deepEqual(writes, [
    ['start_background_pkgacct', {
      user: username, tarroot: archive.slice(0, archive.lastIndexOf('/')), compressionsetting: 'compress',
      skipresellerconfig: '1', skipshell: '1', skipapitokens: '1', skipauthnlinks: '1',
    }],
    ...Array.from({ length: 2 }, () => ['start_local_cpmove_restore', {
      cpmovepath: archive, username, restricted: '1', overwrite: '1', delete_archive: '0',
    }]),
  ])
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

test('Joker modifies only the bound nameserver list and confirms by exact transaction and readback', async () => {
  const target = ['new1.example.org', 'new2.example.org']
  const previous = ['old1.example.org', 'old2.example.org']
  const input = {
    ...common, observe: false, action: 'SET_NAMESERVERS', nameservers: target,
    operationId: 'ddcdd506-97a6-4a68-b1d5-6391ae8dddc0', config: { expectedNameservers: previous },
  }
  let observed = previous, resultStatus = 'ack', actualDomain = input.name, transactionDomain = input.name, foreign = false, resultShape = 7
  let lost = false
  const writes = []
  const dmapi = (headers, body = '') => ({ status: 200, text: headers + '\n\n' + body })
  const { jokerOperation } = drivers(async (url, options) => {
    assert.equal(new URL(url).hostname, 'dmapi.joker.com')
    const form = new URLSearchParams(options.body)
    const path = new URL(url).pathname.split('/').pop()
    switch (path) {
      case 'login': return dmapi('Auth-SID: fixture-session')
      case 'logout': return dmapi('Status-Code: 0')
      case 'query-domain-list':
        assert.equal(form.get('pattern'), input.name)
        return dmapi('Status-Code: 1000', (foreign ? 'another.org' : input.name) + ' 2049-01-01')
      case 'query-whois':
        assert.equal(form.get('domain'), input.name)
        return dmapi('Status-Code: 1000', ['Domain Name: ' + actualDomain, ...observed.map(host => 'Name Server: ' + host)].join('\n'))
      case 'domain-modify':
        writes.push(Object.fromEntries(form))
        if (lost) throw Error('lost response')
        return dmapi('Status-Code: 1000\nProc-ID: dns-1')
      case 'result-list':
        assert.equal(form.get('cltrid'), input.operationId)
        assert.equal(form.get('rtype'), 'domain-modify')
        assert.equal(form.get('objid'), input.name)
        return dmapi('Status-Code: 1000', [
          '20261215200000', 'tracking', 'dns-1', 'domain-modify',
          ...(resultShape === 7 ? [transactionDomain] : []), resultStatus, input.operationId,
        ].join(' '))
      default: assert.fail('unexpected operation ' + path)
    }
  })('joker-operations')
  const run = (inspect, reference = 'dns-1') => jokerOperation({ config: {}, secret: 'fixture' }, input, reference, inspect)
  foreign = true
  assert.equal((await run(false)).state, 'FAILED')
  foreign = false
  actualDomain = 'other.org'
  assert.equal((await run(false)).state, 'FAILED')
  actualDomain = input.name
  observed = ['drift1.example.org', 'drift2.example.org']
  assert.equal((await run(false)).code, 'REGISTRY_DNS_CHANGED')
  assert.equal(writes.length, 0)
  observed = previous
  assert.equal((await run(false)).state, 'PENDING')
  assert.deepEqual(writes[0], { domain: input.name, 'ns-list': target.join(':'), cltrid: input.operationId, 'auth-sid': 'fixture-session' })
  assert.equal((await run(true)).state, 'PENDING', 'an ack does not prove that the configuration matches')
  observed = target
  transactionDomain = 'other.org'
  assert.equal((await run(true)).state, 'PENDING')
  transactionDomain = input.name
  resultStatus = '?'
  assert.equal((await run(true)).state, 'PENDING')
  resultStatus = 'ack'
  assert.deepEqual((await run(true)).data.nameservers, target)
  assert.equal(writes.length, 1)
  assert.equal((await run(false)).state, 'DONE', 'already applied does not write again')
  assert.equal(writes.length, 1)
  observed = previous
  lost = true
  assert.equal((await run(false)).state, 'UNKNOWN')
  lost = false
  observed = target
  resultShape = 6
  assert.equal((await run(true, '')).state, 'DONE')
  assert.equal(writes.length, 2, 'lost response reconciles by reads')
  resultStatus = 'nack'
  assert.equal((await run(true)).code, 'REGISTRY_DNS_FINAL_REJECTED')
})
