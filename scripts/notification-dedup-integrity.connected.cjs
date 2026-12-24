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

async function verifyProviderDeliveryLocale() {
  const [userId, otherId] = users;
  const address = `${seed}-mail@example.com`;
  const endpoints = [userId, otherId].map(id => `https://push.example.invalid/${seed}/${id}`);
  const settings = new Map([
    [`user.locale.${userId}`, 'en'],
    ['mail.smtp.v1', JSON.stringify({ enabled: true, notifyUsers: true, host: 'smtp.example.invalid', fromEmail: 'fixture@example.com', events: {} })],
    ['extension.web-push.state.v1', JSON.stringify({ enabled: true, settings: {} })],
    ['push.config.v1', JSON.stringify({ accountEvents: true })],
  ]);
  const previous = await prisma.setting.findMany({ where: { key: { in: [...settings.keys()] } } });
  const env = { SITE_LOCALES: 'fa,en', VAPID_PUBLIC_KEY: 'synthetic-public', VAPID_PRIVATE_KEY: 'synthetic-private' };
  const priorEnv = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]));
  const mail = [], push = [];
  const { createInboxEvent, deliverInboxCopy, invoicePaidEvent } = owner({
    nodemailer: { createTransport: () => ({ close() {}, sendMail: async message => {
      mail.push(message);
      return { messageId: seed + '-mail-' + mail.length };
    } }) },
    'web-push': { sendNotification: async (target, payload) => push.push([target.endpoint, JSON.parse(payload)]) },
  });
  try {
    Object.assign(process.env, env);
    for (const [key, value] of settings) await prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
    await prisma.user.update({ where: { id: userId }, data: { email: address, emailAlerts: true, pushAlerts: true } });
    await prisma.pushSubscription.createMany({ data: endpoints.map((endpoint, i) => ({
      endpoint, userId: users[i], p256dh: 'synthetic-key', auth: 'synthetic-auth',
    })) });
    const gift = {
      userId, kind: 'GIFT_CARD', dedupeKey: 'gift-card:bought:' + userId,
      href: '/dashboard/gift-cards', channels: ['email', 'push'],
      titleEn: 'Gift card purchased', titleFa: 'کارت هدیهٔ ۱۰۰٬۰۰۰ تومانی خریداری شد',
      bodyFa: 'کد کارت در «کارت‌های هدیهٔ من» در دسترس است.',
    };
    const giftRow = await createInboxEvent(gift);
    assert.deepEqual(await createInboxEvent(gift), giftRow);
    assert.equal(await prisma.backgroundJob.count({ where: jobsWhere(giftRow.id) }), 2);
    assert.deepEqual(await deliverInboxCopy(giftRow.id, 'sms'), { skipped: 'channel-not-selected' });
    assert.deepEqual(await deliverInboxCopy(giftRow.id, 'email'), { sent: true });
    assert.deepEqual(await deliverInboxCopy(giftRow.id, 'push'), { sent: true });
    assert.equal(mail[0].to, address);
    assert.ok(mail[0].subject.startsWith('Gift card purchased for ۱۰۰٬۰۰۰ toman — '));
    assert.ok(mail[0].text.includes('The code is available in My Gift Cards.'));
    assert.match(mail[0].html, /<html[^>]+lang="en"/);
    assert.deepEqual(push.splice(0), [[endpoints[0], {
      title: 'Gift card purchased for ۱۰۰٬۰۰۰ toman', body: 'The code is available in My Gift Cards.',
      url: gift.href, tag: gift.kind,
    }]]);
    mail.length = 0;
    await prisma.userNotificationMute.createMany({ data: ['email', 'push'].map(channel => ({ userId, kind: gift.kind, channel })) });
    assert.deepEqual(await deliverInboxCopy(giftRow.id, 'email'), { sent: false });
    assert.deepEqual(await deliverInboxCopy(giftRow.id, 'push'), { sent: false });
    assert.equal(mail.length + push.length, 0);
    await prisma.userNotificationMute.deleteMany({ where: { userId, kind: gift.kind } });

    const custom = await createInboxEvent({
      ...gift, dedupeKey: seed + '-custom-gift', titleFa: 'عنوان سفارشی', bodyFa: 'متن اصلی فروشگاه',
    });
    assert.deepEqual(await deliverInboxCopy(custom.id, 'push'), { sent: true });
    assert.equal(push.shift()[1].body, custom.bodyFa);
    process.env.SITE_LOCALES = 'fa';
    assert.deepEqual(await deliverInboxCopy(giftRow.id, 'push'), { sent: true });
    assert.equal(push.shift()[1].title, gift.titleFa);
    process.env.SITE_LOCALES = 'fa,en';

    const receipt = await createInboxEvent({
      userId, kind: 'STORE_RECEIPT', dedupeKey: 'counter:receipt:' + userId, channels: ['email', 'push'],
      href: '/receipt/store/' + 'a'.repeat(48), titleEn: 'Counter purchase invoice',
      titleFa: 'فاکتور خرید حضوری INV-$&-73', bodyFa: 'رسید و وضعیت خرید شما',
    });
    assert.deepEqual(await deliverInboxCopy(receipt.id, 'email'), { sent: false });
    assert.equal(mail.length, 0);
    assert.deepEqual(await deliverInboxCopy(receipt.id, 'push'), { sent: true });
    assert.deepEqual(push.shift(), [endpoints[0], { title: 'In-store invoice INV-$&-73',
      body: 'Your receipt and purchase status', url: receipt.href, tag: receipt.kind }]);

    const renewal = await createInboxEvent({
      userId, kind: 'HOSTING', dedupeKey: `hosting:${userId}:due:manual:2030-01-02T03:04:05.000Z`,
      href: `/cloud/dashboard/services/${userId}`, channels: ['email', 'push'],
      titleFa: 'یادآوری تمدید سرویس', titleEn: 'Service renewal reminder',
      bodyFa: '«Cloud fixture» · سررسید سرویس گذشته است. برای پیگیری تمدید، جزئیات سرویس را ببینید.',
      bodyEn: 'Open your service to review the current renewal.',
    });
    assert.deepEqual(await deliverInboxCopy(renewal.id, 'email'), { sent: true });
    assert.deepEqual(await deliverInboxCopy(renewal.id, 'push'), { sent: true });
    assert.ok(mail.shift().text.includes('Renewal is overdue · “Cloud fixture”.'));
    assert.deepEqual(push.shift(), [endpoints[0], { title: 'Service renewal reminder',
      body: 'Renewal is overdue · “Cloud fixture”. Open the service details to review the renewal.',
      url: renewal.href, tag: renewal.kind }]);

    const digitalGift = await createInboxEvent({
      userId, kind: 'STORE_DIGITAL_GIFT', dedupeKey: 'store:gift:' + userId, channels: [], href: '/dashboard/purchases',
      titleFa: 'هدیهٔ دیجیتال شما آماده است', titleEn: 'Your digital gift is ready', bodyFa: 'هدیه را در حساب کاربری خود باز کنید.',
    });
    assert.deepEqual(await deliverInboxCopy(digitalGift.id, 'email'), { skipped: 'channel-not-selected' });
    assert.deepEqual(await deliverInboxCopy(digitalGift.id, 'push'), { skipped: 'channel-not-selected' });
    assert.equal(await prisma.backgroundJob.count({ where: jobsWhere(digitalGift.id) }), 0);
    assert.equal(mail.length + push.length, 0);
    const payment = await invoicePaidEvent({ id: userId, number: 'SYNTHETIC-INV', userId, kind: 'PRODUCT' });
    assert.deepEqual(await deliverInboxCopy(payment.id, 'push'), { sent: true });
    assert.deepEqual(push.shift(), [endpoints[0], { title: payment.titleEn, body: payment.bodyEn, url: payment.href, tag: 'PAYMENT_PAID' }]);

    const membership = { kind: 'MEMBERSHIP', href: '/vip/account' };
    const reason = 'متن خصوصی بررسی';
    const cases = [
      [{ ...membership, dedupeKey: 'membership:' + userId, titleFa: 'اشتراک ویژهٔ شما فعال شد',
        bodyFa: 'عضویت ویژهٔ شما تا ۱۴۰۵/۱۰/۲ معتبر است.', titleEn: 'Your VIP membership is active', bodyEn: 'Your membership is active.' },
      'Your VIP membership is active', 'Your VIP membership is valid until ۱۴۰۵/۱۰/۲.'],
      [{ kind: 'LOYALTY', dedupeKey: 'loyalty:order:' + userId, href: '/dashboard/club',
        titleFa: '۱٬۰۰۰ امتیاز باشگاه مشتریان گرفتید', bodyFa: 'بابت سفارش #' + userId + '. موجودی امتیاز: ۲٬۰۰۰',
        titleEn: 'You earned 1000 points', bodyEn: 'For your order.' },
      'You earned ۱٬۰۰۰ loyalty points', 'For order #' + userId + '. Points balance: ۲٬۰۰۰'],
      [{ kind: 'CONTENT_PURCHASE', dedupeKey: 'content:order:' + userId, href: '/dashboard/purchases',
        titleFa: 'خرید «راهنما» انجام شد', bodyFa: 'دسترسی دائمی شما فعال شد؛ همیشه از «خریدهای من» در دسترس است.',
        titleEn: 'Your purchase is ready', bodyEn: 'You now have lifetime access.' },
      'Your purchase of “راهنما” is complete', 'Lifetime access is active; it is always available in My Purchases.'],
      [{ ...membership, dedupeKey: 'membership:decision:' + userId, titleFa: 'درخواست عضویت شما پذیرفته نشد',
        bodyFa: reason, titleEn: 'Your application was declined', bodyEn: 'Any payment went back to your wallet.' },
      'Your membership application was declined', ''],
      [{ ...membership, dedupeKey: 'membership:decision:' + otherId, titleFa: 'درخواست عضویت شما پذیرفته نشد',
        bodyFa: reason + ' مبلغ پرداختی به کیف پول شما برگشت.', titleEn: 'Your application was declined', bodyEn: 'Any payment went back to your wallet.' },
      'Your membership application was declined', ''],
      [{ ...membership, dedupeKey: 'membership:renew-failed:' + userId + ':2026-12-24T00:00:00.000Z',
        titleFa: 'تمدید خودکار انجام نشد', bodyFa: reason + ' می‌توانید پیش از پایان اشتراک، دستی تمدید کنید.',
        titleEn: 'Auto-renewal did not go through', bodyEn: 'Renew by hand before your membership ends.' },
      'Auto-renewal failed', 'You can renew manually before your membership ends.'],
    ];
    for (const [notice, title, body] of cases) {
      const row = await createInboxEvent({ ...notice, userId, channels: ['email', 'push'] });
      assert.equal(await prisma.backgroundJob.count({ where: jobsWhere(row.id) }), 2);
      assert.deepEqual(await deliverInboxCopy(row.id, 'email'), { sent: true });
      assert.deepEqual(await deliverInboxCopy(row.id, 'push'), { sent: true });
      assert.equal(mail.length, 1);
      const message = mail.shift();
      assert.equal(message.to, address);
      assert.ok(message.subject.startsWith(title + ' — '), row.dedupeKey + ': ' + message.subject);
      if (body) assert.ok(message.text.includes(body), row.dedupeKey);
      assert.ok(!message.text.includes(reason) && !message.html.includes(reason));
      assert.ok(!message.text.includes('Any payment went back to your wallet.'));
      assert.ok(!message.text.includes('Your payment was returned to your wallet.'));
      assert.match(message.html, /<html[^>]+lang="en"/);
      assert.deepEqual(push.splice(0), [[endpoints[0], { title, body, url: notice.href, tag: notice.kind }]]);
      const stored = await prisma.userNotification.findUniqueOrThrow({ where: { id: row.id } });
      assert.equal(stored.bodyFa, notice.bodyFa);
      assert.equal(stored.bodyEn, notice.bodyEn);
    }

    const [loyalty] = cases[1];
    const invalid = await createInboxEvent({
      ...loyalty, userId, dedupeKey: 'loyalty:order:' + otherId, bodyEn: '', titleEn: '', channels: ['push'],
    });
    assert.deepEqual(await deliverInboxCopy(invalid.id, 'email'), { skipped: 'channel-not-selected' });
    assert.deepEqual(await deliverInboxCopy(invalid.id, 'push'), { sent: true });
    assert.deepEqual(push.splice(0), [[endpoints[0], {
      title: invalid.titleFa, body: invalid.bodyFa, url: invalid.href, tag: invalid.kind,
    }]]);
    assert.equal(mail.length, 0);
  } finally {
    for (const [key, value] of Object.entries(priorEnv)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
    await prisma.pushSubscription.deleteMany({ where: { endpoint: { in: endpoints } } });
    await prisma.userNotificationMute.deleteMany({ where: { userId, kind: 'GIFT_CARD' } });
    await prisma.mailLog.deleteMany({ where: { toAddress: address } });
    for (const key of settings.keys()) {
      const saved = previous.find(row => row.key === key);
      if (saved) await prisma.setting.update({ where: { key }, data: { value: saved.value } });
      else await prisma.setting.deleteMany({ where: { key } });
    }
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
await verifyProviderDeliveryLocale();
 console.log('Inbox integrity: actual concurrent deduplication/no duplicate errors, atomic three-channel queue, immutable replay/read history/completed jobs, no historical requeue, owner collision, invalid URL and rollback/retry passed');
console.log('Inbox delivery locale: per-account English and Persian copy, legacy Persian copy and fixed-Persian site policy passed for email and push');
console.log('Provider delivery locale: real mail and push owners, synthetic transports, mute, channel scope, payment and entitlement notices passed');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{
 try{
  const all=await prisma.userNotification.findMany({where:{userId:{in:users}},select:{id:true}});
  const ids=[...new Set([...noticeIds,...all.map(row=>row.id)])];
  await prisma.backgroundJob.deleteMany({where:{dedupeKey:{in:ids.flatMap(id=>['sms','email','push'].map(channel=>`notification:${id}:${channel}`))}}});
  await prisma.userNotification.deleteMany({where:{userId:{in:users}}});await prisma.user.deleteMany({where:{id:{in:users},email:{startsWith:seed}}});
 }finally{await prisma.$disconnect();}
});
