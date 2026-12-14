// Optional local component checks. Uses esbuild from local browser tooling and project Playwright.
const { chromium, expect } = require('@playwright/test')
const { build } = require('esbuild')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const app = `
import {createRoot} from 'react-dom/client'
import Brief from './src/app/admin/ai/management/DailyBrief'
import Plan from './src/app/admin/store/marketing/RecoveryPlan'
import Goals from './src/components/store/ClubGoals'
import Coverage from './src/components/admin/EditionCoverage'
import Sms from './src/components/pay/admin/SmsConversion'
import Shelf from './src/app/dashboard/library/PersonalShelf'
import Probe from './src/app/admin/theme-builder/TemplateProbe'
import Calendar from './src/components/hosting/workspace/RenewalExport'
import Lab from './src/app/admin/automation/FlowLab'
import Health from './src/app/admin/monitoring/Hotspots'
import {TRIGGERS,ACTIONS} from './src/modules/automation/domain/automation'
const stamp=(hours=0)=>new Date(Date.now()+hours*3600000).toISOString()
const views=[
  <Brief checkedAt={stamp()} sections={[{id:'store',label:'فروشگاه',state:'attention',href:'/admin/store', signals:[
    {id:'orders',tone:'urgent',label:'معوق',count:4,recommendation:'بررسی سفارش'},
    {id:'other',tone:'attention',label:'موجودی',count:18,recommendation:'بررسی موجودی'}]}]}/>,
  <Plan settings={{enabled:true,steps:[{afterHours:6}],maxAgeDays:2}} carts={[{id:7,items:2,reminders:0,updatedAt:stamp(-2),user:{}},{id:9,items:1,reminders:0,updatedAt:stamp(-7),user:null}]}/>,
  <Goals balance={90} multiplier={1.5} toNext={4} rules={{earnPoints:2,earnStepToman:10000,minRedeem:100}}/>,
  <Coverage kind="posts" locale="en" query=""/>,
  <Sms sources={[[2,1],[8,2],[0,0]].map(([deposits,confirmed],id)=>({type:'SMS',id:String(id),ready:true,label:'منبع',notices:deposits+1,rejected:1,affected:0,insights:{deposits,confirmed,autoEnabled:true,accountId:id}}))}/>,
  <Shelf fa entries={[{key:'a',title:'مورد اول',kind:'favorite',node:<a href="/a">مورد اول</a>},{key:'b',title:'مورد دوم',kind:'follow',node:<a href="/b">مورد دوم</a>}]}/>,
  <Probe fa postCategories={[]} productCategories={[]} templates={['all','post-id:22','post-id:22'].map((target,i)=>({id:String(i),type:'header',status:i===2?'draft':'published',conditions:[{mode:'include',target}],name:['عمومی','ویژه','پیش‌نویس'][i]}))}/>,
  <Calendar rows={[{id:42,label:'ابر'.repeat(70)+String.fromCharCode(13,10)+'BEGIN:VEVENT',dueAt:stamp(240)},{id:3,label:'past',dueAt:stamp(-48)}]}/>,
  <Lab triggers={TRIGGERS} actions={ACTIONS} rules={[1,2,3].map(id=>({id,enabled:id!==3,name:'قانون '+id,trigger:'order.paid',conditions:[{field:'amount',op:'gte',value:'300'}],logic:'all',actions:[{type:'notify_user'}]}))}/>,
  <Health runtime={{errors:[{event:'timeout'}],slowQueries:[{model:'Page',action:'find',ms:70},{model:'Page',action:'find',ms:80},{model:'Post',action:'find',ms:50}]}}/>
]
createRoot(document.querySelector('main')).render(views[Number(location.pathname.slice(1))])
`
async function run() {
  const bundle = await build({
    stdin: { contents: app, resolveDir: process.cwd(), loader: 'tsx' },
    bundle: true,
    write: false,
    jsx: 'automatic',
    tsconfig: 'tsconfig.json',
    outdir: 'out',
    loader: { '.css': 'local-css' },
    define: { 'process.env.NODE_ENV': '"production"' },
    plugins: [
      {
        name: 'links',
        setup(b) {
          b.onResolve({ filter: /AppLink$|^next\/link$/ }, () => ({ path: 'links', namespace: 'mock' }))
          b.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({ contents: "export default 'a'" }))
        },
      },
    ],
  })
  const browser = await chromium.launch({ channel: process.env.MOBOCOM_BROWSER_CHANNEL || undefined })
  try {
    const page = await browser.newPage({ locale: 'fa-IR', reducedMotion: 'reduce' })
    const failures = []
    page.on('pageerror', (e) => failures.push(e.message))
    const css = bundle.outputFiles.find((file) => file.path.endsWith('css')).text
    await page.route('**/*', (route) => {
      const req = route.request(),
        url = new URL(req.url())
      if (req.resourceType() === 'document')
        return route.fulfill({
          contentType: 'text/html',
          body:
            '<!doctype html><html dir="rtl" lang="fa"><meta charset="utf-8"><title>موبوکام</title><style>@font-face{font-family:V;src:url(/Regular.ttf)}@font-face{font-family:V;src:url(/Bold.ttf);font-weight:600 900}html{font:16px V;--sds-color-text-default-default:#162336;--sds-color-border-default-default:#dbe1ea;--sds-color-background-default-default:#fff;--primary:#215abe}*{box-sizing:border-box}body{margin:0;padding:14px;background:#f4f7fb}main{max-width:1080px;margin:auto}' +
            css +
            '</style><main></main></html>',
        })
      if (['/Regular.ttf', '/Bold.ttf'].includes(url.pathname))
        return route.fulfill({ path: 'public/fonts/Vazirmatn-' + url.pathname.slice(1) })
      if (
        url.pathname === '/api/admin/content-translations/batch' &&
        req.method() === 'GET' &&
        url.searchParams.get('view') === 'coverage'
      ) {
        const first = url.searchParams.get('after') === '0'
        return route.fulfill({
          json: {
            total: 2,
            nextAfter: first ? 20 : null,
            counts: [{ code: 'en', live: first ? 1 : 2, missing: first ? 1 : 0, unpublished: 0, incomplete: 0 }],
          },
        })
      }
      failures.push(req.method() + ' ' + url.pathname)
      return route.abort()
    })
    const btn = (name) => page.getByRole('button', { name, exact: true })
    const text = (value) => page.getByText(value, { exact: true })
    for (let i = 0; i < 10; i++) {
      await page.goto('https://fixture.invalid/' + i)
      await page.addScriptTag({ content: bundle.outputFiles.find((file) => file.path.endsWith('.js')).text })
      await page.locator('main > *').first().waitFor()
      if (await page.locator('summary').count()) await page.locator('summary').first().click()
      if (i === 0) {
        await btn('گزارش فقط فوری‌ها').click()
        await expect(page.getByRole('textbox')).not.toHaveValue(/بررسی موجودی/)
        await expect(page.getByRole('textbox')).toHaveValue(/بررسی سفارش/)
      }
      if (i === 1) {
        await btn('۶ ساعت بعد').click()
        await expect(text('۱ از ۲')).toBeVisible()
      }
      if (i === 2) {
        await page.getByRole('textbox').fill('۲۰٬۰۰۰')
        await expect(text('۹۶ امتیاز')).toBeVisible()
      }
      if (i === 3) {
        await btn('بررسی از ابتدا').click()
        await expect(page.getByText(/۷۵٪/)).toBeVisible()
      }
      if (i === 4) {
        await expect(text('۳۰٪')).toBeVisible()
        await expect(text('۵۰٪')).toBeVisible()
        await expect(text('—')).toBeVisible()
      }
      if (i === 5) {
        await btn('علاقه‌مندی‌ها').click()
        await expect(text('مورد دوم')).toHaveCount(0)
        await btn('پنهان کردن تا بارگذاری بعدی مورد اول').click()
        await btn('بازگردانی پنهان‌شده‌ها').click()
        await expect(text('مورد اول')).toBeVisible()
      }
      if (i === 6) {
        await page.getByRole('combobox').selectOption('post')
        await page.getByRole('spinbutton').fill('22')
        await expect(text('ویژه')).toBeVisible()
        await expect(text('پیش‌نویس')).toHaveCount(0)
      }
      if (i === 7) {
        const download = page.waitForEvent('download')
        await btn('دریافت تقویم ICS').click()
        const body = fs.readFileSync(await (await download).path(), 'utf8')
        const lines = body.split('\r\n')
        assert.ok(lines.every((line) => Buffer.byteLength(line) <= 75))
        assert.equal(lines.filter((line) => line === 'BEGIN:VEVENT').length, 1)
        assert.ok(lines.includes('TRIGGER:-P3D') && !body.includes('past') && !body.includes('�'))
      }
      if (i === 8) {
        await expect(text('ورودی ناقص')).toHaveCount(2)
        await page.getByRole('spinbutton').fill('300')
        await expect(page.getByText(/احتمال هم‌پوشانی/)).toBeVisible()
        await expect(text('مطابق')).toHaveCount(2)
      }
      if (i === 9) {
        await btn('فقط تکراری‌ها').click()
        await expect(text('Post.find')).toHaveCount(0)
        await expect(text('۱۵۰ میلی‌ثانیه')).toBeVisible()
      }
      await page.evaluate(() => document.fonts.ready)
      await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') })
      for (const width of [1280, 390, 320]) {
        await page.setViewportSize({ width, height: 850 })
        const overflow = await page.evaluate(() => document.body.scrollWidth - innerWidth)
        if (overflow) failures.push([i, width, overflow])
        if (width === 390) {
          const violations = await page.evaluate(async () =>
            (await axe.run(document.querySelector('main'))).violations.map((v) => [
              v.id,
              v.nodes[0].html.slice(0, 140),
            ]),
          )
          if (violations.length) failures.push([i, violations])
          if (process.env.MOBOCOM_GROWTH_SCREENSHOTS)
            await page.screenshot({ path: 'var/growth/view-' + i + '.png' })
        }
      }
      console.log('checked', i + 1)
    }
    assert.deepEqual(failures, [])
  } finally {
    await browser.close()
  }
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
