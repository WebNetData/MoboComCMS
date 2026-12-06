import type { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { requirePerm, requireUser } from '@/modules/identity/server/access'
import { updateSiteConfiguration, siteMenuRevision } from '@/modules/navigation/server/assistant-menu'
import { JsonSettingMutationError } from '@/modules/settings/server'
import { getSiteConfigFrom } from '@/modules/site/config/store'
import { defaultSite } from '@/modules/site/config/defaults'
import { themeSectionTargets } from '@/modules/site/config/types'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { JsonBodyError, readBoundedBody } from '@/platform/http/read-json'

const recoveryPath = '/admin/recovery'
const signIn = '/login?next=%2Fadmin%2Frecovery'
const switchAccount = `/api/auth/signout?callbackUrl=${encodeURIComponent(signIn)}`
const actionPath = '/api/admin/theme-recovery'
const revisionPattern = /^[a-f0-9]{64}$/
const headers = {
  'Cache-Control': 'private, no-store',
  'Content-Type': 'text/html; charset=utf-8',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
}

function document(content: string, status = 200) {
  return new Response(`<!doctype html>
<html lang="fa" dir="rtl" translate="no">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex,nofollow">
    <title>بازیابی ظاهر موبوکام</title>
    <link rel="stylesheet" href="/core/theme-recovery.css">
  </head>
  <body>
    <main>
      <header><span>موبوکام</span><h1>بازیابی ظاهر سایت</h1></header>
      ${content}
    </main>
  </body>
</html>`, { status, headers })
}

function notice(message: string, status: number) {
  return document(`<p role="alert">${message}</p><p><a href="${recoveryPath}">بازگشت به بازیابی</a></p>`, status)
}

function action(revision: string, scope: 'themes' | 'css', available: boolean) {
  const themes = scope === 'themes'
  return `<form method="post" action="${actionPath}">
    <h2>${themes ? 'قالب‌ها' : 'استایل سفارشی'}</h2>
    <p>${themes ? 'قالب اصلی موبوکام را فعال کنید و قالب بخش‌ها را به حالت ارث‌بری برگردانید.' : 'استایل سفارشی فعال سایت را پاک کنید. نسخهٔ قبلی در تاریخچهٔ استودیو می‌ماند.'}</p>
    <input type="hidden" name="revision" value="${revision}">
    <input type="hidden" name="scope" value="${scope}">
    ${available ? `<button type="submit">${themes ? 'بازگرداندن قالب‌های پیش‌فرض' : 'پاک کردن استایل سفارشی'}</button>`
      : `<p class="quiet">${themes ? 'قالب‌های پیش‌فرض فعال‌اند.' : 'استایل سفارشی فعالی وجود ندارد.'}</p>`}
  </form>`
}

export async function GET_themeRecovery(req: NextRequest) {
  try {
    if (!await requirePerm(req, 'settings.manage')) {
      if (await requireUser(req)) return document(`<p role="alert">برای بازیابی ظاهر، دسترسی مدیریت تنظیمات لازم است.</p>
        <p><a class="button" href="${switchAccount}">خروج و ورود با حساب مدیر</a></p>`, 403)
      return document(`<p>با حساب مدیر وارد شوید تا بتوانید ظاهر سایت را بازیابی کنید.</p>
        <p><a class="button" href="${signIn}">ورود به حساب مدیر</a></p>`)
    }

    const config = await getSiteConfigFrom(db, true)
    const revision = siteMenuRevision(config)
    const customTheme = config.themeId !== defaultSite.themeId || themeSectionTargets.some(target => Boolean(config.sectionThemes?.[target]))
    const customCss = Boolean(config.customCss)
    const restored = req.nextUrl.searchParams.get('result')
    return document(`
      ${restored === 'themes' && !customTheme ? '<p role="status">قالب‌های پیش‌فرض فعال شدند.</p>' : ''}
      ${restored === 'css' && !customCss ? '<p role="status">استایل سفارشی از ظاهر فعال سایت پاک شد.</p>' : ''}
      <div class="actions">
        ${action(revision, 'themes', customTheme)}
        ${action(revision, 'css', customCss)}
      </div>
      <footer><a href="/admin/studio?tab=themes">استودیوی سایت</a><a href="/admin/history?type=settings-site&amp;id=1">تاریخچهٔ تغییرات</a></footer>`)
  } catch {
    return notice('تنظیمات سایت در دسترس نیست یا به بررسی نیاز دارد.', 503)
  }
}

export async function POST_themeRecovery(req: NextRequest) {
  const origin = req.headers.get('origin')
  if (!origin || !originIsThisSite(origin, req.headers.get('host') || req.nextUrl.host)) {
    return notice('مبدأ درخواست بازیابی معتبر نیست.', 403)
  }
  try {
    if (!await requirePerm(req, 'settings.manage')) return notice('برای بازیابی ظاهر، دسترسی مدیریت تنظیمات لازم است.', 403)
    if (req.headers.get('content-type')?.split(';', 1)[0].trim() !== 'application/x-www-form-urlencoded') {
      return notice('فرم بازیابی معتبر نیست.', 415)
    }
    const form = new URLSearchParams((await readBoundedBody(req, 2048)).toString('utf8'))
    const revision = form.get('revision')
    const scope = form.get('scope')
    if (!revision || !revisionPattern.test(revision) || form.getAll('revision').length !== 1) return notice('برای بازیابی، نسخهٔ فعلی تنظیمات را دوباره باز کنید.', 428)
    if ((scope !== 'themes' && scope !== 'css') || form.getAll('scope').length !== 1) return notice('نوع بازیابی معتبر نیست.', 422)

    await updateSiteConfiguration(req, revision, current => {
      if (scope === 'themes') return { ...current, themeId: defaultSite.themeId, sectionThemes: {} }
      const { customCss: _removed, ...kept } = current
      return kept
    })
    return new Response(null, { status: 303, headers: { ...headers, Location: `${recoveryPath}?result=${scope}` } })
  } catch (error) {
    if (error instanceof JsonBodyError) return notice('فرم بازیابی معتبر نیست.', error.status)
    if (error instanceof JsonSettingMutationError) {
      if (error.message === 'forbidden') return notice('دسترسی مدیریت تنظیمات تغییر کرده است.', 403)
      return notice('تنظیمات تغییر کرده یا به بررسی نیاز دارد. صفحهٔ بازیابی را دوباره باز کنید.', 409)
    }
    return notice('بازیابی ثبت نشد. تنظیمات را دوباره بررسی کنید.', 503)
  }
}
