// Optional local component checks. Uses esbuild from local browser tooling and project Playwright.
const { chromium, expect } = require('@playwright/test')
const { build } = require('esbuild')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const app = `
import {createRoot} from 'react-dom/client'
import {useState} from 'react'
import {LocaleProvider} from './src/i18n/LocaleProvider'
import HostingOperations from './src/app/admin/hosting/operations/page'
import {PrizeEditor,PrizeShop} from './src/components/store/PrizeShop'
import CatalogEditor from './src/components/admin/CatalogEditor'
import Observation from './src/app/admin/hosting/operations/Observation'
import Brief from './src/app/admin/ai/management/DailyBrief'
import Plan from './src/app/admin/store/marketing/RecoveryPlan'
import CalendarPlan from './src/components/admin/analytics/DemandCalendar'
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
import ProductMargin from './src/app/admin/store/reports/ProductMargin'
import CapacityPlanner from './src/components/pay/admin/CapacityPlanner'
function Sales(){
  const [filter,setFilter]=useState({query:'',currency:'',page:1,sort:'orders'})
  return <ProductMargin filter={filter} setFilter={setFilter} csv="/export" report={{bySku:filter.bySku,page:1,rows:[
    {productId:7,name:'کالا',sku:'SKU-17',variantId:17,orders:1,currency:'IRR',net:'13000',unknownGoods:1,unknownShipping:1,contribution:null}
  ]}}/>
}
function EditRewards(){
  const [items,change]=useState([])
  return <PrizeEditor items={items} onChange={change}/>
}
function PrizeFixture(){
  return <PrizeShop memberId={42} membership={true} onRefresh={async()=>{}} items={[{name:'کارت طلایی',id:'gold-2026',stock:10,points:200,toman:50000,days:365,remaining:1,purchases:1,earned:2}]} balance={250}/>
}
const views=[
  <Brief checkedAt={stamp()} sections={[{id:'store',label:'فروشگاه',state:'attention',href:'/admin/store', signals:[
    {id:'orders',tone:'urgent',label:'معوق',count:4,recommendation:'بررسی سفارش'},
    {id:'other',tone:'attention',label:'موجودی',count:18,recommendation:'بررسی موجودی'}]}]}/>,
  <Plan settings={{enabled:true,steps:[{afterHours:6}],maxAgeDays:2}} carts={[{id:7,items:2,reminders:0,updatedAt:stamp(-2),user:{}},{id:9,items:1,reminders:0,updatedAt:stamp(-7),user:null}]}/>,
  <Goals balance={90} multiplier={1.5} toNext={4} rules={{earnPoints:2,earnStepToman:10000,minRedeem:100}}/>,
  <Coverage kind="posts" locale="en" query=""/>,
  <Sms sources={[[2,1],[8,2],[0,0]].map(([deposits,confirmed],id)=>({type:'SMS',id:String(id),ready:true,label:'منبع',notices:deposits+1,rejected:1,affected:0,insights:{deposits,confirmed,autoEnabled:true,accountId:id}}))}/>,
  <Shelf fa entries={[{key:'a',title:'مورد اول',kind:'favorite',node:<a href="/a">مورد اول</a>},{key:'b',title:'مورد دوم',kind:'follow',node:<a href="/b">مورد دوم</a>}]}/>,
  <Probe fa postCategories={[]} productCategories={[]} templates={[{id:'a',type:'surface',surface:'movie',name:'فیلم ویژه',status:'published',conditions:[{mode:'include',target:'entry:4'}]},
    {id:'b',type:'surface',surface:'game',name:'بازی ویژه',status:'published',conditions:[{mode:'include',target:'entry:4'}]},
    {id:'c',type:'archive',name:'آرشیو فروش',status:'published',conditions:[{mode:'include',target:'shop'}]},
    {id:'s',type:'page',name:'صفحهٔ نمونه',status:'published',placement:{kind:'section',slug:'special'},conditions:[]},...['all','post-id:22','post-id:22'].map((target,i)=>({id:String(i),type:'header',status:i===2?'draft':'published',conditions:[{mode:'include',target}],name:['عمومی','ویژه','پیش‌نویس'][i]}))]}/>,
  <Calendar rows={[{id:42,label:'ابر'.repeat(70)+String.fromCharCode(13,10)+'BEGIN:VEVENT',dueAt:stamp(240)},{id:3,label:'past',dueAt:stamp(-48)}]}/>,
  <Lab triggers={TRIGGERS} actions={ACTIONS} rules={[1,2,3].map(id=>({id,enabled:id!==3,name:'قانون '+id,trigger:'order.paid',conditions:[{field:'amount',op:'gte',value:'300'}],logic:'all',actions:[{type:'notify_user'}]}))}/>,
  <Health runtime={{errors:[{event:'timeout'}],slowQueries:[{model:'Page',action:'find',ms:70},{model:'Page',action:'find',ms:80},{model:'Post',action:'find',ms:50}]}}/>,
  <PrizeFixture/>,
  <CatalogEditor enabled={['en','ar']} initialLocale="en"/>,
  <Observation id="fixture" version={1}/>,<HostingOperations/>,<EditRewards/>,<CalendarPlan rows={[{value:'مجله',count:3},{value:'پیشنهاد',count:5}]}/>,
  <Sales/>, <CapacityPlanner pools={[{principalRial:'700000',remaining:53}]}/>,
  <PrizeFixture/>
]
const view = Number(location.pathname.slice(1))
createRoot(document.querySelector('main')).render(<LocaleProvider locale={view === 18 ? 'en' : 'fa'}>{views[view]}</LocaleProvider>)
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
          b.onResolve({ filter: /^\.\.\/shared$|AttentionDesk$/ }, args=>args.importer.includes('hosting')?{path:'hosting',namespace:'shell'}:null)
          b.onLoad({filter:/.*/,namespace:'shell'},()=>({contents:"export const HostingShell='section';export default function Empty(){return null}"}))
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
    const prizeRequests = []
    page.on('pageerror', (e) => failures.push(e.message))
    const css = bundle.outputFiles.find((file) => file.path.endsWith('css')).text
    await page.route('**/*', (route) => {
      const req = route.request(),
        url = new URL(req.url())
      const english = url.pathname === '/18'
      if (req.resourceType() === 'document')
        return route.fulfill({
          contentType: 'text/html',
          body:
            '<!doctype html><html ' + (english ? 'dir="ltr" lang="en"' : 'dir="rtl" lang="fa"') +
            '><meta charset="utf-8"><title>MoboCom</title><style>@font-face{font-family:V;src:url(/Regular.ttf)}@font-face{font-family:V;src:url(/Bold.ttf);font-weight:600 900}html{font:16px V;--sds-color-text-default-default:#162336;--sds-color-border-default-default:#dbe1ea;--sds-color-background-default-default:#fff;--primary:#215abe}*{box-sizing:border-box}body{margin:0;padding:14px;background:#f4f7fb}main{max-width:1080px;margin:auto}' +
            (url.pathname === '/16' ? fs.readFileSync('src/app/store-admin.css','utf8') : '') +
            (english || url.pathname === '/10' ? fs.readFileSync('src/app/store-marketing.css', 'utf8') : '') + css +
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
      if(url.pathname==='/api/account/library/shelf' && req.method()==='PUT' && req.postDataJSON().kind==='favorite') return route.fulfill({json:{kind:'favorite'}})
      if (url.pathname === '/api/store/club' && req.method() === 'POST' && req.postDataJSON().op === 'prize') {
        prizeRequests.push(req.postDataJSON())
        return route.fulfill({ json: { issued: prizeRequests.length === 1 } })
      }
      if(url.pathname==='/api/admin/content-translations/catalog'){
        const {action}=req.postDataJSON()
        return route.fulfill({json:action==='generate'?{title:'Title',summary:'Translated'}:{terms:'',items:[{id:2,source:'محصول',original:'نمونه',version:0,title:'',summary:'',body:''},{id:3,source:'آرشیو',original:'تغییر',version:2,published:true,stale:true,live:'',title:'old',summary:'description',body:''},{id:4,source:'نسخه',original:'اصلی',version:3,published:true,current:true,live:'/en/catalog/product/4',title:'current',summary:'summary',body:''}]}})
      }
      if(url.pathname==='/api/admin/hosting/operations' && req.method()==='GET')return route.fulfill({json:{operations:[],domainTasks:[],services:[
        {id:1,label:'Server',hostname:'test.invalid',provider:{driver:'HETZNER_CLOUD'},product:{providerPlan:'small'}},
        {id:2,label:'Panel',hostname:'panel.invalid',provider:{driver:'CPANEL'},product:{providerPlan:'pro'}}]}})
      if(url.pathname==='/api/admin/hosting/operations')return route.fulfill({json:{reading:{status:'running',automaticBackup:true},observedAt:new Date().toISOString()}})
      failures.push(req.method() + ' ' + url.pathname)
      return route.abort()
    })
    const btn = (name) => page.getByRole('button', { name, exact: true })
    const text = (value) => page.getByText(value, { exact: true })
    const views = process.argv.includes('--club-locale') ? [10, 18] : Array.from({ length: 19 }, (_, i) => i)
    for (const i of views) {
      prizeRequests.length = 0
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
        await btn('ذخیرهٔ فیلتر برای همهٔ دستگاه‌ها').click()
        await expect(page.getByText('انتخاب شما در همهٔ دستگاه‌ها ذخیره شد.')).toBeVisible()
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
        const route=page.getByRole('combobox',{name:'صفحه',exact:true})
        await route.selectOption('surface')
        await page.getByLabel('محل نمایش').selectOption('movie')
        await page.getByRole('spinbutton').fill('4')
        await expect(text('فیلم ویژه')).toBeVisible()
        await expect(text('بازی ویژه')).toHaveCount(0)
        await route.selectOption('archive')
        await page.getByLabel('نوع آرشیو').selectOption('products')
        await expect(text('آرشیو فروش')).toBeVisible()
        await route.selectOption('section')
        await page.getByLabel('نامک بخش').fill('special')
        await expect(text('صفحهٔ نمونه')).toBeVisible()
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
      if(i===10){
        await btn('دریافت با ۲۰۰ امتیاز').click()
        await btn('تأیید کسر ۲۰۰ امتیاز').click()
        await expect(page.getByRole('status')).toContainText('آماده است')
      }
      if(i===11){
        await btn('بارگذاری').click()
        await page.getByLabel('محتوای عمومی',{exact:false}).selectOption('2')
        await btn('پیشنهاد ترجمهٔ رایگان عنوان و خلاصه').click()
        await expect(page.getByRole('textbox',{name:'خلاصه',exact:true})).toHaveValue('Translated')
        await expect(btn('بازبینی کردم، منتشر شود')).toBeDisabled()
        const catalog = page.getByLabel('محتوای عمومی',{exact:false})
        await catalog.selectOption('3')
        await expect(btn('لغو انتشار')).toBeEnabled()
        await expect(page.getByRole('link',{name:'نسخهٔ منتشرشده'})).toHaveCount(0)
        await catalog.selectOption('4')
        await expect(btn('بازبینی کردم، منتشر شود')).toBeDisabled()
        await expect(page.getByRole('link',{name:'نسخهٔ منتشرشده'})).toBeVisible()
      }
      if(i===12){
        await btn('استعلام وضعیت از ارائه‌دهنده').click()
        await expect(text('running')).toBeVisible()
      }
      if(i===13){
        const service=page.getByRole('combobox',{name:'سرویس',exact:true})
        const command=page.getByRole('combobox',{name:'عملیات',exact:true})
        await service.selectOption('1')
        await command.selectOption('ENABLE_BACKUP')
        await expect(btn('ثبت عملیات')).toBeDisabled()
        await page.getByRole('checkbox').check()
        await expect(btn('ثبت عملیات')).toBeDisabled()
        await page.getByRole('textbox').fill('test.invalid')
        await expect(btn('ثبت عملیات')).toBeEnabled()
        await service.selectOption('2')
        await expect(command.locator('option[value="ENABLE_BACKUP"]')).toHaveCount(0)
        await command.selectOption('SYNC_PLAN')
        await expect(page.getByRole('checkbox')).not.toBeChecked()
        await expect(btn('ثبت عملیات')).toBeDisabled()
      }
      if(i===14){
        await btn('افزودن جایزه').click()
        await expect(page.getByRole('spinbutton')).toHaveCount(4)
        await btn('حذف جایزه').click()
        await expect(page.getByRole('spinbutton')).toHaveCount(0)
      }
      if(i===15){
        await expect(page.getByRole('link',{name:'دریافت تقویم'})).toHaveAttribute('download','mobocom-editorial.ics')
        await expect(page.getByRole('listitem')).toHaveCount(2)
      }
      if(i===16){
        await expect(text('SKU-17')).toHaveCount(0)
        await page.getByLabel('گروه‌بندی').selectOption('sku')
        await btn('اعمال فیلتر کالا').click()
        await expect(text('SKU-17')).toBeVisible()
      }
      if(i===17){
        await expect(text('برآورد زمان باقی‌مانده تا تکمیل ظرفیت')).toBeVisible()
        await page.getByRole('combobox').selectOption('700000')
        const input=page.getByRole('textbox')
        await input.fill('۰')
        await expect(page.getByRole('status')).toHaveText('عدد صحیح مثبت وارد کنید.')
        await input.fill('۱۰')
        await expect(page.getByRole('status')).toContainText('۵ روز کامل و ۳ رزرو اضافه')
      }
      if (i === 18) {
        const shop = page.getByRole('region', { name: 'Prize shop' })
        await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
        await expect(shop.getByRole('heading', { name: 'کارت طلایی' })).toHaveAttribute('dir', 'auto')
        await expect(shop.getByText('50,000 toman', { exact: true })).toBeVisible()
        await expect(shop.getByRole('link', { name: 'My gift cards' })).toHaveAttribute('href', '/dashboard/gift-cards')
        await btn('Claim for 200 points').press('Enter')
        await expect(btn('Cancel')).toBeVisible()
        await btn('Confirm use of 200 points').press('Enter')
        await expect(shop.getByRole('status')).toContainText('Your gift card is ready.')
        await expect(shop.locator('.lc-prize-confirmation')).toHaveCSS('animation-name', 'none')
        await expect(shop.getByRole('link', { name: 'View gift card' })).toHaveAttribute('href', '/dashboard/gift-cards')
        await btn('Claim for 200 points').click()
        await btn('Confirm use of 200 points').click()
        await expect(shop.getByRole('status')).toHaveText('You have already claimed this prize.')
        await expect(shop.getByRole('link', { name: 'View gift card' })).toHaveCount(0)
        for (const request of prizeRequests) {
          assert.deepEqual(request, { op: 'prize', memberId: 42, id: 'gold-2026', points: 200, toman: 50000, days: 365 })
        }
        assert.equal(prizeRequests.length, 2)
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
