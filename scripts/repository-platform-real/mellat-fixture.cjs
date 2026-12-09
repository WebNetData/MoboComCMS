const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const runtime = require('./runtime.cjs')

const STATE_VERSION = 'mobocom-mellat-fixture.v1'
const MAX_BYTES = 16 * 1024
const CALLBACK = 'http://localhost:3000/api/payment/mellat/callback'
const METHODS = ['bpPayRequest', 'bpVerifyRequest', 'bpInquiryRequest', 'bpSettleRequest', 'bpReversalRequest']
const REF_METHODS = new Set(METHODS.slice(1))
const AUTH = ['terminalId', 'userName', 'userPassword']
const PAY_FIELDS = [...AUTH, 'orderId', 'amount', 'localDate', 'localTime', 'additionalData', 'callBackUrl', 'payerId', 'mobileNo']
const REF_FIELDS = [...AUTH, 'orderId', 'saleOrderId', 'saleReferenceId']

function validateContext(c) {
  assert.equal(process.platform, 'linux')
  assert.equal(process.getuid(), 1000, 'fixture requires uid 1000')
  assert.match(c.nonce, /^[a-f0-9]{8}$/)
  assert.match(c.sourceCommit, /^[a-f0-9]{40}$/)
  assert.equal(c.workspace, `/tmp/mobocom-platform-e2e-${c.nonce}`)
  assert.equal(path.resolve(c.workspace), c.workspace)
  assert.equal(fs.realpathSync(c.workspace), c.workspace)
  assert.equal(fs.realpathSync(process.cwd()), c.workspace)
  const loaded = runtime.readRuntime(path.join(c.workspace, 'runtime.json'))
  assert.equal(loaded.nonce, c.nonce)
  assert.equal(loaded.sourceCommit, c.sourceCommit)
  assert.equal(loaded.workspace, c.workspace)
}

function stateFile(c, opt = {}) {
  validateContext(c)
  assert.deepEqual(Object.keys(opt), opt.unit === undefined ? [] : ['unit'])
  if (opt.unit !== undefined) assert.equal(typeof opt.unit, 'boolean')
  const file = path.join(c.workspace, opt.unit ? 'mellat-fixture-unit-state.json' : 'mellat-fixture-state.json')
  if (fs.existsSync(file)) assert.equal(fs.lstatSync(file).isSymbolicLink(), false, 'state symlink forbidden')
  return file
}

function emptyState(c) {
  return {
    stateVersion: STATE_VERSION,
    nonce: c.nonce,
    sourceCommit: c.sourceCommit,
    transactions: [],
    methodCounts: Object.fromEntries(METHODS.map((method) => [method, 0])),
    droppedVerifyResponses: 0,
  }
}

function validateState(state, c) {
  assert.equal(state.stateVersion, STATE_VERSION)
  assert.equal(state.nonce, c.nonce)
  assert.equal(state.sourceCommit, c.sourceCommit)
  assert.deepEqual(Object.keys(state).sort(), ['stateVersion','nonce','sourceCommit','transactions','methodCounts','droppedVerifyResponses'].sort())
  assert(Array.isArray(state.transactions) && state.transactions.length <= 64)
  assert(Number.isInteger(state.droppedVerifyResponses) && state.droppedVerifyResponses >= 0)
  assert.deepEqual(Object.keys(state.methodCounts).sort(), [...METHODS].sort())
  for (const count of Object.values(state.methodCounts)) assert(Number.isInteger(count) && count >= 0)
  for (const tx of state.transactions) {
    assert.deepEqual(Object.keys(tx).sort(), ['orderId','refId','amountRial','saleReferenceId','verified','settled','reversed','counts'].sort())
    for (const key of ['orderId', 'amountRial', 'saleReferenceId']) positiveDigits(tx[key], 9999999999999999n)
    assert(BigInt(tx.amountRial) <= 5000000000n)
    assert(new RegExp('^OWNED' + c.nonce + '[a-f0-9]{2}$').test(tx.refId))
    for (const key of ['verified', 'settled', 'reversed']) assert.equal(typeof tx[key], 'boolean')
    assert.deepEqual(Object.keys(tx.counts).sort(), ['inquiry', 'pay', 'reversal', 'settle', 'verify'])
    for (const count of Object.values(tx.counts)) assert(Number.isInteger(count) && count >= 0)
  }
  return state
}

