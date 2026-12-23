// Canonical inbox owner on a real owned PostgreSQL/SQLite fixture; no external sends.
const assert=require('node:assert/strict');
const clientModule=process.env.MOBOCOM_TEST_CLIENT||'@prisma/client';
const {PrismaClient,Prisma}=require(clientModule),errors=[];
const prisma=new PrismaClient({log:[{emit:'event',level:'error'}]});prisma.$on('error',e=>errors.push(e));
const seed=`inbox-${Date.now()}-${require('crypto').randomUUID()}`,users=[],noticeIds=[];
let failQueue=false,collisionKey='',collisionReads=0,releaseCollision;
const collisionBarrier=new Promise(resolve=>{releaseCollision=resolve;});
const db=new Proxy(prisma,{get(target,key){
 if(key==='userNotification')return new Proxy(target.userNotification,{get(model,method){
  if(method==='findUnique')return async args=>{
   const row=await model.findUnique(args);
   if(args.where.dedupeKey===collisionKey){if(++collisionReads===2)releaseCollision();await collisionBarrier;}
   return row;
  };
  return typeof model[method]==='function'?model[method].bind(model):model[method];
 }});
 if(key==='$executeRaw')return sql=>{
  if(failQueue&&sql.strings?.join('').includes('BackgroundJob'))return target.$executeRaw(Prisma.sql`INSERT INTO "BackgroundJob" ("kind") VALUES (NULL)`);
  return target.$executeRaw(sql);
 };
 return typeof target[key]==='function'?target[key].bind(target):target[key];
}});
function owner(channelMocks={}){
return require('./connected-source-loader.cjs')({'@/platform/database/prisma':{db},'@prisma/client':require(clientModule),...channelMocks})('src/modules/notifications/server/inbox.ts');
}
const jobsWhere=id=>({dedupeKey:{in:['sms','email','push'].map(channel=>`notification:${id}:${channel}`)}});

async function verifyDeliveryLocale() {
  const previousLocales = process.env.SITE_LOCALES;
  const settings = users.map((id, index) => ({key: `user.locale.${id}`, value: index === 0 ? 'en' : 'fa'}));
  const emailCalls = [], pushCalls = [];
  const {createInboxEvent, deliverInboxCopy} = owner({
    '@/modules/mail/server/mailer': {notifyUserEmail: async (event, copy) => { emailCalls.push([event.userId, copy]); return true; }},
    '@/modules/push/server/push': {pushToUser: async (userId, payload) => { pushCalls.push([userId, payload]); return {sent: 1}; }},
  });
  const event = {
    kind: 'TEST', channels: ['email', 'push'], href: '/dashboard/notifications',
    titleFa: 'عنوان فارسی', bodyFa: 'متن فارسی', titleEn: 'English title', bodyEn: 'English body',
  };
  const english = {locale: 'en', title: event.titleEn, body: event.bodyEn};
  const persian = {locale: 'fa', title: event.titleFa, body: event.bodyFa};
  async function verifyDelivery(notification, copy) {
    assert.deepEqual(await deliverInboxCopy(notification.id, 'email'), {sent: true});
    assert.deepEqual(await deliverInboxCopy(notification.id, 'push'), {sent: true});
    assert.deepEqual(emailCalls.splice(0), [[notification.userId, copy]]);
    assert.deepEqual(pushCalls.splice(0), [[notification.userId, {
      title: copy.title, body: copy.body, url: event.href, tag: event.kind,
    }]]);
  }
  try {
    process.env.SITE_LOCALES = 'fa,en';
    await prisma.setting.createMany({data: settings});
    const [englishNotice, persianNotice] = await Promise.all(users.map((userId, index) =>
      createInboxEvent({...event, userId, dedupeKey: `${seed}-locale-${index}`}),
    ));
    await verifyDelivery(englishNotice, english);
    await verifyDelivery(persianNotice, persian);
    const legacyNotice = await createInboxEvent({
      ...event, userId: users[0], dedupeKey: `${seed}-locale-legacy`, titleEn: event.titleFa, bodyEn: event.bodyFa,
    });
    await verifyDelivery(legacyNotice, persian);
    process.env.SITE_LOCALES = 'fa';
    await verifyDelivery(englishNotice, persian);
  } finally {
    if (previousLocales === undefined) delete process.env.SITE_LOCALES;
    else process.env.SITE_LOCALES = previousLocales;
    await prisma.setting.deleteMany({where: {key: {in: settings.map(({key}) => key)}}});
  }
}

