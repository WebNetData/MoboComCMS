// Actual analytics owner + PostgreSQL/SQLite; unique fixture days, no .env or existing rows.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript-api');
const clientModule=process.env.ANALYTICS_TEST_CLIENT||'@prisma/client';
const {PrismaClient,Prisma}=require(clientModule);
const nativeErrors=[],logs=[],prisma=new PrismaClient({log:[{emit:'event',level:'error'}]});
prisma.$on('error',event=>nativeErrors.push(event));
const seed=`analytics-${Date.now()}-${require('node:crypto').randomUUID()}`,days=[],dashboardProducts=[],dashboardInvoices=[],dashboardOrders=[],dashboardUsers=[],savedDashboardDims=[];
let day=seed,enabled=true,faultAt=0,transactions=0,batchCalls=0;
const db=new Proxy(prisma,{get(target,key){
 if(key==='$executeRaw')return (...args)=>{
  if(faultAt&&++batchCalls===faultAt)return target.$executeRaw(Prisma.sql`INSERT INTO "AnalyticsDaily" ("day","path","views","visitors") VALUES (${day},'/fault',NULL,0)`);
  return target.$executeRaw(...args);
 };
 if(key==='$transaction')return (work,...options)=>{transactions++;batchCalls=0;
  if(Array.isArray(work))return target.$transaction(work,...options);
  return target.$transaction(async tx=>{
  let calls=0;return work(new Proxy(tx,{get(client,name){
   if(name==='$executeRaw')return async(...args)=>{
    if(faultAt&&++calls===faultAt)return client.$executeRaw(Prisma.sql`INSERT INTO "AnalyticsDaily" ("day","path","views","visitors") VALUES (${day},'/fault',NULL,0)`);
    return client.$executeRaw(...args);
   };
   return typeof client[name]==='function'?client[name].bind(client):client[name];
  }}));
 },...options)};
 return typeof target[key]==='function'?target[key].bind(target):target[key];
}});
const mocks={
 '@/platform/database/prisma':{db},'@/extensions/server/modules':{isModuleEnabled:async()=>enabled},
 '@/shared/time/day':{tehranDay:()=>day},'@/platform/config/env':{authSecret:()=>`fixture-only-${seed}`},
 '@/platform/http/rate-limit':{clientIp:headers=>headers.get('x-forwarded-for')||'127.0.0.1',rateLimitHit:()=>({ok:true})},
 '@/platform/observability/logger':{logEvent:(...args)=>logs.push(args)},
 '@/modules/identity/server/admin-guard':{},'@/modules/analytics/server/dashboard':{},
 '@/modules/identity/server/access':{},
 '@/modules/analytics/server/demand-priority':{},
};
const cache=new Map();function load(file){
 const full=path.resolve(file.endsWith('.ts')?file:file+'.ts');if(cache.has(full))return cache.get(full).exports;
 const mod={exports:{}};cache.set(full,mod);
 const compiled=ts.transpileModule(fs.readFileSync(full,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const resolveModule=name=>{
  if(Object.hasOwn(mocks,name))return mocks[name];
  if(name==='@prisma/client')return require(clientModule);
  if(name.startsWith('@/'))return load('src/'+name.slice(2));
  if(name.startsWith('./')||name.startsWith('../')){
   const sibling=path.resolve(path.dirname(full),name);
   if(fs.existsSync(sibling+'.ts'))return load(sibling+'.ts');
   if(fs.existsSync(path.join(sibling,'index.ts')))return load(path.join(sibling,'index.ts'));
   return require(sibling);
  }
  return require(name);
 };
 new Function('require','module','exports',compiled)(resolveModule,mod,mod.exports);
 return mod.exports;
}
function nextDay(label){day=seed+'-'+label;days.push(day);return day;}
const headers=new Headers({'user-agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0.0.0','x-forwarded-for':'192.0.2.10'});
const input={path:'/music/'+seed,referrer:'',headers,host:'e2e.invalid'};
async function empty(){
 assert.equal(await prisma.analyticsVisitor.count({where:{day}}),0);
 assert.equal(await prisma.analyticsDaily.count({where:{day}}),0);
 assert.equal(await prisma.analyticsDimension.count({where:{day}}),0);
}
async function main(){
 // Match the canonical local SQLite client; PostgreSQL needs no PRAGMA setup.
 if(process.env.DATABASE_URL?.startsWith('file:')){
  await prisma.$queryRawUnsafe('PRAGMA journal_mode=WAL;');
  await prisma.$queryRawUnsafe('PRAGMA busy_timeout=5000;');
 }
 const collect=load('src/modules/analytics/server/collect.ts');
 nextDay('ignored');enabled=false;assert.equal(await collect.recordPageview(input),false);await collect.recordSearch('ignored',0);enabled=true;
 assert.equal(await collect.recordPageview({...input,path:'/admin/private'}),false);
 assert.equal(await collect.recordPageview({...input,headers:new Headers({'user-agent':'Googlebot'})}),false);
 assert.equal(transactions,0);await empty();
 nextDay('concurrent');
 await prisma.analyticsDaily.create({data:{day,path:'*',views:90,visitors:12}});
 await prisma.analyticsDimension.create({data:{day,dim:'device',value:'desktop',count:9}});
 assert.ok((await Promise.all(Array.from({length:24},()=>collect.recordPageview(input)))).every(Boolean));
 const total=await prisma.analyticsDaily.findUniqueOrThrow({where:{day_path:{day,path:'*'}}});
 assert.equal(total.views,114);assert.equal(total.visitors,13,'one new daily visitor, historical aggregates preserved');
 assert.equal((await prisma.analyticsDaily.findUniqueOrThrow({where:{day_path:{day,path:input.path}}})).views,24);
 assert.equal(await prisma.analyticsVisitor.count({where:{day}}),1);
 assert.equal((await prisma.analyticsDimension.findUniqueOrThrow({where:{day_dim_value:{day,dim:'device',value:'desktop'}}})).count,10);
 assert.equal((await prisma.analyticsDimension.findUniqueOrThrow({where:{day_dim_value:{day,dim:'landing',value:input.path.slice(0,120)}}})).count,1);
 const trackedHours=await prisma.analyticsDimension.findMany({where:{day,dim:'pageview-hour'}});
 assert.equal(trackedHours.reduce((sum,row)=>sum+row.count,0),24,'each pageview increments an hourly aggregate once');
 assert(trackedHours.every(row=>/^(0[0-9]|1[0-9]|2[0-3])$/.test(row.value)),'hour buckets contain no visitor identifiers');
 const first=await prisma.analyticsVisitor.findFirstOrThrow({where:{day}});assert.match(first.hash,/^[a-f0-9]{20}$/);
 assert.equal(nativeErrors.length,0,'ordinary duplicate visits never emit database constraint errors');
 const secondHeaders=new Headers(headers);secondHeaders.set('x-forwarded-for','192.0.2.11');
 await collect.recordPageview({...input,headers:secondHeaders});assert.equal(await prisma.analyticsVisitor.count({where:{day}}),2);
 assert.equal((await prisma.analyticsDaily.findUniqueOrThrow({where:{day_path:{day,path:'*'}}})).visitors,14);
 nextDay('missing')
 await collect.recordPageview({...input,missing:true,path:'/blog/123456?ignored=yes'})
 assert.equal((await prisma.analyticsDimension.findUniqueOrThrow({where:{day_dim_value:{day,dim:'missing-page',value:'/blog/:id'}}})).count,1)
 assert.equal(await collect.recordPageview({...input,missing:true,path:'/dashboard/private'}),false)
 nextDay('rotation');await collect.recordPageview(input);
 assert.notEqual((await prisma.analyticsVisitor.findFirstOrThrow({where:{day}})).hash,first.hash,'daily rotating hash retained');
 nextDay('distinct-concurrent');
 await Promise.all(Array.from({length:24},(_,i)=>{
  const visitorHeaders=new Headers(headers);visitorHeaders.set('x-forwarded-for',`192.0.2.${30+i}`);
  return collect.recordPageview({...input,path:`/games/${seed}/${i%6}`,headers:visitorHeaders});
 }));
 const distinctTotal=await prisma.analyticsDaily.findUniqueOrThrow({where:{day_path:{day,path:'*'}}});
 assert.equal(distinctTotal.views,24);assert.equal(distinctTotal.visitors,24);
 assert.equal(await prisma.analyticsVisitor.count({where:{day}}),24);
 for(let i=0;i<6;i++){
  assert.equal((await prisma.analyticsDaily.findUniqueOrThrow({where:{day_path:{day,path:`/games/${seed}/${i}`}}})).views,4);
  assert.equal((await prisma.analyticsDimension.findUniqueOrThrow({where:{day_dim_value:{day,dim:'landing',value:`/games/${seed}/${i}`}}})).count,4);
 }
 assert.equal(nativeErrors.length,0);
 nextDay('rollback');faultAt=4;await assert.rejects(collect.recordPageview(input));faultAt=0;await empty();
 await collect.recordPageview(input);assert.equal((await prisma.analyticsDaily.findUniqueOrThrow({where:{day_path:{day,path:'*'}}})).visitors,1,'retry after rollback retains unique count');
 nextDay('search');await Promise.all(Array.from({length:12},()=>collect.recordSearch('unique query',0)));
 for(const dim of ['search','search-empty'])assert.equal((await prisma.analyticsDimension.findUniqueOrThrow({where:{day_dim_value:{day,dim,value:'unique query'}}})).count,12);
 await collect.recordSearch('matching query',2);
 assert.equal((await prisma.analyticsDimension.findUniqueOrThrow({where:{day_dim_value:{day,dim:'search',value:'matching query'}}})).count,1);
 assert.equal(await prisma.analyticsDimension.count({where:{day,dim:'search-empty',value:'matching query'}}),0);
 nextDay('scoped-search');
 await Promise.all(Array.from({length:8},()=>collect.recordSearch('same term',0,{query:'same term',type:'product',locale:'fa'})));
 await collect.recordSearch('same term',2,{query:'same term',type:'post',locale:'es'});
 await collect.recordSearch('same term',4,{query:'same term',type:'post',locale:'es'});
 for(const [dim,count] of [['search-demand:fa:product:empty',8],['search-demand:es:post:few',1],['search-demand:es:post:enough',1]]) {
  assert.equal((await prisma.analyticsDimension.findUniqueOrThrow({where:{day_dim_value:{day,dim,value:'same term'}}})).count,count);
 }
 nextDay('sensitive-search');
 await collect.recordSearch('private example invalid',0,{query:'private@example.invalid',type:'product',locale:'fa'});
 await collect.recordSearch('0912 123 4567',0,{query:'0912-123-4567',type:'product',locale:'fa'});
 await collect.recordSearch('https example invalid',0,{query:'https://example.invalid',type:'product',locale:'fa'});
 await empty();
 nextDay('search-failure');faultAt=2;await assert.doesNotReject(collect.recordSearch('private search canary',0));faultAt=0;await empty();
 assert.equal(logs.length,1,'best-effort search observes transaction failure without an unhandled rejection');
 assert.equal(JSON.stringify(logs).includes('private search canary'),false);
 nextDay('http');const {NextRequest}=require('next/server'),route=load('src/modules/analytics/server/http/routes.ts');
 const request=()=>new NextRequest('http://e2e.invalid/api/analytics/collect',{method:'POST',headers:{...Object.fromEntries(headers),host:'e2e.invalid',origin:'http://e2e.invalid','content-type':'application/json'},body:JSON.stringify({p:input.path,r:''})});
 faultAt=4;const refused=await route.POST_collect(request());faultAt=0;assert.equal(refused.status,204);await empty();
 assert.equal(logs.length,2,'best-effort HTTP still acknowledges while failure is observable');
 assert.equal((await route.POST_collect(request())).status,204);
 assert.equal((await route.POST_collect(request())).status,204);
 assert.equal((await prisma.analyticsDaily.findUniqueOrThrow({where:{day_path:{day,path:'*'}}})).views,2);
 assert.equal((await prisma.analyticsDaily.findUniqueOrThrow({where:{day_path:{day,path:'*'}}})).visitors,1);
 const dashboard=require('./connected-source-loader.cjs')({'@/platform/database/prisma':{db:prisma}})('src/modules/analytics/server/dashboard.ts').analyticsDashboard
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
 const yesterday=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(Date.now()-86400000))
 day=today
 const before=await dashboard(7)
 for(const [d,increment] of [[today,3],[yesterday,4]]){const key={day:d,dim:'store-funnel-events',value:'cart'},prior=await prisma.analyticsDimension.findUnique({where:{day_dim_value:key}});savedDashboardDims.push({key,count:prior?.count??null});await prisma.analyticsDimension.upsert({where:{day_dim_value:key},create:{...key,count:increment},update:{count:{increment}}})}
 const product=await prisma.product.create({data:{name:`${seed}-product`,slug:`${seed}-product`,sku:`${seed}-product`,kind:'PHYSICAL',active:true,price:1000,priceMinor:1000n,costMinor:500n,currency:'IRT',stock:1}});dashboardProducts.push(product.id)
 const buyer=await prisma.user.create({data:{email:`${seed}@example.invalid`,passwordHash:'fixture-only'}});dashboardUsers.push(buyer.id)
 const counter=await prisma.order.create({data:{userId:buyer.id,createdById:buyer.id,saleSource:'COUNTER',productId:product.id,status:'PAID',totalAmount:0,totalMinor:0n,currency:'IRT'}});dashboardOrders.push(counter.id)
 const paidAt=new Date(`${yesterday}T12:00:00+03:30`),createdOld=new Date(Date.now()-30*86400000),paidOutside=new Date(Date.now()-30*86400000)
 for(const [suffix,productId,paid,created,saleSource] of [['paid-by-paidAt',product.id,paidAt,createdOld,'ONLINE'],['unpaid-in-range',product.id,paidOutside,new Date(),'ONLINE'],['non-store',null,paidAt,new Date(),'ONLINE'],['counter-sale',product.id,paidAt,new Date(),'COUNTER']]){const row=await prisma.invoice.create({data:{number:`${seed}-${suffix}`,userId:buyer.id,productId,saleSource,...(saleSource==='COUNTER'?{orderId:counter.id}:{}),status:'PAID',paidAt:paid,createdAt:created}});dashboardInvoices.push(row.id)}
 const after=await dashboard(7)
 assert.equal(after.storeFunnel.cartEvents-before.storeFunnel.cartEvents,7,'dashboard sums stage events across two Tehran days')
 assert.equal(after.storeFunnel.paidInvoices-before.storeFunnel.paidInvoices,1,'Store paid invoices use paidAt in range and exclude non-Store and counter-sale invoices')

 const loadReport=require('./connected-source-loader.cjs')({'@prisma/client':{Prisma},'@/platform/database/prisma':{db:prisma}});
 const {dashboardPerformance}=loadReport('src/modules/analytics/server/dashboard-performance.ts');
 const reportDay='2098-01-22',reportPrevious='2098-01-21',reportWeek='2098-01-15';
 const reportDays=[reportDay,reportPrevious,reportWeek];
 const reportAt=new Date(`${reportDay}T11:40:00+03:30`);
 assert.equal(await prisma.analyticsDaily.count({where:{day:{in:reportDays}}}),0,'fixture calendar must be empty');
 assert.equal(await prisma.analyticsDimension.count({where:{day:{in:reportDays}}}),0,'fixture hourly counters must be empty');
 days.push(...reportDays);
 await prisma.analyticsDaily.createMany({data:[
  {day:reportDay,path:'*',views:21},
  {day:reportPrevious,path:'*',views:50},
  {day:reportWeek,path:'*',views:60},
 ]});
 await prisma.analyticsDimension.createMany({data:[
  {day:reportDay,dim:'pageview-hour',value:'10',count:20},
  {day:reportDay,dim:'pageview-hour',value:'11',count:1},
  {day:reportPrevious,dim:'pageview-hour',value:'10',count:9},
  {day:reportWeek,dim:'pageview-hour',value:'03',count:14},
  {day:reportWeek,dim:'pageview-hour',value:'05',count:14},
  {day:reportWeek,dim:'pageview-hour',value:'08',count:12},
  {day:reportWeek,dim:'pageview-hour',value:'09',count:8},
  {day:reportWeek,dim:'pageview-hour',value:'12',count:12},
 ]});
 const beforeComparison=await dashboardPerformance(reportAt);
 const counterMoved=await prisma.invoice.updateMany({
  where:{orderId:counter.id,number:`${seed}-counter-sale`},
  data:{paidAt:new Date(`${reportPrevious}T09:00:00+03:30`)},
 });
 assert.equal(counterMoved.count,1);
 for(const [suffix,calendarDay,time,status,kind,currency] of [
  ['today-start',reportDay,'00:00:00','PAID'],['today-last',reportDay,'10:59:59','PAID'],
  ['today-cutoff',reportDay,'11:00:00','PAID'],['today-unpaid',reportDay,'10:15:00','UNPAID'],
  ['yesterday',reportPrevious,'08:00:00','PAID'],['last-week-late',reportWeek,'12:00:00','PAID'],
  ['wallet-irr',reportPrevious,'09:00:00','PAID','WALLET_TOPUP','IRR'],
  ['wallet-usd',reportPrevious,'09:00:00','PAID','WALLET_TOPUP','USD'],
  ['wallet-eur',reportPrevious,'09:00:00','PAID','WALLET_TOPUP','EUR'],
  ['wallet-refunded',reportPrevious,'09:00:00','REFUNDED','WALLET_TOPUP','IRR'],
 ]){
  const row=await prisma.invoice.create({data:{number:`${seed}-comparison-${suffix}`,userId:buyer.id,status,kind,currency,paidAt:new Date(`${calendarDay}T${time}+03:30`),createdAt:createdOld}});
  dashboardInvoices.push(row.id);
 }
 const comparison=await dashboardPerformance(reportAt);
 assert.equal(comparison.elapsedHours,11);
 assert.deepEqual(comparison.today,{day:reportDay,pageviews:20,paidInvoices:beforeComparison.today.paidInvoices+2});
 assert.deepEqual(comparison.yesterday,{day:reportPrevious,pageviews:null,paidInvoices:beforeComparison.yesterday.paidInvoices+5});
 assert.deepEqual(comparison.lastWeek,{day:reportWeek,pageviews:48,paidInvoices:beforeComparison.lastWeek.paidInvoices});
 assert.deepEqual(comparison.breakdowns.yesterday,{
  pageviewHours:null,invoiceChannels:[{key:'walletTopup',today:0,previous:3},{key:'counter',today:0,previous:1}],
 });
 assert.deepEqual(comparison.breakdowns.lastWeek,{
  pageviewHours:[{key:3,today:0,previous:14},{key:5,today:0,previous:14},{key:8,today:0,previous:12}],
  invoiceChannels:[],
 });
 const noDecline=await dashboardPerformance(new Date(`${reportPrevious}T11:40:00+03:30`));
 assert.deepEqual(noDecline.breakdowns.yesterday,{pageviewHours:null,invoiceChannels:[]});
 const zeroWeek=await dashboardPerformance(new Date(`${reportDay}T03:40:00+03:30`));
 assert.equal(zeroWeek.lastWeek.pageviews,0);
 assert.deepEqual(zeroWeek.breakdowns.lastWeek,{pageviewHours:[],invoiceChannels:[]});
 const midnight=await dashboardPerformance(new Date(`${reportDay}T00:59:59+03:30`));
 assert.equal(midnight.elapsedHours,0);
 assert.deepEqual(midnight.today,{day:reportDay,pageviews:null,paidInvoices:null});
 assert.deepEqual(midnight.breakdowns.yesterday,{pageviewHours:null,invoiceChannels:[]});
 console.log('Admin performance: aligned Tehran windows, paid-at cutoff, ranked hourly declines, invoice channels, zero and incomplete coverage passed');
 console.log('Analytics integrity: concurrent views/one visitor, historical counts, daily hash rotation, zero duplicate DB errors, all-or-nothing failure/retry, search counters and actual HTTP handler passed');
}
main().catch(error=>{console.error(error);process.exitCode=1}).finally(async()=>{
 try{for(const row of savedDashboardDims){if(row.count===null)await prisma.analyticsDimension.deleteMany({where:row.key});else await prisma.analyticsDimension.update({where:{day_dim_value:row.key},data:{count:row.count}})}await prisma.invoice.deleteMany({where:{id:{in:dashboardInvoices}}});await prisma.order.deleteMany({where:{id:{in:dashboardOrders}}});await prisma.product.deleteMany({where:{id:{in:dashboardProducts}}});await prisma.user.deleteMany({where:{id:{in:dashboardUsers}}});const where={day:{in:days}};await prisma.analyticsDimension.deleteMany({where});await prisma.analyticsDaily.deleteMany({where});await prisma.analyticsVisitor.deleteMany({where});}
 finally{await prisma.$disconnect();}
});
