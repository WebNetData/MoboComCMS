import { db } from '@/platform/database/prisma'
import { acquireLease, readJsonSetting, writeJsonSetting } from '@/modules/settings/server'
import { editionAuditSampleSize, editionAuditSections, scheduledMarkupSections, validMarkupPath, type ScheduledMarkupHistory, type ScheduledMarkupLanguage, type ScheduledMarkupReport } from '@/modules/seo/domain/edition-audit'
import { checkEditionMarkupRange } from '@/modules/seo/domain/edition-markup'
import { isTranslationLocale, translatedLocales } from '@/modules/content/domain/publication-locales'
import { getSeoConfig } from './config'
import { scheduledEditionSamples, type ScheduledEditionProgress } from './edition-audit'
import { publicProbePath, readPublicSeoDocument } from './public-probe'
import { publicCloudCanonicalUrls } from '@/modules/site/server/cloud-urls'

const reportKey = 'seo.markup.report.v1'
const dayMs = 86_400_000

function displayReport(report: Record<string, unknown> | undefined): ScheduledMarkupReport | null {
  if (!report || typeof report.startedAt !== 'string' || !Number.isFinite(Date.parse(report.startedAt)) || !Array.isArray(report.rows)) return null
  const rows: ScheduledMarkupReport['rows'] = []
  for (const row of report.rows.slice(0, editionAuditSampleSize)) {
    const section = scheduledMarkupSections.find(kind => kind === row?.section)
    if (section && typeof row.path === 'string' && validMarkupPath(row.path, section)
      && Number.isSafeInteger(row.issues) && row.issues >= 0) rows.push({ section, path: row.path, issues: row.issues })
  }
  return { startedAt: report.startedAt, translatedLocale: isTranslationLocale(report.translatedLocale) ? report.translatedLocale : null, rows }
}