async function main(){
 if(process.env.DATABASE_URL?.startsWith('file:')){await prisma.$queryRawUnsafe('PRAGMA journal_mode=WAL;');await prisma.$queryRawUnsafe('PRAGMA busy_timeout=5000;');}
 for(let i=0;i<2;i++){const user=await prisma.user.create({data:{email:`${seed}-${i}@example.invalid`,passwordHash:'fixture-only'}});users.push(user.id);}
 const startedAt=Date.now(),expiresAt=new Date(startedAt+86_400_000);
 const {createInboxEvent}=owner(),event={userId:users[0],kind:'TEST',dedupeKey:seed,titleEn:'fixture',titleFa:'آزمون',href:'/dashboard/notifications',expiresAt};
 const created=await Promise.all(Array.from({length:24},()=>createInboxEvent(event)));
 const id=created[0].id;noticeIds.push(id);
 assert.ok(created.every(row=>row.id===id));
 assert.equal(await prisma.userNotification.count({where:{dedupeKey:seed}}),1);
 const jobs=await prisma.backgroundJob.findMany({where:jobsWhere(id),orderBy:{dedupeKey:'asc'}});
 assert.equal(jobs.length,3);
 assert.ok(+created[0].createdAt>=startedAt&&+created[0].createdAt<=Date.now(),'notice creation is a UTC instant');
 assert.equal(+created[0].expiresAt,+expiresAt,'notice expiration is a UTC instant');
 assert.ok(jobs.every(job=>+job.createdAt>=startedAt&&+job.runAt===+job.createdAt&&+job.runAt<=Date.now()),'immediate channel jobs are due regardless of database timezone');
 assert.deepEqual(jobs.map(job=>JSON.parse(job.payload)),['email','push','sms'].map(channel=>({notificationId:id,channel})));
 assert.ok(jobs.every(job=>job.kind==='notification.deliver'&&job.status==='QUEUED'&&job.attempts===0));
 assert.equal(errors.length,0,'ordinary concurrent deduplication must not emit native database errors');
 await prisma.userNotification.update({where:{id},data:{readAt:new Date('2026-10-01T00:00:00Z')}});
 await prisma.backgroundJob.updateMany({where:jobsWhere(id),data:{status:'DONE',attempts:2,result:'fixture-delivered',finishedAt:new Date()}});
 const before=await prisma.userNotification.findUniqueOrThrow({where:{id}}),beforeJobs=await prisma.backgroundJob.findMany({where:jobsWhere(id),orderBy:{id:'asc'}});
 assert.deepEqual(await createInboxEvent({...event,titleEn:'replacement',titleFa:'replacement',href:'/music'}),before,'replay preserves stored payload and read history');
 assert.deepEqual(await prisma.backgroundJob.findMany({where:jobsWhere(id),orderBy:{id:'asc'}}),beforeJobs,'replay never resets completed delivery jobs');
 await prisma.backgroundJob.deleteMany({where:jobsWhere(id)});
 await createInboxEvent(event);assert.equal(await prisma.backgroundJob.count({where:jobsWhere(id)}),0,'a historical replay does not recreate removed jobs');
 await assert.rejects(createInboxEvent({...event,userId:users[1]}),/dedupe key collision/);
 assert.deepEqual(await prisma.userNotification.findUniqueOrThrow({where:{id}}),before);
 assert.equal(await prisma.backgroundJob.count({where:jobsWhere(id)}),0);
 // Hold both real pre-reads until they finish, exercising the collision inside
 // the batch rather than relying only on the already-existing-row fast path.
 collisionKey=seed+'-cross-owner';
 const competing=await Promise.allSettled(users.map(userId=>createInboxEvent({...event,userId,dedupeKey:collisionKey})));
 assert.equal(competing.filter(result=>result.status==='fulfilled').length,1);
 assert.equal(competing.filter(result=>result.status==='rejected').length,1);
 const failed=competing.find(result=>result.status==='rejected');assert.match(failed.reason.message,/dedupe key collision/);
 const winner=await prisma.userNotification.findUniqueOrThrow({where:{dedupeKey:collisionKey}});noticeIds.push(winner.id);
 const won=competing.find(result=>result.status==='fulfilled');assert.equal(won.value.userId,winner.userId);
 assert.equal(await prisma.backgroundJob.count({where:jobsWhere(winner.id)}),3);
 assert.equal(errors.length,0,'cross-owner conflict is refused without native constraint errors');
 collisionKey='';
 for(const href of ['//evil.invalid','https://evil.invalid','/dashboard<bad>'])await assert.rejects(createInboxEvent({...event,dedupeKey:seed+'-invalid',href}),/invalid inbox event/);
 assert.equal(await prisma.userNotification.count({where:{dedupeKey:seed+'-invalid'}}),0);
 const retry={...event,dedupeKey:seed+'-rollback'};failQueue=true;
 await assert.rejects(createInboxEvent(retry));failQueue=false;
 assert.equal(await prisma.userNotification.count({where:{dedupeKey:retry.dedupeKey}}),0,'queue failure rolls back the inbox row');
 const recovered=await createInboxEvent(retry);noticeIds.push(recovered.id);
 assert.equal(await prisma.backgroundJob.count({where:jobsWhere(recovered.id)}),3,'retry creates exactly one job per channel');
await verifyDeliveryLocale();
 console.log('Inbox integrity: actual concurrent deduplication/no duplicate errors, atomic three-channel queue, immutable replay/read history/completed jobs, no historical requeue, owner collision, invalid URL and rollback/retry passed');
console.log('Inbox delivery locale: per-account English and Persian copy, legacy Persian copy and fixed-Persian site policy passed for email and push');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{
 try{
  const all=await prisma.userNotification.findMany({where:{userId:{in:users}},select:{id:true}});
  const ids=[...new Set([...noticeIds,...all.map(row=>row.id)])];
  await prisma.backgroundJob.deleteMany({where:{dedupeKey:{in:ids.flatMap(id=>['sms','email','push'].map(channel=>`notification:${id}:${channel}`))}}});
  await prisma.userNotification.deleteMany({where:{userId:{in:users}}});await prisma.user.deleteMany({where:{id:{in:users},email:{startsWith:seed}}});
 }finally{await prisma.$disconnect();}
});
