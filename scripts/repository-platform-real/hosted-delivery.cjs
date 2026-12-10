const assert = require('node:assert/strict')
const { expect: baseExpect } = require('@playwright/test')

const expect = baseExpect.configure({ timeout: 45000 })
const adminApi = '/api/admin/repository'

async function run({ make, get, request, money, note, licenseId }) {
  const site = 'license-state.example.invalid'
  const owned = async () => (await get('monthly', '/api/repo/mine')).licenses.find(license => license.id === licenseId)
  const purchased = await owned()
  assert.ok(purchased?.key, 'the owner must have a usable license')
  assert.equal(purchased.hostedDelivery.delivered, null)
  const activation = await request('monthly', '/api/repo/v1/licenses/activate', {
    method: 'POST', data: { key: purchased.key, slug: purchased.slug, site },
  })
  assert.equal(activation.body.certificate.site, site)
  assert.ok(activation.body.signature, 'activation must issue a signed certificate')

  const before = money()
  const operator = await make('admin')
  let delivery
  try {
    await operator.p.goto('/admin/repository/licenses')
    const row = operator.p.getByRole('row').filter({ hasText: site })
    const section = row.getByRole('region', { name: 'تحویل سایت میزبانی‌شده' })
    await expect(section.getByText('در انتظار ثبت تحویل', { exact: true })).toBeVisible()
    await section.getByRole('button', { name: 'بررسی ثبت تحویل', exact: true }).press('Enter')
    const response = operator.p.waitForResponse(res => new URL(res.url()).pathname === adminApi &&
      res.request().method() === 'POST' && res.request().postDataJSON().op === 'platform.deliver')
    await section.getByRole('button', { name: 'تأیید تحویل', exact: true }).press('Enter')
    const result = await response
    assert.equal(result.status(), 200)
    assert.equal(result.headers()['cache-control'], 'private, no-store')
    delivery = (await result.json()).delivery
    assert.equal(delivery.site, site)
    assert.ok(Number.isFinite(Date.parse(delivery.at)))
    await expect(section.getByText(/^آخرین تحویل/)).toContainText(site)
    await expect(section.getByRole('button', { name: 'بررسی ثبت تحویل', exact: true })).toHaveCount(0)
  } finally { await operator.close() }

  const customer = await make('monthly')
  try {
    await customer.p.goto('/dashboard/licenses')
    await expect(customer.p.getByText(/^آخرین تحویل/)).toContainText(site)
  } finally { await customer.close() }

  assert.deepEqual((await owned()).hostedDelivery.delivered, delivery)
  const other = await get('yearly', '/api/repo/mine')
  assert.ok(other.licenses.every(license => license.id !== licenseId))
  const after = money()
  assert.equal(after.settlementHash, before.settlementHash, 'delivery must preserve settlement data')
  assert.equal(after.hostedDeliveryAudits, before.hostedDeliveryAudits + 1, 'one repository delivery audit is required')
  note('hosted-delivery-actual-activation-operator-and-customer', { activationStatus: 200, confirmationStatus: 200, settlementUnchanged: true, auditCount: 1 })
}

module.exports = { run }
