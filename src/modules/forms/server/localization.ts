import { createHash } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { activePublicationLocales, siteEditions } from '@/modules/content/server/translations/editions'
import { applyFormCopy, formCopySource, formTranslationPrefix, localizedFormPath, type CopyEntry, type FormCopy } from '@/modules/forms/domain/localization'
import { CONTENT_TYPES, FormsError, parseForm, publicForm, validationSource, type FormConfirmation, type FormDefinition } from '@/modules/forms/domain/forms'
import { isTranslationLocale, type TranslationLocale } from '@/i18n/publication-languages'
import { confirmationTemplateMatches, formMergeTags } from '../domain/advanced'
import { validationKey, validationMessages, validationTemplateMatches } from '../domain/validation-copy'
import { assertFormsAvailable } from './availability'

type Snapshot = { source: string; values: FormCopy; publishedAt?: string; basis?: Record<string, string>; sourceVersion?: string }
export type FormTranslationState = { version: number; draft: Snapshot | null; live: Snapshot | null }
export const emptyFormTranslation: FormTranslationState = { version: 0, draft: null, live: null }

const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
export const formCopyHash = (form: FormDefinition) => digest(formCopySource(form))
const confirmationPrefix = 'confirmation.'
const confirmationKey = (confirmation: FormConfirmation) => confirmationPrefix + digest(confirmation)

export function formTranslationSource(form: FormDefinition) {
  const base = formCopySource(form)
  const hash = digest(base)
  const entries: CopyEntry[] = base.map(entry => entry.key === 'success' && formMergeTags(entry.source).length
    ? { ...entry, manualOnly: true } : entry)
  const keys = new Set<string>()
  for (const confirmation of form.settings?.confirmations ?? []) {
    if (!confirmation.message) continue
    const key = confirmationKey(confirmation)
    if (keys.has(key)) continue
    keys.add(key)
    entries.push({ key, source: confirmation.message, limit: 1000, manualOnly: true })
  }
  const validation: CopyEntry[] = validationMessages(form.fields.filter(field => !CONTENT_TYPES.includes(field.type)))
    .map(message => ({ key: validationKey(message), source: validationSource[message], limit: 300, validation: true }))
  return { hash, source: digest([hash, [...keys], validation]), entries: [...entries, ...validation] }
}

function copyEntryBasis(entry: CopyEntry) {
  return digest([entry.source, entry.limit, Boolean(entry.manualOnly), Boolean(entry.validation)])
}

export function formTranslationSnapshot(scope: Pick<ReturnType<typeof formTranslationSource>, 'hash' | 'source' | 'entries'>, values: FormCopy): Snapshot {
  return {
    source: scope.hash, sourceVersion: scope.source, values,
    basis: Object.fromEntries(scope.entries.filter(entry => values[entry.key]).map(entry => [entry.key, copyEntryBasis(entry)])),
  }
}

export function currentFormTranslationSnapshot(snapshot: Snapshot, scope: Pick<ReturnType<typeof formTranslationSource>, 'hash' | 'source'>) {
  return snapshot.source === scope.hash && (snapshot.sourceVersion === undefined || snapshot.sourceVersion === scope.source)
}

