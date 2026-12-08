const fs = require('fs');
const { PrismaClient } = require('/app/node_modules/@prisma/client');
const { encode } = require('/app/node_modules/next-auth/jwt');

const db = new PrismaClient();
const statePath = '/tmp/repository-platform-operator.json';
const op = process.argv[2];
let state;

function guard() {
  const next = new URL(process.env.NEXTAUTH_URL || '');
  const database = new URL(process.env.DATABASE_URL || '');
  if (!['localhost', '127.0.0.1'].includes(next.hostname) || next.port !== '3000') throw new Error('guard');
  if (!['postgres', 'mobocom-postgres'].includes(database.hostname) || database.pathname.slice(1) !== 'mobocom') throw new Error('guard');
}
function save() {
  fs.writeFileSync(statePath, JSON.stringify(state), { mode: 0o600 });
  fs.chmodSync(statePath, 0o600);
}
function readState() {
  if (!fs.existsSync(statePath)) return null;
  return JSON.parse(fs.readFileSync(statePath, 'utf8'));
}
function iso(value) { return value ? new Date(value).toISOString() : null; }
async function removeOwned(s) {
  const ownedUsers = s.users || [];
  const actualUsers = await db.user.findMany({ where: { id: { in: ownedUsers } }, select: { email: true } });
  if (actualUsers.some(user => !user.email.startsWith(s.stamp))) throw new Error('owned user scope changed');
  const ownedEmails = (s.customers || []).map(x => x.email);
  const licenses = await db.repoLicense.findMany({
    where: { OR: [{ userId: { in: ownedUsers } }, { productId: s.product?.id, email: { in: ownedEmails } }] },
    select: { id: true, userId: true, productId: true, email: true }
  });
  const ownedIds = licenses.filter(x => ownedUsers.includes(x.userId) || ownedEmails.includes(x.email)).map(x => x.id);
  if (ownedIds.length) {
    await db.repoActivation.deleteMany({ where: { licenseId: { in: ownedIds } } });
    await db.repoLicense.deleteMany({ where: { id: { in: ownedIds }, OR: [{ userId: { in: ownedUsers } }, { productId: s.product?.id, email: { in: ownedEmails } }] } });
  }
  await db.auditLog.deleteMany({ where: { actorUserId: { in: ownedUsers } } });
  if (ownedUsers.length) await db.user.deleteMany({ where: { id: { in: ownedUsers }, email: { startsWith: s.stamp } } });
  if ((s.roles || []).length) await db.role.deleteMany({ where: { id: { in: s.roles }, name: { startsWith: s.stamp } } });
  for (const id of s.products || []) {
    if (s.reservedBefore && id === s.reservedBefore) continue;
    // Serialize the reference check with deletion; a shared product must never cascade-delete another license.
    await db.$transaction(async tx => {
      const [licenseCount, releaseCount] = await Promise.all([
        tx.repoLicense.count({ where: { productId: id } }),
        tx.repoRelease.count({ where: { productId: id } })
      ]);
      if (!licenseCount && !releaseCount) await tx.repoProduct.deleteMany({ where: { id, licenses: { none: {} }, releases: { none: {} } } });
    }, { isolationLevel: 'Serializable' });
  }
}
async function setup() {
  guard();
  if (fs.existsSync(statePath)) throw new Error('previous state');
  state = { stamp: 'owned-platform-' + Date.now(), users: [], roles: [], products: [], customers: [] };
  save();
  const operatorRole = await db.role.create({ data: { name: state.stamp + 'operator', permissions: 'repository.manage' } });
  state.roles.push(operatorRole.id); save();
  const deniedRole = await db.role.create({ data: { name: state.stamp + 'denied', permissions: 'dashboard.view' } });
  state.roles.push(deniedRole.id); save();
  const operator = await db.user.create({ data: { email: state.stamp + 'operator@example.invalid', name: 'آزمون اشتراک', passwordHash: 'owned fixture', role: 'ADMIN', status: 'ACTIVE', roleId: operatorRole.id, totpEnabledAt: new Date() } });
  state.users.push(operator.id); save();
  const denied = await db.user.create({ data: { email: state.stamp + 'denied@example.invalid', name: state.stamp + 'denied', passwordHash: 'owned fixture', role: 'ADMIN', status: 'ACTIVE', roleId: deniedRole.id, totpEnabledAt: new Date() } });
  state.users.push(denied.id); save();
  const customers = [];
  for (let i = 1; i <= 4; i++) {
    const email = state.stamp + 'customer' + i + '@example.invalid';
    const customer = await db.user.create({ data: { email, name: state.stamp + 'customer' + i, passwordHash: 'owned fixture', role: 'USER', status: 'ACTIVE' } });
    state.users.push(customer.id); customers.push({ id: customer.id, email }); state.customers = customers; save();
  }
  state.operator = { id: operator.id, token: await encode({ secret: process.env.NEXTAUTH_SECRET, token: { uid: operator.id, authAt: Date.now(), role: 'ADMIN', name: operator.name, email: operator.email }, maxAge: 1800 }) };
  state.denied = { id: denied.id, token: await encode({ secret: process.env.NEXTAUTH_SECRET, token: { uid: denied.id, authAt: Date.now(), role: 'ADMIN', name: denied.name, email: denied.email }, maxAge: 1800 }) };
  save();
  const product = await db.repoProduct.create({ data: { slug: state.stamp + '-plugin', kind: 'PLUGIN', name: state.stamp + ' plugin', siteLimit: 1 } });
  state.product = { id: product.id, name: product.name }; state.products.push(product.id); save();
  const reserved = await db.repoProduct.findUnique({ where: { slug: 'mobocom-core-magazine' }, select: { id: true } });
  if (reserved) { state.reservedBefore = reserved.id; state.reservedId = reserved.id; }
  else {
    const created = await db.repoProduct.create({ data: { slug: 'mobocom-core-magazine', kind: 'PLATFORM', name: 'موبوکام Core + Magazine', siteLimit: 1 } });
    state.products.push(created.id); state.reservedId = created.id; save();
  }
  save();
  await db.repoLicense.create({ data: { productId: state.reservedId, userId: customers[3].id, email: customers[3].email, keyHash: state.stamp + '-legacy', keyEnc: 'owned fixture', keyLast4: 'oldxx', source: 'GRANT', updatesUntil: new Date(Date.now() + 86400000 * 5), note: state.stamp + ' legacy' } });
  console.log(JSON.stringify({ ok: true, customerIds: customers.map(x => x.id) }));
}
async function verify() {
  guard(); state = readState(); if (!state) throw new Error('state');
  const emails = state.customers.map(x => x.email);
  const licenses = await db.repoLicense.findMany({ where: { OR: [{ userId: { in: state.users } }, { productId: state.product.id, email: { in: emails } }] }, select: { id: true, userId: true, email: true, subscriptionMonths: true, entitlementUntil: true, updatesUntil: true, status: true, source: true, paidMinor: true, product: { select: { slug: true } } } });
  const audits = await db.auditLog.findMany({ where: { actorUserId: { in: state.users } }, select: { action: true, targetId: true } });
  const counts = new Map(); for (const a of audits) { const key = a.action + '\u0000' + (a.targetId || ''); counts.set(key, (counts.get(key) || 0) + 1); }
  console.log(JSON.stringify({ licenses: licenses.map(x => ({ id: x.id, userId: x.userId, email: x.email, slug: x.product.slug, subscriptionMonths: x.subscriptionMonths, entitlementUntil: iso(x.entitlementUntil), updatesUntil: iso(x.updatesUntil), status: x.status, source: x.source, zeroPaid: x.paidMinor === 0n })), audit: [...counts].map(([key, count]) => { const [action, targetId] = key.split('\u0000'); return { action, targetId: targetId || null, count }; }) }));
}
async function expire() {
  guard(); state = readState(); if (!state) throw new Error('state');
  const row = await db.repoLicense.findFirstOrThrow({ where: { userId: state.customers[1].id, product: { slug: 'mobocom-core-magazine' }, status: 'ACTIVE' } });
  const until = new Date('2024-01-31T12:00:00Z');
  const changed = await db.repoLicense.updateMany({ where: { id: row.id, userId: state.customers[1].id, entitlementUntil: row.entitlementUntil }, data: { createdAt: new Date('2023-01-31T12:00:00Z'), entitlementUntil: until } });
  if (changed.count !== 1) throw new Error('owned expiry claim failed');
  console.log(JSON.stringify({ id: row.id, cutoff: until.toISOString() }));
}
async function cleanup() {
  guard(); state = readState(); if (!state) { console.log(JSON.stringify({ ok: true, cleaned: true })); return; }
  await removeOwned(state); fs.unlinkSync(statePath); console.log(JSON.stringify({ ok: true, cleaned: true }));
}
(async () => {
  try { if (op === 'setup') await setup(); else if (op === 'verify') await verify(); else if (op === 'expire') await expire(); else if (op === 'cleanup') await cleanup(); else throw new Error('operation'); }
  catch (error) {
    try { if (op === 'setup' && state) await removeOwned(state); if (op === 'setup' && fs.existsSync(statePath)) fs.unlinkSync(statePath); }
    catch (_) { process.exitCode = 1; }
    process.stderr.write((op || 'operation') + ' failed\n'); process.exitCode = 1;
  }
  finally { await db.$disconnect(); }
})();
