const {test}=require('node:test'),assert=require('node:assert/strict'),load=require('./connected-source-loader.cjs')()
const {parseBotPayment,botCallbackUrl,botAcknowledged,botStatusDelivered}=load('src/modules/billing/domain/pay-bot.ts')
const {publicBotAddress}=load('src/modules/billing/server/pay/bot/transport.ts')
require('./pay-bank-notice.cases.cjs')
require('./pay-bale-collection.cases.cjs')
require('./pay-usdt-equivalent.cases.cjs')
require('./pay-bot-wallet.cases.cjs')
const input={api_key:'synthetic',amount:10000,order_id:'order-1',user_id:123456789,type:'purchase'}
test('bot request preserves exact Toman and admits bounded customer contact fields',()=>{
 const parsed=parseBotPayment({...input,first_name:'علی',username:'example',payment_count:3,register:1735689600,membership_days:-1,balance:25000})
 assert.deepEqual(parsed,{orderId:'order-1',amountRial:'100000',userId:'123456789',type:'purchase',paymentCount:3,membershipDays:-1,customerName:'علی',username:'example'})
 assert.equal(parseBotPayment({...input,phone_number:'09120001111'}).phone,'+989120001111')
 assert.throws(()=>parseBotPayment({...input,phone_number:'invalid'}))
 for(const amount of[0,-1,1.1,'0','010000','10000.5','1e4',' 10000','10000\n','900000000000001',Number.MAX_SAFE_INTEGER,NaN,Infinity])assert.throws(()=>parseBotPayment({...input,amount}))
 for(const patch of[{user_id:0},{user_id:1.1},{type:'paid'},{order_id:'../x'},{order_id:'x'.repeat(101)},{username:'@name'},{payment_count:-1},{membership_days:-2},{balance:-1},{amountRial:'1'}])assert.throws(()=>parseBotPayment({...input,...patch}))
})
test('decimal strings from a bot panel preserve amounts and routing claims',()=>{
 const numeric={...input,payment_count:3,register:1735689600,membership_days:45,balance:25000}
 const strings={...numeric,amount:'10000',user_id:'123456789',payment_count:'3',register:'1735689600',membership_days:'45',balance:'25000'}
 assert.deepEqual(parseBotPayment(strings),parseBotPayment(numeric))
 assert.equal(parseBotPayment({...input,amount:'900000000000000'}).amountRial,'9000000000000000')
 assert.deepEqual(parseBotPayment({...input,payment_count:null,membership_days:'',register:'',balance:null,username:null,first_name:null}),parseBotPayment(input))
 assert.equal(parseBotPayment({...input,payment_count:'0'}).paymentCount,0)
 assert.equal(parseBotPayment({...input,membership_days:'-1'}).membershipDays,-1)
})
test('rejects malformed numeric values with the field name and requires a literal order type',()=>{
 for(const field of ['payment_count','register','membership_days','balance']) {
  for(const value of [true,{},[],1.5,'-2','1.5','01','+1','1e3','۱۲','3\n','9007199254740992']) {
   assert.throws(()=>parseBotPayment({...input,[field]:value}),error=>error.status===422&&error.message.includes(field))
  }
 }
 assert.throws(()=>parseBotPayment({...input,type:['purchase']}),error=>error.status===422)
})
test('bot customer IDs normalize decimal strings to the existing numeric identity',()=>{
 for(const userId of [1,123456789,Number.MAX_SAFE_INTEGER]) {
  assert.deepEqual(parseBotPayment({...input,user_id:String(userId)}),parseBotPayment({...input,user_id:userId}))
 }
 for(const userId of [undefined,null,true,{},[],0,-1,1.1,Number.MAX_SAFE_INTEGER+1,'','0','0123',' 123','123\n','+123','1.0','1e3','۱۲۳','9007199254740992','12345678901234567']) {
  assert.throws(()=>parseBotPayment({...input,user_id:userId}),error=>error.status===422&&error.message.includes('شناسهٔ کاربر ربات'))
 }
})
test('bot destination is exact HTTPS API without userinfo, query credentials, fragments or alternate ports',()=>{
 assert.equal(botCallbackUrl('https://merchant.example/api/payment'),'https://merchant.example/api/payment')
 for(const url of['http://merchant.example/api/payment','https://user:password@merchant.example/api/payment','https://merchant.example:8443/api/payment','https://merchant.example/api/payment?token=x','https://merchant.example/api/payment#x','https://merchant.example/api/else'])assert.throws(()=>botCallbackUrl(url))
})
test('acknowledgement never guesses provider success or follows a redirect',()=>{
 assert(botAcknowledged('JSON_OK',200,'{"ok":true}'))
 assert(botAcknowledged('JSON_SUCCESS',200,'{"status":"success"}'))
 assert(botAcknowledged('HTTP_2XX',204,''))
 assert.equal(botAcknowledged('HTTP_2XX',200,'{"ok":false}'),false)
 for(const[policy,status,body]of[['UNCONFIGURED',200,'{"ok":true}'],['JSON_OK',200,'{"ok":"true"}'],['JSON_OK',200,'{"unknown":true}'],['JSON_OK',302,'{"ok":true}'],['JSON_OK',500,'{"ok":true}'],['JSON_OK',200,'<html>ok</html>'],['JSON_OK',200,'{"ok":true,"success":false}']])assert.equal(botAcknowledged(policy,status,body),false)
})

