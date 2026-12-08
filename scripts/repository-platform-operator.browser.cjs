// Local operator acceptance. Uses only owned synthetic fixtures; never contacts a payment provider.
const { chromium } = require('@playwright/test');
const assert = require('node:assert/strict');
const cp = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const base = 'http://localhost:3000', container = 'mobocom-app';
const root = path.resolve(__dirname, '..');
const output = path.join(root, '.mobocom/repository-platform-operator', new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(output, { recursive: true });
const authFile = path.join(output, 'auth.json');
const receipts = [], contexts = [], pageErrors = [];
let phase = 'setup', browser, failure, activePage;
function docker(args) { return cp.execFileSync('docker', args, { encoding: 'utf8', stdio: 'pipe', windowsHide: true }); }
function fixture(op) { return JSON.parse(docker(['exec', container, 'node', '/tmp/repository-platform-operator.fixture.cjs', op])); }
function record(name, data = {}) { receipts.push({ name, ...data }); console.log(JSON.stringify({ passed: name, ...data })); }
async function responseJson(response) { return response.json().catch(() => null); }
async function api(context, body, status = 200, origin = true) {
  const response = await context.request.post(base + '/api/admin/repository', { data: body, headers: origin ? { Origin: base } : {} });
  assert.equal(response.status(), status, 'UI_API_STATUS');
  return responseJson(response);
}
async function rows(context) {
  const response = await context.request.get(base + '/api/admin/repository?view=licenses');
  assert.equal(response.status(), 200, 'UI_LICENSE_READ_STATUS');
  return (await responseJson(response)).rows;
}
async function contextFor(token, width = 1440, theme = 'light') {
  const context = await browser.newContext({ viewport: { width, height: 1000 }, locale: 'fa-IR', colorScheme: theme });
  contexts.push(context);
  await context.addCookies([{ name: 'next-auth.session-token', value: token, url: base, httpOnly: true, sameSite: 'Lax' }]);
  await context.route('**/*', route => {
    const request = route.request();
    return new URL(request.url()).origin !== base || request.headers()['next-router-prefetch'] === '1' ? route.abort() : route.continue();
  });
  return context;
}
async function openPage(context) {
  const page = await context.newPage();
  page.on('pageerror', error => pageErrors.push(error.name));
  const response = await page.goto(base + '/admin/repository/licenses', { waitUntil: 'domcontentloaded', timeout: 90000 });
  assert.equal(response.status(), 200, 'UI_PAGE_STATUS');
  await page.locator('.rp table tbody tr').first().waitFor({ timeout: 90000 });
  await page.waitForLoadState('load', { timeout: 60000 });
  await page.waitForFunction(() => getComputedStyle(document.body).marginTop === '0px' && document.fonts.status === 'loaded', {}, { timeout: 45000 });
  return page;
}
async function mutation(page, op, action, status = 200) {
  const waiting = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/admin/repository' && response.request().postDataJSON()?.op === op, { timeout: 45000 });
  await action();
  const response = await waiting;
  assert.equal(response.status(), status, 'UI_MUTATION_STATUS');
  const body = response.request().postDataJSON();
  receipts.push({ name: 'mutation', op, status, id: body.id, userId: body.userId, months: body.months, cutoff: body.entitlementUntil });
  return { body, result: await responseJson(response) };
}
async function screenshot(page, name) {
  await page.screenshot({ path: path.join(output, name + '.png'), fullPage: true, mask: [page.locator('.sa-notice code')] });
}
async function main() {
  try {
    const current = JSON.parse(docker(['inspect', container]))[0];
    assert(current.State.Running && current.Config.Labels['com.docker.compose.project'] === 'mobocom-local', 'UI_LOCAL_PROJECT_REQUIRED');
    assert.deepEqual(current.NetworkSettings.Ports['3000/tcp'], [{ HostIp: '127.0.0.1', HostPort: '3000' }], 'UI_LOOPBACK_REQUIRED');
    docker(['cp', path.join(__dirname, 'repository-platform-operator.fixture.cjs'), container + ':/tmp/repository-platform-operator.fixture.cjs']);
    fixture('setup');
    docker(['cp', container + ':/tmp/repository-platform-operator.json', authFile]);
    const state = JSON.parse(fs.readFileSync(authFile, 'utf8'));
    browser = await chromium.launch({ headless: true, args: ['--no-proxy-server'] });
    const context = await contextFor(state.operator.token);
    const page = await openPage(context);
    activePage = page;
    phase = 'operator-action';
    const trigger = page.getByRole('button', { name: '+ صدور اشتراک پایه', exact: true });
    if (!await trigger.count()) { await screenshot(page, 'baseline-missing-action'); throw new Error('UI_OPERATOR_ACTION_MISSING'); }
    await page.waitForFunction(el => Object.keys(el).some(key => key.startsWith('__reactProps')), await trigger.elementHandle(), { timeout: 45000 });
    const region = page.getByRole('region', { name: 'صدور اشتراک پایه', exact: true });
    async function grant(customer, months) {
      phase = 'grant-open'; await trigger.focus(); await page.keyboard.press('Enter');
      phase = 'grant-user-id'; await region.getByLabel(/^شناسهٔ عددی کاربر/).fill(String(customer.id).replace(/[0-9]/g, digit => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)]));
      phase = 'grant-period'; await region.getByLabel(/^مدت اشتراک/).selectOption(String(months));
      phase = 'grant-reason'; await region.getByLabel(/^دلیل صدور/).fill(state.stamp + ' manual ' + months);
      phase = 'grant-submit'; const observed = await mutation(page, 'platform.grant', () => region.getByRole('button', { name: 'صدور اشتراک', exact: true }).click());
      assert.equal(observed.body.userId, customer.id, 'UI_CANONICAL_NUMERIC_USER');
      assert.equal(observed.body.months, months, 'UI_SELECTED_PERIOD');
      assert(Boolean(observed.result?.key), 'UI_REAL_KEY_RETURNED');
      phase = 'grant-key'; await page.locator('.sa-notice code').waitFor();
      phase = 'grant-close'; await region.getByRole('button', { name: 'بستن', exact: true }).click();
      await page.waitForFunction(el => document.activeElement === el, await trigger.elementHandle());
      assert(await trigger.evaluate(el => document.activeElement === el), 'UI_CANCEL_FOCUS_RETURN');
      return observed.result.id;
    }
    phase = 'manual-grants';
    const monthlyId = await grant(state.customers[0], 1);
    await grant(state.customers[1], 12);
    record('monthly-and-annual-real-issuance');
    phase = 'legacy-grant';
    await page.getByRole('button', { name: '+ صدور لایسنس رایگان', exact: true }).click();
    const legacy = page.getByRole('region', { name: 'صدور لایسنس', exact: true });
    await legacy.getByLabel(/^محصول/).selectOption(String(state.product.id));
    await legacy.getByLabel('ایمیل دریافت‌کننده', { exact: true }).fill(state.customers[2].email);
    await legacy.getByLabel('یادداشت', { exact: true }).fill(state.stamp + ' generic');
    await mutation(page, 'license.grant', () => legacy.getByRole('button', { name: 'صدور', exact: true }).click());
    record('legacy-free-grant-retained');
    phase = 'independent-update-window';
    const monthly = page.locator('tbody tr').filter({ hasText: state.customers[0].email });
    const beforeUpdate = (await rows(context)).find(row => row.id === monthlyId);
    page.once('dialog', dialog => dialog.accept('7'));
    await mutation(page, 'license.extend', () => monthly.getByRole('button', { name: 'تمدید به‌روزرسانی', exact: true }).click());
    const afterUpdate = (await rows(context)).find(row => row.id === monthlyId);
    assert.equal(afterUpdate.entitlementUntil, beforeUpdate.entitlementUntil, 'UI_USE_DEADLINE_UNCHANGED');
    assert(Date.parse(afterUpdate.updatesUntil) > Date.parse(afterUpdate.entitlementUntil), 'UI_SEPARATE_UPDATE_DEADLINE');
    record('update-window-distinct-from-use-period');
    phase = 'stale-renewal';
    await monthly.getByRole('button', { name: 'تمدید دوره', exact: true }).click();
    const ack = monthly.getByRole('checkbox');
    const confirm = monthly.getByRole('button', { name: 'تأیید تمدید', exact: true });
    assert(await confirm.isDisabled(), 'UI_ACK_REQUIRED');
    await ack.focus(); await page.keyboard.press('Space');
    assert(await ack.isChecked(), 'UI_KEYBOARD_ACK');
    const second = await contextFor(state.operator.token);
    const concurrent = await api(second, { op: 'platform.renew', id: monthlyId, entitlementUntil: afterUpdate.entitlementUntil });
    let renewalRequests = 0;
    page.on('request', request => { if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/admin/repository' && request.postDataJSON()?.op === 'platform.renew') renewalRequests++; });
    const stale = await mutation(page, 'platform.renew', () => confirm.click(), 409);
    assert.equal(stale.body.entitlementUntil, afterUpdate.entitlementUntil, 'UI_EXACT_STALE_CUTOFF');
    await monthly.getByRole('alert').waitFor();
    assert(await confirm.isDisabled(), 'UI_STALE_BLOCKED');
    await page.waitForTimeout(300);
    assert.equal(renewalRequests, 1, 'UI_NO_AUTOMATIC_RENEW_REPLAY');
    await monthly.getByRole('button', { name: 'تازه‌سازی و بررسی', exact: true }).click();
    await monthly.getByRole('button', { name: 'تمدید دوره', exact: true }).waitFor();
    await monthly.getByRole('button', { name: 'تمدید دوره', exact: true }).click();
    assert(!await monthly.getByRole('checkbox').isChecked(), 'UI_CHANGED_ROW_CLEARS_ACK');
    await monthly.getByRole('checkbox').check();
    const renewed = await mutation(page, 'platform.renew', () => monthly.getByRole('button', { name: 'تأیید تمدید', exact: true }).click());
    assert.equal(renewed.body.entitlementUntil, concurrent.entitlementUntil, 'UI_REFRESHED_EXACT_CUTOFF');
    record('real-concurrent-409-and-explicit-review');
    phase = 'transport-block';
    await trigger.click();
    await region.getByLabel(/^شناسهٔ عددی کاربر/).fill(String(state.customers[2].id));
    await region.getByLabel(/^دلیل صدور/).fill(state.stamp + ' transport');
    let aborts = 0, failRead = true;
    const intercept = async route => {
      const request = route.request();
      if (request.method() === 'POST' && request.postDataJSON()?.op === 'platform.grant') { aborts++; await route.abort(); }
      else if (request.method() === 'GET' && request.url().includes('view=licenses') && failRead) await route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"owned read fault"}' });
      else await route.fallback();
    };
    await page.route('**/api/admin/repository*', intercept);
    await region.getByRole('button', { name: 'صدور اشتراک', exact: true }).click();
    await region.getByRole('alert').waitFor();
    assert(await region.getByRole('button', { name: 'صدور اشتراک', exact: true }).isDisabled(), 'UI_AMBIGUOUS_FAILURE_BLOCKED');
    await region.getByRole('button', { name: 'بستن', exact: true }).click(); await trigger.click();
    assert(await region.getByRole('button', { name: 'صدور اشتراک', exact: true }).isDisabled(), 'UI_CLOSE_CANNOT_BYPASS_BLOCK');
    await region.getByRole('button', { name: 'تازه‌سازی و بررسی', exact: true }).click();
    await region.getByRole('alert').filter({ hasText: 'داده‌ها تازه‌سازی نشد' }).waitFor();
    assert(await region.getByRole('button', { name: 'صدور اشتراک', exact: true }).isDisabled(), 'UI_FAILED_READ_STAYS_BLOCKED');
    failRead = false;
    await region.getByRole('button', { name: 'تازه‌سازی و بررسی', exact: true }).click();
    await region.getByRole('button', { name: 'صدور اشتراک', exact: true }).waitFor();
    await page.waitForFunction(() => !document.querySelector('#platform-issuance-region button[type=submit]').disabled);
    assert.equal(aborts, 1, 'UI_ONE_ABORT_NO_AUTO_REPLAY');
    await page.unroute('**/api/admin/repository*', intercept);
    await region.getByRole('button', { name: 'بستن', exact: true }).click();
    record('simulated-transport-and-failed-refresh-safely-blocked');
    phase = 'authorization-and-revocation';
    const denied = await contextFor(state.denied.token);
    const body = { op: 'platform.renew', id: monthlyId, entitlementUntil: renewed.result.entitlementUntil };
    await api(denied, body, 403); await api(context, body, 403, false);
    await api(context, { op: 'license.status', id: monthlyId, status: 'REVOKED' });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await monthly.getByText('باطل', { exact: true }).first().waitFor();
    assert.equal(await monthly.getByRole('button', { name: 'تمدید دوره', exact: true }).count(), 0, 'UI_REVOKED_CANNOT_RENEW');
    const historical = page.locator('tbody tr').filter({ hasText: state.customers[3].email });
    await historical.getByText('دورهٔ اشتراک مشخص نشده است', { exact: true }).waitFor();
    assert.equal(await historical.getByRole('button', { name: 'تمدید دوره', exact: true }).count(), 0, 'UI_LEGACY_TERM_NOT_INFERRED');
    record('denied-origin-revocation-and-legacy-boundaries');
    phase = 'expired-period';
    const expired = fixture('expire');
    await page.reload({ waitUntil: 'domcontentloaded' });
    const annual = page.locator('tbody tr').filter({ hasText: state.customers[1].email });
    await annual.getByText('پایان‌یافته', { exact: true }).waitFor();
    await annual.getByRole('button', { name: 'تمدید دوره', exact: true }).click();
    await annual.getByRole('checkbox').check();
    const resumed = await mutation(page, 'platform.renew', () => annual.getByRole('button', { name: 'تأیید تمدید', exact: true }).click());
    assert.equal(resumed.body.entitlementUntil, expired.cutoff, 'UI_EXPIRED_EXACT_CUTOFF');
    assert(Date.parse(resumed.result.entitlementUntil) > Date.now() + 360 * 86400000, 'UI_EXPIRED_RESTARTS_FROM_NOW');
    record('expired-annual-period-restarted-by-server');
    phase = 'appearance';
    const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
    for (const width of [1440, 390]) for (const theme of ['light', 'dark']) {
      const themedContext = await contextFor(state.operator.token, width, theme);
      const themed = await openPage(themedContext);
      if (await themed.locator('html').getAttribute('data-theme') !== theme) {
        const name = theme === 'dark' ? 'فعال کردن حالت تاریک' : 'فعال کردن حالت روشن';
        await Promise.all([themed.waitForNavigation({ waitUntil: 'domcontentloaded' }), themed.getByRole('button', { name, exact: true }).click({ noWaitAfter: true })]);
      }
      assert.equal(await themed.locator('html').getAttribute('data-theme'), theme, 'UI_ACTUAL_THEME');
      await themed.waitForLoadState('load'); await themed.waitForFunction(() => document.fonts.status === 'loaded');
      await themed.getByRole('button', { name: '+ صدور اشتراک پایه', exact: true }).click();
      await themed.evaluate(axe);
      const violations = await themed.locator('.rp').evaluate(async el => (await window.axe.run(el, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } })).violations.map(item => ({ id: item.id, targets: item.nodes.map(node => node.target) })));
      assert.equal(violations.length, 0, 'UI_AXE_VIOLATIONS');
      assert(await themed.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'UI_DOCUMENT_OVERFLOW');
      await screenshot(themed, `operator-${width}-${theme}`);
      record('appearance', { width, theme, violations });
    }
    phase = 'verify';
    const verified = fixture('verify');
    assert.equal(verified.licenses.length, 4, 'UI_OWNED_LICENSE_COUNT');
    assert(verified.licenses.every(license => license.zeroPaid && license.source === 'GRANT'), 'UI_MANUAL_GRANTS_ONLY');
    assert.equal(pageErrors.length, 0, 'UI_PAGE_ERRORS');
    record('owned-postgresql-assertions', { licenseCount: verified.licenses.length, audits: verified.audit });
  } catch (error) {
    failure = { phase, error: error.message.split('\n')[0] };
    if (activePage && !activePage.isClosed()) {
      await screenshot(activePage, 'failure-' + phase).catch(() => {});
      failure.controls = await activePage.locator('.rp button, .rp label').allTextContents().catch(() => []);
    }
  } finally {
    for (const context of contexts) await context.close().catch(() => {});
    if (browser) await browser.close();
    try { fixture('cleanup'); record('owned-fixtures-cleaned'); }
    catch { failure = { ...failure, cleanupFailed: true }; }
    fs.rmSync(authFile, { force: true });
    fs.writeFileSync(path.join(output, 'result.json'), JSON.stringify({ passed: !failure, failure, receipts, pageErrors }, null, 2));
  }
  if (failure) { console.error(JSON.stringify(failure)); process.exitCode = 1; }
}
main().catch(() => { console.error('UI_HARNESS_FAILED'); process.exitCode = 1; });