function readState(c, opt = {}) {
  const file = stateFile(c, opt)
  if (!fs.existsSync(file)) return emptyState(c)
  const stat = fs.lstatSync(file)
  assert.equal(stat.isSymbolicLink(), false)
  assert.equal(stat.mode & 0o777, 0o600)
  return validateState(JSON.parse(fs.readFileSync(file, 'utf8')), c)
}

function writeState(c, state, opt = {}) {
  validateState(state, c)
  const file = stateFile(c, opt)
  const temp = `${file}.next`
  if (fs.existsSync(temp)) assert.equal(fs.lstatSync(temp).isSymbolicLink(), false)
  const fd = fs.openSync(temp, 'wx', 0o600)
  try {
    fs.writeFileSync(fd, JSON.stringify(state))
    fs.fsyncSync(fd)
  } finally {
    fs.closeSync(fd)
  }
  fs.chmodSync(temp, 0o600)
  assert.equal(fs.lstatSync(temp).isSymbolicLink(), false)
  fs.renameSync(temp, file)
  const directory = fs.openSync(path.dirname(file), 'r')
  try { fs.fsyncSync(directory) } finally { fs.closeSync(directory) }
  assert.equal(fs.lstatSync(file).mode & 0o777, 0o600)
}

function parseXml(xml) {
  assert(Buffer.byteLength(xml, 'utf8') <= MAX_BYTES)
  assert(!/<!(?:DOCTYPE|ENTITY)\b/i.test(xml))
  const envelope = xml.match(/^\s*(?:<\?xml[^?]*\?>\s*)?<([\w.-]+:)?Envelope\b[^>]*>\s*(?:<(?:[\w.-]+:)?Header\s*\/>\s*)?<([\w.-]+:)?Body\b[^>]*>([\s\S]*)<\/\2Body>\s*<\/\1Envelope>\s*$/i)
  assert(envelope, 'invalid SOAP envelope')
  const methodMatch = envelope[3].match(/^\s*<([\w.-]+:)?(bp(?:Pay|Verify|Inquiry|Settle|Reversal)Request)\b[^>]*>([\s\S]*)<\/\1\2>\s*$/i)
  assert(methodMatch, 'invalid SOAP method')
  const method = methodMatch[2]
  assert(METHODS.includes(method), 'unsupported SOAP method')
  const allowed = new Set(method === 'bpPayRequest' ? PAY_FIELDS : REF_FIELDS)
  const fields = {}
  const source = methodMatch[3]
  const tagPattern = /<([A-Za-z_][\w.-]*:)?([A-Za-z_][\w.-]*)\b[^>]*>([\s\S]*?)<\/\1\2>/g
  let match
  let end = 0
  while ((match = tagPattern.exec(source))) {
    assert(/^\s*$/.test(source.slice(end, match.index)), 'nested or malformed tags')
    const name = match[2]
    assert(allowed.has(name) && fields[name] === undefined, 'unknown or duplicate field')
    assert(!/<[!?]/.test(match[3]) && !/<\/?[A-Za-z_]/.test(match[3]), 'nested field')
    fields[name] = match[3]
    end = tagPattern.lastIndex
  }
  assert(/^\s*$/.test(source.slice(end)), 'malformed field list')
  for (const name of AUTH) assert(fields[name] !== undefined)
  if (method === 'bpPayRequest') assert(PAY_FIELDS.filter((name) => !AUTH.includes(name)).every((name) => fields[name] !== undefined || name === 'additionalData' || name === 'mobileNo'))
  else for (const name of REF_FIELDS.slice(3)) assert(fields[name] !== undefined)
  return { method, fields }
}