const deliveryId = 'c0d04abb-18bb-4a14-938a-64be786a9e34'
test('bot status confirms only an unambiguous delivery proof for the exact order and delivery', () => {
  const orderId = 'order-123'
  const proof = { order_id: orderId, delivery_id: deliveryId, status: 'delivered' }
  const body = JSON.stringify(proof)
  assert.equal(botStatusDelivered(200, body, orderId, deliveryId), true)
  for (const result of [
    '{}', 'true', '[]', '<html>ok</html>',
    JSON.stringify({ ...proof, status: 'unknown' }),
    JSON.stringify({ ...proof, order_id: 'order-456' }),
    JSON.stringify({ ...proof, delivery_id: '6bf5c5ce-080e-4df5-8a77-1df450ccd79e' }),
    JSON.stringify({ ...proof, ok: true }),
    body.replace('{', '{"status":"unknown",'),
    body.replace('{', '{"order_id":"order-456",'),
    body.replace('{', '{"delivery_\\u0069d":"other",'),
  ]) {
    assert.equal(botStatusDelivered(200, result, orderId, deliveryId), false, result)
  }
  for (const status of [199, 300, 404, 500, NaN]) {
    assert.equal(botStatusDelivered(status, body, orderId, deliveryId), false)
  }
})
test('bot egress denies loopback, LAN, cloud metadata, documentation and IPv4-mapped IPv6',()=>{
 for(const address of['127.0.0.1','10.1.2.3','0.0.0.0','169.254.169.254','172.16.1.1','192.168.1.1','100.64.1.1','198.18.1.1','192.0.2.1','192.88.99.1','203.0.113.5','224.0.0.1','::1','::','::ffff:127.0.0.1','fc00::1','fe80::1','2001:20::1','2001:db8::1','3fff::1','invalid'])assert.equal(publicBotAddress(address),false,address)
 for(const address of['8.8.8.8','1.1.1.1','2606:4700:4700::1111'])assert.equal(publicBotAddress(address),true,address)
})

