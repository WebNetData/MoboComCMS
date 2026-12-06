const { test } = require('node:test'), assert = require('node:assert/strict'), source = require('./connected-source-loader.cjs')

function assertOmitted(value, markers) {
  const text = JSON.stringify(value)
  assert.ok(markers.every(marker => !text.includes(marker)), 'diagnostics must omit the synthetic private values')
}

async function capturedErrors(run) {
  const previous = console.error
  const entries = []
  console.error = line => entries.push(JSON.parse(line))
  try { await run() } finally { console.error = previous }
  return entries
}

test('diagnostic boundary redacts logger fields and shared runtime metrics', async () => {
  const load = source()
  const { logEvent } = load('src/platform/observability/logger.ts')
  const { metricsSnapshot, recordError } = load('src/platform/observability/metrics.ts')
  const secretText = 'fixture-text-sensitive'
  const urlPassword = 'fixture-url-sensitive'
  const urlQuery = 'fixture-query-sensitive'
  const header = 'fixture-header-sensitive'
  const nested = 'fixture-nested-sensitive'
  const spoken = 'fixture-unlabelled-delimiter'
  const rows = await capturedErrors(() => {
    logEvent('error', 'fixture.diagnostic', {
      error: new Error(`P2022 password=${secretText}`),
      sourceUrl: `https://test-user:${urlPassword}@provider.example.invalid/status?trace=${urlQuery}#private-fragment`,
      path: `GET /admin/jobs/123?search=${urlQuery}#private-fragment`,
      nested: { sessionToken: nested, headers: { authorization: `Bearer ${header}` }, status: 503 },
      event: 'incorrect.event',
      level: 'info',
    })
    recordError('fixture.metric', `P2022 api_key=${nested} token ${spoken}`, `/admin/status?debug=${urlQuery}`)
  })
  assert.equal(rows.length, 1)
  assert.equal(rows[0].event, 'fixture.diagnostic')
  assert.equal(rows[0].level, 'error')
  assert.equal(rows[0].nested.status, 503)
  const errors = metricsSnapshot().errors.filter(item => item.event.startsWith('fixture.'))
  assert.equal(errors.length, 2)
  assert.ok(errors.some(item => item.path === 'GET /admin/jobs/:id'))
  assert.ok(errors.some(item => item.event === 'fixture.metric' && item.message.includes('P2022') && item.path === '/admin/status'))
  assertOmitted([rows, errors], [secretText, urlPassword, urlQuery, header, nested, spoken, 'private-fragment', 'test-user', 'incorrect.event'])
})

test('unhandled requests log only the framework route template and bounded error details', async () => {
  const load = source()
  const { onRequestError } = load('src/instrumentation.ts')
  const { metricsSnapshot } = load('src/platform/observability/metrics.ts')
  const previous = process.env.NEXT_RUNTIME
  const marker = 'fixture-request-private'
  try {
    process.env.NEXT_RUNTIME = 'nodejs'
    const request = { method: 'GET', path: `/admin/jobs/${marker}?test=${marker}`, headers: { authorization: marker } }
    const context = { routePath: '/admin/jobs/[id]/page', routeType: 'render', routerKind: 'App Router' }
    const rows = await capturedErrors(async () => {
      await onRequestError(Object.assign(new TypeError(marker), { code: 'P2022' }), request, context)
      await onRequestError(Object.assign(new Error(marker), { name: marker, code: marker }), request, undefined)
    })
    assert.deepEqual(rows.map(row => [row.error, row.path || '']), [
      ['TypeError P2022', 'GET /admin/jobs/[id]/page'],
      ['Error', ''],
    ])
    const errors = metricsSnapshot().errors.filter(item => item.event === 'request.unhandled')
    assert.deepEqual(errors.map(row => [row.message, row.path]), [
      ['Error', ''],
      ['TypeError P2022', 'GET /admin/jobs/[id]/page'],
    ])
    assertOmitted([rows, errors], [marker])
  } finally {
    if (previous === undefined) delete process.env.NEXT_RUNTIME
    else process.env.NEXT_RUNTIME = previous
  }
})