function text(value, max = 256) {
  assert(typeof value === 'string' && value.length <= max && !/[<>\r\n]/.test(value))
  return value
}
function positiveDigits(value, max) {
  assert(typeof value === 'string' && /^[1-9]\d{0,15}$/.test(value))
  const number = BigInt(value)
  assert(number > 0n && number <= BigInt(max))
  return value
}
function auth(fields) {
  assert.equal(fields.terminalId, '1')
  assert.equal(fields.userName, 'owned-fixture')
  assert.equal(fields.userPassword, 'owned-fixture')
}
function soapResponse(code, ref) {
  return `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"><soapenv:Body><return>${code}${ref ? `, ${ref}` : ''}</return></soapenv:Body></soapenv:Envelope>`
}

function startMellatFixture(c, opt = {}) {
  validateContext(c)
  const stateOptions = opt.unit ? { unit: true } : {}
  const server = http.createServer((req, res) => {
    if (!['127.0.0.1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)) return res.writeHead(403).end()
    if (req.method !== 'POST' || req.url !== '/soap' || !/^text\/xml(?:;|$)/i.test(req.headers['content-type'] || '')) return res.writeHead(404).end()
    const chunks = []; let size = 0
    req.setTimeout(5000, () => req.destroy())
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BYTES) req.destroy()
      else chunks.push(chunk)
    })
    req.on('error', () => {})
    req.on('end', () => {
      try {
        const { method, fields } = parseXml(Buffer.concat(chunks).toString('utf8'))
        auth(fields)
        const state = readState(c, stateOptions)
        state.methodCounts[method]++
        let code = '0'
        let ref
        if (method === 'bpPayRequest') {
          const orderId = positiveDigits(fields.orderId, 9999999999999999n)
          const amount = positiveDigits(fields.amount, 5000000000n)
          assert.equal(fields.callBackUrl, CALLBACK)
          if (fields.additionalData !== undefined) text(fields.additionalData, 256)
          const existing = state.transactions.find((tx) => tx.orderId === orderId)
          if (existing) {
            existing.counts.pay++
            if (existing.amountRial !== amount) code = '21'
            else ref = existing.refId
          } else {
            const counter = state.transactions.length + 1
            ref = `OWNED${c.nonce}${counter.toString(16).padStart(2, '0')}`
            state.transactions.push({ orderId, refId: ref, amountRial: amount, saleReferenceId: String(8000000000 + counter), verified: false, settled: false, reversed: false, counts: { pay: 1, verify: 0, inquiry: 0, settle: 0, reversal: 0 } })
          }
        } else {
          const orderId = positiveDigits(fields.orderId, 9999999999999999n)
          const saleOrderId = positiveDigits(fields.saleOrderId, 9999999999999999n)
          const saleReferenceId = positiveDigits(fields.saleReferenceId, 9999999999999999n)
          assert.equal(orderId, saleOrderId)
          const tx = state.transactions.find((item) => item.saleReferenceId === saleReferenceId)
          if (!tx || tx.orderId !== orderId) code = '25'
          else if (tx.reversed) code = '48'
          else if (method === 'bpVerifyRequest') {
            tx.counts.verify++
            if (state.droppedVerifyResponses === 0) {
              state.droppedVerifyResponses = 1
              writeState(c, state, stateOptions)
              return req.socket.destroy()
            }
            if (tx.verified) code = '43'
            else tx.verified = true
          } else if (method === 'bpInquiryRequest') {
            tx.counts.inquiry++
            tx.verified = true
          } else if (method === 'bpSettleRequest') {
            tx.counts.settle++
            if (tx.settled) code = '45'
            else if (!tx.verified) code = '25'
            else tx.settled = true
          } else if (method === 'bpReversalRequest') {
            tx.counts.reversal++
            if (tx.reversed) code = '48'
            else tx.reversed = true
          }
        }
        writeState(c, state, stateOptions)
        res.writeHead(200, { 'content-type': 'text/xml; charset=utf-8', connection: 'close' })
        res.end(soapResponse(code, ref))
      } catch {
        res.writeHead(400, { 'content-type': 'text/xml; charset=utf-8', connection: 'close' })
        res.end(soapResponse('25'))
      }
    })
  })
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen({ host: '127.0.0.1', port: 0 }, () => {
      server.removeListener('error', reject)
      resolve({ url: `http://127.0.0.1:${server.address().port}/soap`, server, close: () => new Promise((done) => server.close(done)) })
    })
  })
}

module.exports = { startMellatFixture, readState }