export function formDraftValues(input: unknown, entries: CopyEntry[]): FormCopy {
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

export function formPublicationSnapshot(scope: ReturnType<typeof formTranslationSource> & { form: FormDefinition }, draft: Snapshot | null) {
  if (!scope.form.published || !draft || !currentFormTranslationSnapshot(draft, scope) ||
      scope.entries.some(entry => !draft.values[entry.key])) {
    throw new FormsError('فرم اصلی را منتشر و ترجمهٔ کامل را ذخیره کنید', 422)
  }
  const liveCopy = Object.fromEntries(scope.entries.map(entry => [entry.key, draft.values[entry.key]]))
  return { ...formTranslationSnapshot(scope, formDraftValues(liveCopy, scope.entries)), publishedAt: new Date().toISOString() }
}

export function reusableFormTranslation(scope: ReturnType<typeof formTranslationSource>, snapshot: Snapshot | null): FormCopy {
  if (!snapshot) return {}
  const isCurrent = currentFormTranslationSnapshot(snapshot, scope)
  return Object.fromEntries(scope.entries.filter(entry => (
    snapshot.values[entry.key] && (isCurrent || snapshot.basis?.[entry.key] === copyEntryBasis(entry))
  )).map(entry => [entry.key, snapshot.values[entry.key]]))
}

export async function submittedFormCopy(form: FormDefinition, locale?: TranslationLocale) {
  if (!locale || !form.published || !form.id || !(await activePublicationLocales(db)).includes(locale)) return null
  const row = await db.setting.findUnique({ where: { key: formTranslationPrefix(form.id) + locale } })
  const live = readFormTranslation(row?.value).live
  return live?.source === formCopyHash(form) ? live.values : null
}

export function translatedConfirmation(copy: FormCopy | null, template: string, match?: FormConfirmation) {
  const text = copy?.[match ? confirmationKey(match) : 'success']
  return text && confirmationTemplateMatches(template, text) ? text : template
}

export function readFormTranslation(value: string | undefined): FormTranslationState {
  if (!value) return emptyFormTranslation
  try {
    const state = JSON.parse(value) as FormTranslationState
    return Number.isSafeInteger(state.version) && state.version > 0 ? state : emptyFormTranslation
  } catch {
    return emptyFormTranslation
  }
}

export async function readFormTranslationScope(reader: Prisma.TransactionClient, id: number, locale: TranslationLocale) {
  await assertFormsAvailable(reader)
  const row = await reader.siteForm.findUnique({ where: { id } })
  if (!row) throw new FormsError('فرم پیدا نشد', 404)
  const form = parseForm(row)
  const key = formTranslationPrefix(id) + locale
  const current = await reader.setting.findUnique({ where: { key } })
  return { form, key, current, state: readFormTranslation(current?.value), ...formTranslationSource(form) }
}

export async function lockFormTranslation(tx: Prisma.TransactionClient, id: number) {
  if (/^postgres(?:ql)?:/i.test(process.env.DATABASE_URL || '')) await tx.$queryRaw`SELECT id FROM "SiteForm" WHERE id=${id} FOR UPDATE`
}

export async function saveFormTranslation(tx: Prisma.TransactionClient, scope: { key: string; current: { value: string } | null }, next: FormTranslationState) {
  const { key, current } = scope
  const value = JSON.stringify(next)
  if (!current) {
    await tx.setting.create({ data: { key, value } })
    return
  }
  const claim = await tx.setting.updateMany({ where: { key, value: current.value }, data: { value } })
  if (!claim.count) throw new FormsError('ترجمه هم‌زمان تغییر کرده است', 409)
}

export async function formPublication(form: FormDefinition, locale: string | null) {
  const translations: Record<string, string> = {}
  const fallback = { form: publicForm(form), copy: null, translations }
  if (!form.published || !form.id) return fallback
  const { codes } = await siteEditions()
  if (!codes.length) return fallback
  const prefix = formTranslationPrefix(form.id)
  const rows = await db.setting.findMany({ where: { key: { in: codes.map(code => prefix + code) } }, select: { key: true, value: true } })
  const source = formCopyHash(form)
  let copy: FormCopy | null = null
  for (const row of rows) {
    const code = row.key.slice(prefix.length)
    const live = readFormTranslation(row.value).live
    if (!isTranslationLocale(code) || !live || live.source !== source) continue
    translations[code] = localizedFormPath(code, form.slug)
    if (code === locale) copy = Object.fromEntries(Object.entries(live.values).filter(([key]) => !key.startsWith(confirmationPrefix)))
  }
  return copy ? { ...applyFormCopy(form, copy), translations } : fallback
}

export function currentFormPath(locale: TranslationLocale | null, slug: string) {
  return locale ? localizedFormPath(locale, slug) : `/forms/${encodeURIComponent(slug)}`
}