test('site operations: errors group by signature, personal data is removed, causes map to allowed paths', () => {
  const o = source()('src/modules/ai/domain/site-operations.ts')
  const at = i => new Date(Date.UTC(2026, 10, 9, 10, i)).toISOString()
  const groups = o.groupErrors([
    { source: 'server', at: at(1), event: 'api.order', message: "TypeError: Cannot read properties of undefined (reading 'id') order 123", path: '/api/orders/123' },
    { source: 'server', at: at(2), event: 'api.order', message: "TypeError: Cannot read properties of undefined (reading 'id') order 456", path: '/api/orders/456' },
    { source: 'mail', at: at(3), event: 'mail.send', message: 'Invalid login: 535 auth failed for owner@example.com' },
    { source: 'job', at: at(4), event: 'search.rebuild', message: 'P2021 relation "SearchDoc" does not exist' },
  ])
  assert.equal(groups.length, 3)
  assert.equal(groups[0].count, 2)
  assert.deepEqual(groups[0].paths, ['/api/orders/#'])
  assert.equal(groups[0].cause.id, 'code')
  assert.deepEqual(groups[0].cause.action, { kind: 'engineering', mode: 'DEVELOP' })
  const mail = groups.find(g => g.source === 'mail')
  assert.equal(mail.cause.action.href, '/admin/email')
  assert(!JSON.stringify(mail).includes('owner@example.com'))
  assert.equal(groups.find(g => g.source === 'job').cause.id, 'migration')
  assert.equal(o.probableCause({ source: 'server', event: 'proxy', signature: '502 Bad Gateway' }).action.mode, 'REPAIR')
  assert.equal(o.probableCause({ source: 'ai', event: 'ai.support', signature: 'custom unavailable #', samples: ['custom unavailable 502'] }).id, 'ai-provider')
  assert.equal(o.probableCause({ source: 'ai', event: 'ai.admin', signature: 'gemini quota #' }).id, 'ai-credential')
  assert.match(o.sanitize('token=abc123 call 09121234567 from 10.0.0.1'), /token=<redacted> call <phone> from <ip>/)
  assert(!o.engineeringBrief(mail).includes('example.com'))
})

test('operations groups and AI prompts keep useful diagnostics without private URL or header contents', () => {
  const { groupErrors, summaryPrompt, engineeringBrief } = source()('src/modules/ai/domain/site-operations.ts')
  const credential = 'fixture-auth-private'
  const input = 'fixture-query-private'
  const path = `GET /admin/jobs/123?trace=${input}`
  const date = '2026-12-06T00:00:00Z'
  const groups = groupErrors([
    { source: 'server', at: date, event: 'request.unhandled', message: `ECONNRESET Authorization: Bearer ${credential}`, path },
    { source: 'server', at: date, event: 'request.unhandled', message: `ECONNRESET Authorization: Bearer ${credential}`, path: path.replace('/123', '/456') },
  ])
  assert.equal(groups.length, 1)
  assert.equal(groups[0].count, 2)
  assert.equal(groups[0].cause.id, 'network')
  assert.deepEqual(groups[0].paths, ['GET /admin/jobs/#'])
  assertOmitted([groups, summaryPrompt(groups), engineeringBrief(groups[0])], [credential, input])
})

test('site operations: the model summary is bounded and may only name known groups', () => {
  const o = source()('src/modules/ai/domain/site-operations.ts')
  const s = o.parseSummary(JSON.stringify({ summary: 'خلاصه https://evil.example <b>x</b>', findings: [{ groupId: 'a', cause: 'علت', confidence: 'high' }, { groupId: 'zzz', cause: 'ساختگی' }, { groupId: 'a', cause: 'دوم', confidence: 'certain' }] }), ['a'])
  assert.equal(s.findings.length, 2)
  assert.equal(s.findings[1].confidence, 'low')
  assert(!s.summary.includes('http') && !s.summary.includes('<'))
  assert.throws(() => o.parseSummary('not json', ['a']))
  const w = source()('src/modules/ai/domain/workspace.ts'), now = Date.now(), base = { actor: '1', kind: 'engineering', instruction: 'x', source: '/admin/ai/site-operations', expires: now + 60000 }
  assert.equal(w.workspaceBrief({ ...base, mode: 'REPAIR' }, '1', 'engineering', now).mode, 'REPAIR')
  assert.equal(w.workspaceBrief({ ...base, mode: 'DEPLOY' }, '1', 'engineering', now), null)
  assert.equal(w.workspaceBrief({ ...base, kind: 'operations', mode: 'REPAIR' }, '1', 'operations', now), null)
})
