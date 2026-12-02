import { test, expect, watchErrors } from '../helpers'

for (const failure of ['malformed-200', 'gateway-503']) {
  test(`SMS event test follows the same attempt after ${failure}`, async ({ admin, browser, baseURL }) => {
    const report = await admin.get('/api/admin/sms')
    expect(report.ok()).toBe(true)
    const snapshot = await report.json()
    const context = await browser.newContext({ baseURL, storageState: await admin.storageState() })
    const page = await context.newPage(), errors = watchErrors(page)
    const attempts: string[] = []
    try {
      // Exercise the real Admin page without sending SMS or changing provider settings.
      await page.route('**/api/admin/sms*', async route => {
        if (route.request().method() === 'GET') {
          const data = structuredClone(snapshot)
          const def = data.events.find((event: { id: string }) => event.id === 'FORM_STAGE')
          expect(def, 'Forms must be available in this fixture').toBeTruthy()
          data.config = { ...data.config, enabled: true, ready: true, hasKey: true, apiKey: '••••test', problems: [] }
          data.config.events.FORM_STAGE = { enabled: true, text: '{message}', pattern: 'fixture-only', params: { customer: 'name' } }
          return route.fulfill({ json: data })
        }
        expect(route.request().method()).toBe('POST')
        const body = route.request().postDataJSON()
        expect(body.action).toBe('event-test')
        expect(body.confirm).toBe(true)
        expect(body.event).toBe('FORM_STAGE')
        attempts.push(body.attemptId)
        if (attempts.length === 1) return failure === 'malformed-200'
          ? route.fulfill({ status: 200, contentType: 'application/json', body: '{truncated' })
          : route.fulfill({ status: 503, json: { error: 'synthetic gateway failure' } })
        return route.fulfill({ json: { sent: false, status: 'UNKNOWN', logId: 987654 } })
      })
      await page.goto('/admin/sms', { waitUntil: 'domcontentloaded' })
      await expect(page.getByRole('region', { name: 'آمادگی ارسال پیامک' })).toBeVisible()
      await page.getByRole('button', { name: 'اطلاع‌رسانی رویدادها', exact: true }).click()
      await page.getByLabel('جستجوی رویداد').fill('FORM_STAGE')
      await page.getByLabel('ویرایش و آزمایش مرحلهٔ کار درخواست (مشتری، مثل تعمیر)').focus()
      await page.keyboard.press('Enter')
      const event = page.locator('article.sms-event')
      await event.getByLabel('گیرندهٔ پیامک آزمایشی').fill('09121234567')
      await event.getByLabel('ارسال یک پیامک واقعی به همین شماره را تأیید می‌کنم').check()
      await event.getByRole('button', { name: 'ارسال پیامک آزمایشی', exact: true }).click()
      await event.getByRole('button', { name: 'پیگیری همان درخواست آزمایشی' }).click()
      await expect(event.getByRole('alert')).toContainText('نتیجهٔ پذیرش مشخص نیست')
      expect(attempts).toHaveLength(2)
      expect(attempts[1]).toBe(attempts[0])
      await expect(event.getByRole('button', { name: 'ارسال پیامک آزمایشی', exact: true })).toBeDisabled()
      await expect(event.getByRole('button', { name: 'پیگیری همان درخواست آزمایشی' })).toHaveCount(0)
      expect(errors).toEqual([])
    } finally { await context.close() }
  })
}
