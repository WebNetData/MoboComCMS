import type { NextRequest } from 'next/server'
import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { adminGuard } from '@/modules/identity/server/admin-guard'
import { requirePerm } from '@/modules/identity/server/access'
import { auditAdminStrict } from '@/platform/audit/server'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { JsonBodyError, readJsonObject } from '@/platform/http/read-json'
import { activePublicationLocales, siteEditions } from '@/modules/content/server/translations/editions'
import { isTranslationLocale } from '@/i18n/publication-languages'
import { FormsError, parseForm } from '@/modules/forms/domain/forms'
import { confirmationTemplateMatches } from '@/modules/forms/domain/advanced'
import { validationTemplateMatches } from '@/modules/forms/domain/validation-copy'
import { formTranslationPrefix, type CopyEntry, type FormCopy } from '@/modules/forms/domain/localization'
import { currentFormTranslationSnapshot, formTranslationSnapshot, formTranslationSource, lockFormTranslation, readFormTranslation, readFormTranslationScope, reusableFormTranslation, saveFormTranslation } from '@/modules/forms/server/localization'
import { generateFormDraft } from '@/modules/forms/server/localization-generation'
import { formTranslationCoverage } from '@/modules/forms/server/localization-sitemap'

const permission = 'cms.pages'
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
const failure = (error: unknown) => {
  if (error instanceof FormsError || error instanceof JsonBodyError) return reply({ error: error.message }, error.status)
  throw error
}
const idOf = (req: NextRequest) => {
  const id = Number(req.nextUrl.searchParams.get('form'))
  if (!Number.isInteger(id) || id < 1 || id > 2_147_483_647) throw new FormsError('فرم معتبر نیست', 422)
  return id
}