export async function latestScheduledMarkup(): Promise<ScheduledMarkupReport | null> {
  return displayReport(await readJsonSetting(reportKey, db))
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

const reportLanguages = ['fa', ...translatedLocales] as const

function saveReportByLanguage(history: ScheduledMarkupHistory, report: ScheduledMarkupReport) {
  const locale = report.translatedLocale
  const localized = (row: ScheduledMarkupReport['rows'][number]) => Boolean(locale && (row.path === `/${locale}` || row.path.startsWith(`/${locale}/`)))
  const original = report.rows.filter(row => !localized(row))
  const translated = report.rows.filter(localized)
  const save = (language: ScheduledMarkupLanguage, rows: ScheduledMarkupReport['rows']) => {
    const previous = history[language]
    if (!previous || Date.parse(previous.startedAt) < Date.parse(report.startedAt)) {
      history[language] = { startedAt: report.startedAt, translatedLocale: language === 'fa' ? null : language, rows }
    }
  }
  save('fa', original)
  if (locale) save(locale, translated)
  return history
}

function readReportHistory(stored: Record<string, unknown> | undefined, latest: ScheduledMarkupReport | null) {
  const history: ScheduledMarkupHistory = {}
  const saved = record(stored?.byLanguage)
  for (const language of reportLanguages) {
    const report = displayReport(record(saved[language]))
    if (report?.translatedLocale === (language === 'fa' ? null : language)) history[language] = report
  }
  return latest ? saveReportByLanguage(history, latest) : history
}

export async function scheduledMarkupOverview() {
  const stored = await readJsonSetting(reportKey, db)
  const scheduledMarkup = displayReport(stored)
  return { scheduledMarkup, scheduledMarkupHistory: readReportHistory(stored, scheduledMarkup) }
}

function readProgress(value: unknown): ScheduledEditionProgress {
  const stored = record(value)
  const original = record(stored.originals)
  const originalIds = record(stored.originalIds)
  const translated = record(stored.translations)
  const nativeCursors: NonNullable<ScheduledEditionProgress['originalIds']> = {}
  const redirectRounds: NonNullable<ScheduledEditionProgress['redirectRounds']> = {}
  const progress: ScheduledEditionProgress = { originals: {}, originalIds: nativeCursors, translations: {}, redirectRounds }
  const validCursor = (id: unknown): id is number => typeof id === 'number' && Number.isInteger(id) && id > 0 && id <= 2_147_483_647
  if (validCursor(stored.originalCelebrityId)) progress.originalCelebrityId = stored.originalCelebrityId
  for (const section of scheduledMarkupSections) {
    const path = original[section]
    if (typeof path === 'string' && publicProbePath(path)) progress.originals[section] = path
  }
  for (const section of scheduledMarkupSections) {
    const id = originalIds[section]
    if (validCursor(id)) nativeCursors[section] = id
  }
  for (const locale of translatedLocales) {
    const rounds = record(record(stored.redirectRounds)[locale])
    for (const section of ['page', 'post'] as const) {
      const round = rounds[section]
      if (validCursor(round)) redirectRounds[locale] = { ...redirectRounds[locale], [section]: round }
    }
    if (!Object.hasOwn(translated, locale)) continue
    const cursor = record(translated[locale])
    const sections: NonNullable<ScheduledEditionProgress['translations'][typeof locale]> = {}
    for (const section of editionAuditSections) {
      const id = cursor[section]
      if (validCursor(id)) sections[section] = id
    }
    progress.translations[locale] = sections
  }
  return progress
}

/** One rotating sample per section and edition family, using anonymous reads of this app. */
export async function runScheduledMarkup(now = new Date()): Promise<ScheduledMarkupReport | null> {
  if (!(await getSeoConfig()).scheduledMarkupCheck) return null
  const startedAt = now.toISOString()
  const day = Math.floor(now.getTime() / dayMs)
  const alreadyRan = (report: ScheduledMarkupReport | null) => report && Math.floor(Date.parse(report.startedAt) / dayMs) >= day
  if (alreadyRan(await latestScheduledMarkup())) return null
  if (!await acquireLease('seo.markup.report', 4 * 60_000)) return null

  const stored = await readJsonSetting(reportKey, db)
  const previous = displayReport(stored)
  if (alreadyRan(previous)) return null
  const deadline = AbortSignal.timeout(90_000)
  const progress = readProgress(stored?.progress)
  const [inventory, cloudUrls] = await Promise.all([
    scheduledEditionSamples(previous?.translatedLocale ?? null, progress), publicCloudCanonicalUrls(),
  ])
  const publicOrigin = new URL(inventory.publicOrigin)
  const samples = inventory.samples.filter(sample => publicProbePath(sample.path))
  const sampleSections = new Map<string, (typeof samples)[number]['section']>()
  for (const sample of samples) {
    if (!sampleSections.has(sample.path)) sampleSections.set(sample.path, sample.section)
  }
  const results = await checkEditionMarkupRange(samples, publicOrigin.origin, deadline, {
    read: (path, init) => readPublicSeoDocument(path, publicOrigin, init),
  })
  const rows = results.flatMap(({ path, findings }) => {
    const section = sampleSections.get(path)
    return section ? [{ section, path, issues: findings.length }] : []
  })
  // The target HTML was inspected above. Never follow an untrusted Location header.
  for (const { path, canonical, section } of inventory.redirects) {
    if (!publicProbePath(path) || !sampleSections.has(canonical)) continue
    let matches = false
    try {
      const response = await readPublicSeoDocument(path, publicOrigin, { signal: deadline })
      await response.body?.cancel()
      const location = response.headers.get('location')
      matches = response.status === 308 && !!location &&
        new URL(location, new URL(path, publicOrigin)).href === new URL(canonical, publicOrigin).href
    } catch { deadline.throwIfAborted() }
    rows.push({ path, section, issues: matches ? 0 : 1 })
  }
  const cloudEntries = [...cloudUrls]
  const previousCloud = progress.originals['cloud-entry']
  const cloud = cloudEntries[cloudEntries.findIndex(([path]) => path === previousCloud) + 1] ?? cloudEntries[0]
  if (cloud) {
    const [key, url] = cloud
    const canonical = new URL(url)
    const path = canonical.pathname
    const checked = await checkEditionMarkupRange([{ path, section: 'cloud-entry', title: '', alternatePaths: {} }], canonical.origin, deadline, {
      read: (path, init) => readPublicSeoDocument(path, canonical, init),
    })
    rows.push({ path, section: 'cloud-entry', issues: checked[0].findings.length })
    inventory.progress.originals['cloud-entry'] = key
  }
  const report = { startedAt, translatedLocale: inventory.locale, rows }
  if (!(await getSeoConfig()).scheduledMarkupCheck) return null
  deadline.throwIfAborted()
  const byLanguage = saveReportByLanguage(readReportHistory(stored, previous), report)
  await writeJsonSetting(reportKey, { ...report, byLanguage, progress: inventory.progress })
  return report
}
