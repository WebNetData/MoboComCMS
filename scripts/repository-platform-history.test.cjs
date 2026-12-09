const test = require('node:test')
const assert = require('node:assert/strict')
const sourceLoader = require('./connected-source-loader.cjs')

const load = sourceLoader({})
const { parsePlatformHistoryQuery, parsePlatformHistoryResponse } = load('src/modules/repository/domain/platform-history.ts')

const iso = '2025-01-02T03:04:05.006Z'
const receipt = (overrides = {}) => ({
  id: 2,
  requestId: 'req_abcdefghijklmnopqrstuvwxyz1234567890',
  operation: 'BUY',
  licenseId: 7,
  months: 1,
  priceMinor: '8000000',
  currency: 'IRT',
  entitlementUntil: iso,
  createdAt: iso,
  repeated: false,
  ...overrides,
})
const response = (rows = [receipt()], overrides = {}) => ({ rows, total: rows.length, page: 1, pageSize: 25, ...overrides })
const rejects = (fn, message) => assert.throws(fn, message ? new RegExp(message) : undefined)

test('query parser accepts defaults and valid page boundaries', () => {
  assert.deepEqual(parsePlatformHistoryQuery(undefined), { page: 1 })
  assert.deepEqual(parsePlatformHistoryQuery(null), { page: 1 })
  assert.deepEqual(parsePlatformHistoryQuery({}), { page: 1 })
  assert.deepEqual(parsePlatformHistoryQuery({ page: '1' }), { page: 1 })
  assert.deepEqual(parsePlatformHistoryQuery({ page: '10000' }), { page: 10000 })
})

test('query parser rejects malformed, repeated, non-plain, and out-of-range pages', () => {
  for (const value of ['', 0, '0', '01', '\n1', -1, '-1', 1.5, '1.5', 10001, '10001', 'unknown']) rejects(() => parsePlatformHistoryQuery({ page: value }))
  rejects(() => parsePlatformHistoryQuery({ page: ['1'] }))
  rejects(() => parsePlatformHistoryQuery({ page: ['1', '2'] }))
  rejects(() => parsePlatformHistoryQuery({ page: '1', userId: 'x' }))
  rejects(() => parsePlatformHistoryQuery(Object.create({ page: '1' })))
  rejects(() => parsePlatformHistoryQuery(new Map([['page', '1']])))
})

test('response parser enforces exact top-level fields, row shape, metadata, ordering, and expected page', () => {
  assert.deepEqual(parsePlatformHistoryResponse(response(), 1), response())
  assert.deepEqual(parsePlatformHistoryResponse({ rows: [], total: 0, page: 10000, pageSize: 25 }, 10000), { rows: [], total: 0, page: 10000, pageSize: 25 })
  for (const extra of ['owner', 'userId', 'walletId', 'hash', 'privateField']) rejects(() => parsePlatformHistoryResponse({ ...response(), [extra]: 1 }))
  for (const extra of ['email', 'source', 'ownerId', 'walletAccountId', 'walletTxId']) rejects(() => parsePlatformHistoryResponse(response([receipt({ [extra]: 'private' })])))
  rejects(() => parsePlatformHistoryResponse(response(), 2))
  rejects(() => parsePlatformHistoryResponse({ ...response(), rows: [receipt({ id: 1 }), receipt({ id: 2 })], total: 2 }))
  rejects(() => parsePlatformHistoryResponse({ ...response(), rows: [receipt()], total: 0 }))
  rejects(() => parsePlatformHistoryResponse({ ...response(), pageSize: 24 }))
  rejects(() => parsePlatformHistoryResponse({ ...response(), page: 0 }))
  rejects(() => parsePlatformHistoryResponse({ ...response(), page: 10001 }))
  rejects(() => parsePlatformHistoryResponse({ ...response(), total: Number.MAX_SAFE_INTEGER + 1 }))
  rejects(() => parsePlatformHistoryResponse({ ...response(), total: -1 }))
  rejects(() => parsePlatformHistoryResponse({ ...response(), rows: Array.from({ length: 26 }, (_, i) => receipt({ id: 100 - i })) }))
  rejects(() => parsePlatformHistoryResponse({ ...response(), rows: [receipt({ id: 2 }), receipt({ id: 2 })], total: 2 }))
})

test('response parser validates every receipt field and privacy boundary', () => {
  const fields = ['id', 'requestId', 'operation', 'licenseId', 'months', 'priceMinor', 'currency', 'entitlementUntil', 'createdAt', 'repeated']
  for (const field of fields) {
    const row = receipt()
    delete row[field]
    rejects(() => parsePlatformHistoryResponse(response([row])))
  }
  for (const id of [0, -1, 1.2, 2147483648, '1']) rejects(() => parsePlatformHistoryResponse(response([receipt({ id })])))
  for (const licenseId of [0, -1, 1.2, 2147483648, '1']) rejects(() => parsePlatformHistoryResponse(response([receipt({ licenseId })])))
  for (const requestId of ['', 'req', ' req_abcdefghijklmnopqrstuvwxyz1234567890', 'req_abcdefghijklmnopqrstuvwxyz1234567890\n']) rejects(() => parsePlatformHistoryResponse(response([receipt({ requestId })])))
  for (const operation of ['RENEWED', '', null]) rejects(() => parsePlatformHistoryResponse(response([receipt({ operation })])))
  for (const months of [0, 2, '1', 1.5]) rejects(() => parsePlatformHistoryResponse(response([receipt({ months })])))
  for (const priceMinor of ['', '0', '01', ' 1', '1 ', '-1', '1.2', '900719925474100', '9007199254740991', 1]) rejects(() => parsePlatformHistoryResponse(response([receipt({ priceMinor })])))
  for (const currency of ['USD', '', null]) rejects(() => parsePlatformHistoryResponse(response([receipt({ currency })])))
  rejects(() => parsePlatformHistoryResponse(response([receipt({ repeated: true })])))
})