test('outbound verification pins DNS, sends the distinct token/body, refuses private answers and never follows redirects',async()=>{
 const {EventEmitter}=require('node:events')
 let lookups=0,requests=0,sent='',headers
 const network={answers:[{address:'8.8.8.8',family:4}],status:200,body:'{"ok":true}'}
 const source=require('./connected-source-loader.cjs')({
  '@/modules/social/server/pay-egress':{payCallbackEgress:async()=> 'direct'},
  'node:dns/promises':{lookup:async()=>{lookups++;return network.answers}},
  'node:tls':{connect:options=>{assert.equal(options.host,'8.8.8.8');assert.equal(options.port,443);assert.equal(options.servername,'merchant.example');assert.equal(options.rejectUnauthorized,true);const socket=new EventEmitter();socket.destroy=()=>{};setImmediate(()=>socket.emit('secureConnect'));return socket},checkServerIdentity:()=>undefined},
  'node:https':{Agent:require('node:https').Agent,request:(url,options,onResponse)=>{
   requests++;assert.equal(url.hostname,'merchant.example');assert(options.agent.createConnection() instanceof EventEmitter);headers=options.headers
   const req=new EventEmitter();req.end=body=>{sent=body;setImmediate(()=>{const response=new EventEmitter();response.statusCode=network.status;response.destroy=()=>{};onResponse(response);response.emit('data',Buffer.from(network.body));response.emit('end')})};return req
  }},
 })
 const {sendBotVerification,queryBotDeliveryStatus}=source('src/modules/billing/server/pay/bot/transport.ts')
 const response=await sendBotVerification('https://merchant.example/api/payment','separate-token','order-123')
 assert.equal(response.status,200);assert.equal(lookups,1);assert.equal(requests,1);assert.equal(headers.Token,'separate-token');assert.deepEqual(JSON.parse(sent),{order_id:'order-123',actions:'custom_payment_verify'})
 assert.equal(Object.hasOwn(headers, 'Idempotency-Key'), false)
 network.status=302;await sendBotVerification('https://merchant.example/api/payment','separate-token','order-123');assert.equal(requests,2,'redirect response must not cause a second request')
 network.answers.push({address:'127.0.0.1',family:4});await assert.rejects(sendBotVerification('https://merchant.example/api/payment','separate-token','order-123'),/BLOCKED/);assert.equal(requests,2)
 network.answers=[{address:'8.8.8.8',family:4}];network.body='x'.repeat(17000)
 await assert.rejects(sendBotVerification('https://merchant.example/api/payment','separate-token','order-123'),/TOO_LARGE/)
 network.status = 200
 network.body = '{"ok":true}'
 const destination = 'https://merchant.example/api/payment'
 const token = 'separate-token'
 const orderId = 'order-123'
 for (let attempt = 0; attempt < 2; attempt++) {
  await sendBotVerification(destination, token, orderId, deliveryId)
  assert.equal(headers.Token, token)
  assert.equal(headers['Idempotency-Key'], deliveryId)
  assert.deepEqual(JSON.parse(sent), { order_id: orderId, actions: 'custom_payment_verify' })
 }
 network.body = JSON.stringify({ order_id: orderId, delivery_id: deliveryId, status: 'delivered' })
 const status = await queryBotDeliveryStatus(destination, token, orderId, deliveryId)
 assert.equal(botStatusDelivered(status.status, status.body, orderId, deliveryId), true)
 assert.equal(headers.Token, token)
 assert.equal(headers['Idempotency-Key'], deliveryId)
 assert.deepEqual(JSON.parse(sent), { order_id: orderId, actions: 'custom_payment_status_v1', delivery_id: deliveryId })
 const priorLookups = lookups
 await assert.rejects(sendBotVerification(destination, token, orderId, 'bad\r\nheader'), /BOT_DELIVERY_ID_INVALID/)
 await assert.rejects(queryBotDeliveryStatus(destination, token, orderId, ''), /BOT_DELIVERY_ID_INVALID/)
 assert.equal(lookups, priorLookups, 'invalid identifiers must not initiate network access')
})

test('external panel boolean status acknowledgement is explicit and every declared failure wins',()=>{
 assert.equal(botAcknowledged('JSON_STATUS_TRUE',200,'{"status":true}'),true)
 for(const policy of ['JSON_OK','JSON_SUCCESS','JSON_STATUS_TRUE','HTTP_2XX'])for(const body of ['{"status":false}','{"status":"error"}','{"status":"failed"}','{"ok":true,"status":false}','{"status":true,"success":false}'])assert.equal(botAcknowledged(policy,200,body),false)
 for(const body of ['{"status":"true"}','{"status":1}','{"status":"success"}','{}'])assert.equal(botAcknowledged('JSON_STATUS_TRUE',200,body),false)
})
test('financial egress reads strict fresh configuration and cannot silently fall back after storage failure',async()=>{
 let value=null,failed=false;const owner=require('./connected-source-loader.cjs')({'@/platform/database/prisma':{db:{setting:{findUnique:async()=>{if(failed)throw Error('storage down');return value===null?null:{value}}}}}})('src/modules/social/server/pay-egress.ts')
 assert.equal(await owner.payCallbackEgress(),'direct');value=JSON.stringify({profiles:[{id:'p1',name:'Proxy',link:'encrypted'}],routes:{pay_callbacks:'p1'}});assert.equal(await owner.payCallbackEgress(),'proxy');value=JSON.stringify({profiles:[],routes:{}});assert.equal(await owner.payCallbackEgress(),'direct')
 for(const raw of ['bad','[]','{}',JSON.stringify({profiles:[],routes:{pay_callbacks:'p1'}})]){value=raw;await assert.rejects(owner.payCallbackEgress())}failed=true;await assert.rejects(owner.payCallbackEgress())
})
require('./pay-callback-transport.cases.cjs')
require('./forms-webhook-transport.cases.cjs')