function draftValues(input: unknown, entries: CopyEntry[]): FormCopy {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new FormsError('متن ترجمه معتبر نیست', 422)
  const indexed = new Map(entries.map(entry => [entry.key, entry]))
  const result: FormCopy = {}
  for (const [key, value] of Object.entries(input)) {
    const entry = indexed.get(key)
    if (!entry || typeof value !== 'string' || value.length > entry.limit || /[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(value)) {
      throw new FormsError('یکی از متن‌های ترجمه معتبر نیست', 422)
    }
    const text = value.trim()
    if (!text) continue
    const valid = entry.validation ? validationTemplateMatches(entry.source, text)
      : !(entry.manualOnly || key === 'success') || confirmationTemplateMatches(entry.source, text)
    if (!valid) {
      throw new FormsError('برچسب‌های جایگزینی پیام فرم را در ترجمه حفظ کنید.', 422)
    }
    result[key] = text
  }
  return result
}

export async function GET(req: NextRequest) {
  const guard = await adminGuard(req, 'forms', [permission])
  if ('response' in guard) return guard.response
  try {
    if (req.nextUrl.searchParams.get('view') === 'coverage') {
      const after = Number(req.nextUrl.searchParams.get('after') ?? '0')
      if (!Number.isSafeInteger(after) || after < 0 || after > 2_147_483_647) return reply({ error: 'موقعیت گزارش معتبر نیست' }, 400)
      if (!(await rateLimitStrict('form-translation-coverage:' + guard.admin.id, 120, 60_000)).ok) {
        return reply({ error: 'کمی صبر کنید و بررسی را ادامه دهید.' }, 429)
      }
      const { codes } = await siteEditions()
      if (!codes.length) return reply({ error: 'هیچ زبان فعالی برای بررسی وجود ندارد.' }, 404)
      const scope = req.nextUrl.searchParams.get('scope')
      if (scope !== null && scope !== 'validation') return reply({ error: 'دامنهٔ گزارش معتبر نیست.' }, 400)
      return reply(await formTranslationCoverage(after, codes, scope === 'validation' ? 'validation' : 'forms'))
    }
    const id = idOf(req)
    const { codes } = await siteEditions()
    const requested = req.nextUrl.searchParams.get('locale')
    const locale = requested ?? codes[0] ?? null
    if (locale && (!isTranslationLocale(locale) || !codes.includes(locale))) return reply({ error: 'زبان فعال نیست' }, 422)
    const row = await db.siteForm.findUnique({ where: { id } })
    if (!row) return reply({ error: 'فرم پیدا نشد' }, 404)
    const form = parseForm(row)
    const current = locale ? await db.setting.findUnique({ where: { key: formTranslationPrefix(id) + locale } }) : null
    const scope = formTranslationSource(form)
    const state = readFormTranslation(current?.value)
    return reply({ codes, locale, ...scope, ...state, reusable: reusableFormTranslation(scope, state.draft ?? state.live),
      sourcePublished: form.published, machineEligible: form.published && !form.settings?.requireLogin })
  } catch (error) { return failure(error) }
}

export async function PUT(req: NextRequest) {
  const guard = await adminGuard(req, 'forms', [permission])
  if ('response' in guard) return guard.response
  const origin = req.headers.get('origin')
  if (!origin || !originIsThisSite(origin, req.headers.get('host') || req.nextUrl.host)) return reply({ error: 'مبدأ درخواست معتبر نیست' }, 403)
  if (!(await rateLimitStrict(`forms.translation:${guard.admin.id}`, 45, 60_000)).ok) return reply({ error: 'کمی بعد دوباره تلاش کنید' }, 429)
  try {
    const id = idOf(req)
    const input = await readJsonObject(req, 160_000)
    const { locale, version, operation, source } = input
    if (!isTranslationLocale(locale) || !(await siteEditions()).codes.includes(locale) ||
        typeof version !== 'number' || !Number.isSafeInteger(version) || version < 0 ||
        (operation !== 'draft' && operation !== 'publish' && operation !== 'withdraw' && operation !== 'generate')) {
      return reply({ error: 'درخواست ترجمه معتبر نیست' }, 422)
    }
    if (input.actorId !== guard.admin.id) return reply({ error: 'حساب مدیر تغییر کرده است' }, 409)
    const audit = (tx: Prisma.TransactionClient, version: number) =>
      auditAdminStrict({ req, actor: guard.admin, action: `forms.translation.${operation}`, targetType: 'form', targetId: id,
        metadata: { locale, version } }, tx)
    if (operation === 'generate') {
      if (!(await rateLimitStrict(`forms.translation.generate:${guard.admin.id}`, 6, 60_000)).ok) return reply({ error: 'کمی بعد دوباره تلاش کنید' }, 429)
      const state = await generateFormDraft({ id, locale, source, version }, {
        check: async reader => {
          const actor = await requirePerm(req, permission, reader)
          if (actor?.id !== guard.admin.id) throw new FormsError('دسترسی مجاز نیست', 403)
          if (!(await activePublicationLocales(reader)).includes(locale)) throw new FormsError('زبان انتشار غیرفعال شده است', 409)
          return actor
        },
        audit,
      }, req.signal)
      return reply({ ...state, reusable: state.draft?.values ?? {} })
    }
    const updated = await db.$transaction(async tx => {
      await lockFormTranslation(tx, id)
      if ((await requirePerm(req, permission, tx))?.id !== guard.admin.id) throw new FormsError('دسترسی مجاز نیست', 403)
      const scope = await readFormTranslationScope(tx, id, locale)
      const { form, state, entries } = scope
      if (state.version !== version || (operation !== 'withdraw' && source !== scope.source)) throw new FormsError('فرم یا ترجمه تغییر کرده است؛ دوباره بارگیری کنید', 409)
      const next = { ...state, version: state.version + 1 }
      if (operation === 'draft') next.draft = formTranslationSnapshot(scope, draftValues(input.values, entries))
      if (operation === 'publish') {
        const draft = state.draft
        if (!form.published || !draft || !currentFormTranslationSnapshot(draft, scope) || entries.some(entry => !draft.values[entry.key])) {
          throw new FormsError('فرم اصلی را منتشر و ترجمهٔ کامل را ذخیره کنید', 422)
        }
        const liveCopy = Object.fromEntries(entries.map(entry => [entry.key, draft.values[entry.key]]))
        next.live = { ...formTranslationSnapshot(scope, draftValues(liveCopy, entries)), publishedAt: new Date().toISOString() }
      }
      if (operation === 'withdraw') next.live = null
      await saveFormTranslation(tx, scope, next)
      await audit(tx, next.version)
      return { ...next, reusable: reusableFormTranslation(scope, next.draft ?? next.live) }
    })
    return reply(updated)
  } catch (error) { return failure(error) }
}