test('response parser accepts canonical finite timestamps and rejects calendar edge cases', () => {
  for (const value of ['2024-02-29T00:00:00.000Z', '9999-12-31T23:59:59.999Z']) assert.doesNotThrow(() => parsePlatformHistoryResponse(response([receipt({ createdAt: value, entitlementUntil: value })])))
  for (const value of ['0000-01-01T00:00:00.000Z', '2023-02-29T00:00:00.000Z', '2024-02-30T00:00:00.000Z', '2024-01-01T00:00:00Z', '2024-01-01T00:00:00.0010Z', '2024-01-01T00:00:00.000+00:00', '2024-01-01T00:00:00.000Z\n']) {
    rejects(() => parsePlatformHistoryResponse(response([receipt({ createdAt: value })])))
    rejects(() => parsePlatformHistoryResponse(response([receipt({ entitlementUntil: value })])))
  }
})

test('complete, final, empty and out-of-range pages and exact amount boundaries', () => {
 const rows=Array.from({length:25},(_,i)=>receipt({id:26-i}))
 assert.equal(parsePlatformHistoryResponse(response(rows,{total:26})).rows.length,25)
 assert.equal(parsePlatformHistoryResponse(response([receipt({id:1})],{total:26,page:2}),2).rows.length,1)
 assert.equal(parsePlatformHistoryResponse(response([],{total:26,page:10000}),10000).rows.length,0)
 assert.doesNotThrow(()=>parsePlatformHistoryResponse(response([receipt({priceMinor:'900719925474099'})])))
 for(const priceMinor of ['1\n','8\t','1e3'])assert.throws(()=>parsePlatformHistoryResponse(response([receipt({priceMinor})])))
 assert.throws(()=>parsePlatformHistoryResponse(response([receipt()],{total:26})))
})

const {NextRequest}=require('next/server')
function transport({vary,limit=true,limitError=false,fail,kind='history',capture}={}){
 const actual=sourceLoader({})('src/platform/http/response.ts')
 const mock={
  '@/platform/http/response':Object.fromEntries(['ok','err'].map(name=>[name,(...args)=>{const r=actual[name](...args);if(vary)r.headers.set('Vary',vary);return r}])),
  '@/platform/http/rate-limit':{clientIp:()=> '127.0.0.1',rateLimitStrict:async()=>{if(limitError)throw Error('SYNTHETIC_PRIVATE_DETAIL');return {ok:limit}}},
  '@/modules/repository/server/platform-commerce':{}
 }
 const loader=sourceLoader(mock),{RepoError}=loader('src/modules/repository/domain/repository.ts')
 const work=async(req,query)=>{if(capture)capture(query);if(fail==='known')throw new RepoError('controlled validation',422);if(fail)throw Error('SYNTHETIC_PRIVATE_DETAIL');return {rows:[],total:0,page:1,pageSize:25}}
 mock['@/modules/repository/server/platform-commerce']={getPlatformHistory:work,getPlatformOffer:work,getPlatformPurchase:work,purchasePlatformSubscription:work}
 const http=loader('src/modules/repository/server/http/platform.ts')
 return {http,request:new NextRequest('http://localhost:3000/api/repo/platform/purchases?page=1&page=2&userId=9',{method:kind==='post'?'POST':'GET',headers:{host:'localhost:3000',origin:'http://localhost:3000','content-type':'application/json'},...(kind==='post'?{body:'{}'}:{})})}
}
function privateResponse(r){assert.equal(r.headers.get('Cache-Control'),'private, no-store');assert.match(r.headers.get('Vary'),/cookie|\*/i)}
test('HTTP preserves duplicate/unknown fields for authenticated service validation and additive Vary',async()=>{
 let captured;const {http,request}=transport({vary:'Accept-Language',capture:q=>captured=q})
 const r=await http.GET_purchases(request);assert.equal(r.status,200);privateResponse(r)
 assert.match(r.headers.get('Vary'),/Accept-Language/);assert.deepEqual(captured.page,['1','2']);assert.equal(captured.userId,'9')
 assert.deepEqual(await r.json(),{rows:[],total:0,page:1,pageSize:25})
 for(const vary of ['Cookie','cookie','*']){const t=transport({vary});const result=await t.http.GET_purchases(t.request);assert.equal(result.headers.get('Vary'),vary)}
})
test('HTTP known errors, rate refusal and unknown failures remain private and redacted',async()=>{
 for(const [options,status]of [[{fail:'known'},422],[{limit:false},429],[{fail:'unknown'},500],[{limitError:true},500]]){
  const {http,request}=transport(options),r=await http.GET_purchases(request);assert.equal(r.status,status);privateResponse(r);assert.doesNotMatch(await r.text(),/SYNTHETIC_PRIVATE_DETAIL/)
 }
})
test('existing offer/payment unknown errors retain 500 without leaking error text',async()=>{
 for(const [method,kind]of [['GET','get'],['POST','post']])for(const options of [{fail:'unknown'},{limitError:true}]){
  const {http,request}=transport({...options,kind}),r=await http[method](request);assert.equal(r.status,500);privateResponse(r);assert.doesNotMatch(await r.text(),/SYNTHETIC_PRIVATE_DETAIL/)
 }
})
