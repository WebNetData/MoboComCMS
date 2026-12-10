const assert = require('node:assert/strict')
const { expect: baseExpect } = require('@playwright/test')
const expect = baseExpect.configure({ timeout: 45000 })

async function run({ make, get, fixture, buy, money, account, note }) {
  const { ticketId } = fixture('prepare-platform-refund-browser')
  const buyer = await make('yearly')
  let purchase
  try {
    await buyer.p.goto('/dashboard/licenses')
    purchase = await buy(buyer, 1)
    await expect(buyer.p.getByRole('link', { name: 'درخواست پشتیبانی', exact: true })).toHaveAttribute('href', '/dashboard/tickets')
  } finally { await buyer.close() }

  const operator = await make('refund')
  try {
    await operator.p.goto('/admin/repository/purchases')
    const region = operator.p.getByRole('region', { name: 'لغو و بازپرداخت اشتراک پایه' })
    await region.getByRole('textbox', { name: 'شناسهٔ رسید' }).fill(String(purchase.receipt.id))
    await region.getByRole('textbox', { name: 'شناسهٔ درخواست پشتیبانی' }).fill(String(ticketId))
    await region.getByRole('button', { name: 'بازبینی بازپرداخت' }).click()
    const submit = region.getByRole('button', { name: 'لغو اشتراک و ثبت بازپرداخت', exact: true })
    await expect(submit).toBeDisabled()
    await region.getByRole('checkbox', { name: 'درخواست مشتری و بازگشت کامل مبلغ به کیف پول را تأیید می‌کنم.' }).check()
    const response = operator.p.waitForResponse(item => new URL(item.url()).pathname === '/api/admin/repository' &&
      item.request().method() === 'POST' && item.request().postDataJSON().op === 'platform.refund')
    await submit.press('Enter')
    const result = await response
    assert.equal(result.status(), 200)
    assert.equal((await result.json()).refund.amountToman, '8000000')
    await expect(region.getByText(/^اشتراک لغو شد و اعتبار با تراکنش/)).toBeVisible()
    await operator.p.setViewportSize({ width: 390, height: 844 })
    await region.getByRole('button', { name: 'بازبینی بازپرداخت' }).click()
    await expect(region.getByText('بازپرداخت قبلاً در کیف پول ثبت شده است.')).toBeVisible()
    await expect(submit).toHaveCount(0)
    assert.ok(await region.evaluate(element => element.scrollWidth <= element.clientWidth), 'refund panel overflows on mobile')
  } finally { await operator.close() }

  const owned = await get('yearly', '/api/repo/mine')
  assert.equal(owned.licenses.find(row => row.id === purchase.receipt.licenseId).status, 'REVOKED')
  assert.equal(account(money(), 'yearly'), '160000000')
  assert.equal((await get('yearly', '/api/repo/platform/purchases')).total, 1)
  note('platform-refund-real-operator-and-wallet', { confirmationStatus: 200, walletRestored: true, originalReceiptPreserved: true, mobileReview: true })
}

module.exports = { run }
