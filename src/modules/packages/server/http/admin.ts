import { NextRequest, NextResponse } from 'next/server'
import { err, ok } from '@/platform/http/response'
import { readJsonObject, JsonBodyError } from '@/platform/http/read-json'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { requirePerm } from '@/modules/identity/server/access'
import { getSiteConfig } from '@/modules/site/config/store'
import { PACKAGE_LIMITS, PackageError, isEditable, isSectionPaletteOverrides } from '@/modules/packages/domain/format'
import { themeSectionTargets } from '@/modules/site/config/types'
import {
  createSectionChild, deletePackage, deletePackageFile, exportPackage, fileText, installPackage, listPackages, loadPackage,
  restoreRevision, patchPackage, PackageAuthorityError, summarize, writePackageFile, previewPackageManifest, reviewPackageArchive,
  PackageEditConflict, packageFileToken, packageRevisionToken, isPackageEditToken,
  readPackageDraft, savePackageDraft, discardPackageDraft,
} from '@/modules/packages/server/store'
import { applyCodePackage, cancelCodeApply, applyStatus, importBuiltinSource, reviewCodePackage, inspectPackageBuildProof } from '@/modules/packages/server/code-apply'
import { approvePackageActivation, inspectPackageActivation, parsePackageActivation } from '@/modules/packages/server/code-apply/activation'
import { extensionCatalog } from '@/extensions/generated/catalog'
import { codeThemeCatalog } from '@/themes/generated/catalog'

// Admin API for uploaded packages. Every route needs settings.manage (the
// same permission as the Extension Manager) and every change is audited.

type Ctx = { params: Promise<{ id: string }> }
const PERMISSION = 'settings.manage'
const MAX_DRAFT_BODY_BYTES = PACKAGE_LIMITS.maxTextFileChars * 6 + 2048

async function guard(req: NextRequest) {
  return requirePerm(req, PERMISSION)
}
function failure(error: unknown, privateDraft = false) {
  if (error instanceof JsonBodyError) return err(error.message, error.status)
  if (error instanceof PackageAuthorityError) return err('forbidden', 403)
  if (error instanceof PackageEditConflict) return err(error.message, 409)
  if (error instanceof PackageError) return err(error.message, 400)
  if (privateDraft) console.error('[packages] private draft operation failed')
  else console.error('[packages]', error)
  return err('package operation failed', 500)
}

function privateNoStore(response: NextResponse) {
  response.headers.set('cache-control', 'private, no-store')
  return response
}

async function readUpload(req: NextRequest): Promise<Buffer> {
  const limit = PACKAGE_LIMITS.uploadBytes + 64 * 1024
  if (Number(req.headers.get('content-length')) > limit) throw new PackageError(`the file is larger than ${PACKAGE_LIMITS.uploadBytes / 1024 / 1024} MB`)
  const reader = req.body?.getReader()
  if (!reader) throw new PackageError('no file was sent')
  const chunks: Uint8Array[] = []
  let size = 0
  while (true) {
    const part = await reader.read()
    if (part.done) break
    size += part.value.byteLength
    if (size > limit) { await reader.cancel(); throw new PackageError(`the file is larger than ${PACKAGE_LIMITS.uploadBytes / 1024 / 1024} MB`) }
    chunks.push(part.value)
  }
  const form = await new Response(Buffer.concat(chunks), { headers: { 'content-type': req.headers.get('content-type') || '' } }).formData().catch(() => null)
  const file = form?.get('file')
  if (!file || typeof file === 'string' || !file.size) throw new PackageError('choose a .zip package to upload')
  return Buffer.from(await file.arrayBuffer())
}

/** Writing server code needs its own permission (Super Admin has it; grant it to other roles deliberately). */
const CODE_PERMISSION = 'extensions.code'

export async function listRoute(req: NextRequest) {
  const actor = await guard(req)
  if (!actor) return err('forbidden', 403)
  const builtins = [
    ...codeThemeCatalog.map(theme => ({ id: theme.id, kind: 'theme' as const, name: theme.name })),
    ...extensionCatalog.filter(item => item.kind === 'plugin').map(item => ({ id: item.id, kind: 'plugin' as const, name: item.name })),
  ]
  const owner = !!await requirePerm(req, CODE_PERMISSION)
  return ok({ packages: await listPackages(), limits: { uploadBytes: PACKAGE_LIMITS.uploadBytes }, code: { ...await applyStatus(), owner }, builtins })
}

export async function uploadRoute(req: NextRequest) {
  const actor = await guard(req)
  const preview = req.nextUrl.searchParams.get('preview') === '1'
  if (!actor) return privateNoStore(err('forbidden', 403))
  try {
    const context = { req, actor }
    if (preview) {
      if (!(await rateLimitStrict(`packages:preview:${actor.id}`, 6, 60_000)).ok) return privateNoStore(err('کمی بعد دوباره تلاش کنید', 429))
      const locale = req.nextUrl.searchParams.get('trialLocale')
      return privateNoStore(ok(await reviewPackageArchive(await readUpload(req), context, locale === 'fa' || locale === 'en' ? locale : undefined)))
    }
    const token = req.headers.get('x-package-preflight') ?? undefined
    if (token !== undefined && !/^[a-f0-9]{64}$/.test(token)) return err('invalid package review token')
    const { pkg, upgraded } = await installPackage(await readUpload(req), actor.email, context, undefined, token)
    return ok({ package: summarize(pkg, await getSiteConfig()), upgraded })
  } catch (error) { return preview ? privateNoStore(failure(error, true)) : failure(error) }
}

export async function sectionChildRoute(req: NextRequest, { params }: Ctx) {
  const actor = await guard(req)
  if (!actor) return privateNoStore(err('forbidden', 403))
  try {
    const body = await readJsonObject(req, 4096)
    const { id, name, parentId, overrides } = body
    const target = themeSectionTargets.find(value => value === body.target)
    if (!target || typeof id !== 'string' || typeof name !== 'string' || parentId !== (await params).id || typeof parentId !== 'string'
      || !isSectionPaletteOverrides(overrides)) return privateNoStore(err('جزئیات قالب فرزند معتبر نیست.'))
    const theme = await createSectionChild({ id, name: name.trim(), target, parentId, overrides }, { req, actor })
    return privateNoStore(ok({ theme, target }))
  } catch (error) { return privateNoStore(failure(error)) }
}

/** GET one package; `?file=path` also returns that file's text, `?revisions=1` the history. */
export async function getRoute(req: NextRequest, { params }: Ctx) {
  if (!await guard(req)) return err('forbidden', 403)
  const { id } = await params
  const pkg = await loadPackage(id)
  if (!pkg) return err('not found', 404)
  const path = req.nextUrl.searchParams.get('file')
  const compare = req.nextUrl.searchParams.get('compare')
  if (compare !== null) {
    if (!isPackageEditToken(compare)) return err('invalid revision token')
    const revision = pkg.revisions.find(item => item.path !== '*' && packageRevisionToken(id, item) === compare)
    if (!revision) return err('نسخهٔ تاریخچه در دسترس نیست؛ فهرست را تازه‌سازی کنید.', 409)
    if (pkg.manifest.design?.distribution === 'repository' || !isEditable(revision.path)) return err('این نسخه قابل مقایسه نیست.', 422)
    return ok({ comparison: { path: revision.path, previous: revision.content, current: fileText(pkg, revision.path) } })
  }
  const site = await getSiteConfig()
  return ok({
    package: summarize(pkg, site),
    ...(path ? { file: { path, content: isEditable(path) ? fileText(pkg, path) : null, token: packageFileToken(pkg, path) } } : {}),
    ...(req.nextUrl.searchParams.get('revisions') ? { revisions: pkg.revisions.map(revision => {
      const { content, ...rest } = revision
      const restorable = isEditable(revision.path) && pkg.manifest.design?.distribution !== 'repository'
      return { ...rest, restorable, bytes: content?.length ?? 0, token: packageRevisionToken(id, revision) }
    }) } : {}),
  })
}

/** PATCH { enabled } | { settings } | { activate: true } */
export async function patchRoute(req: NextRequest, { params }: Ctx) {
  const actor = await guard(req)
  if (!actor) return err('forbidden', 403)
  const { id } = await params
  const body = await req.json().catch(() => null)
  try {
    const changes = {
      ...(typeof body?.enabled === 'boolean' ? { enabled: body.enabled } : {}),
      ...(body?.settings && typeof body.settings === 'object' && !Array.isArray(body.settings) ? { settings: body.settings as Record<string, unknown> } : {}),
      ...(body?.activate === true ? { activate: true as const } : {}),
    }
    const pkg = Object.keys(changes).length ? await patchPackage(id, changes, { req, actor }) : await loadPackage(id)
    if (!pkg) return err('not found', 404)
    // The site document is request-cached, so a fresh activation is reported directly.
    return ok({ package: summarize(pkg, body?.activate === true ? { themeId: id } : await getSiteConfig()) })
  } catch (error) { return failure(error) }
}

export async function deleteRoute(req: NextRequest, { params }: Ctx) {
  const actor = await guard(req)
  if (!actor) return err('forbidden', 403)
  const { id } = await params
  try {
    await deletePackage(id, { req, actor })
    return ok({ deleted: true })
  } catch (error) { return failure(error) }
}

export async function exportRoute(req: NextRequest, { params }: Ctx) {
  if (!await guard(req)) return err('forbidden', 403)
  const { id } = await params
  try {
    const { filename, data } = await exportPackage(id)
    return new NextResponse(new Uint8Array(data), { headers: { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${filename}"`, 'Cache-Control': 'no-store' } })
  } catch (error) { return failure(error) }
}

/** PUT { path, content } writes a text file; DELETE ?path= removes one. */
export async function putFileRoute(req: NextRequest, { params }: Ctx) {
  const actor = await guard(req)
  if (!actor) return err('forbidden', 403)
  const { id } = await params
  const body = await req.json().catch(() => null)
  if (typeof body?.path !== 'string' || typeof body?.content !== 'string') return err('path and content are required')
  if (body.expected !== undefined && !isPackageEditToken(body.expected)) return err('invalid file token')
  if (body.draftVersion !== undefined && (!isPackageEditToken(body.draftVersion) || !isPackageEditToken(body.expected))) return err('draft version and current file token are required')
  try {
    const pkg = await writePackageFile(id, body.path, body.content, actor.email, { req, actor }, body.expected, body.draftVersion)
    return ok({ package: summarize(pkg, await getSiteConfig()) })
  } catch (error) { return failure(error, body.draftVersion !== undefined) }
}

/** Validate an editor draft against its installed manifest without saving it. */
export async function previewManifestRoute(req: NextRequest, { params }: Ctx) {
  const actor = await guard(req)
  if (!actor) return err('forbidden', 403)
  try {
    const body = await readJsonObject(req, PACKAGE_LIMITS.maxTextFileChars * 6 + 256)
    if (typeof body.content !== 'string' || !isPackageEditToken(body.expected)) return err('draft content and current file token are required')
    const result = await previewPackageManifest((await params).id, body.content, body.expected, { req, actor })
    if (!result) return err('not found', 404)
    return privateNoStore(ok(result))
  } catch (error) { return failure(error) }
}

export async function getDraftRoute(req: NextRequest, { params }: Ctx) {
  const actor = await guard(req)
  if (!actor) return privateNoStore(err('forbidden', 403))
  const path = req.nextUrl.searchParams.get('file')
  if (!path) return privateNoStore(err('file is required'))
  try {
    const result = await readPackageDraft((await params).id, path, { req, actor })
    return privateNoStore(result ? ok(result) : err('not found', 404))
  } catch (error) { return privateNoStore(failure(error, true)) }
}

export async function putDraftRoute(req: NextRequest, { params }: Ctx) {
  const actor = await guard(req)
  if (!actor) return privateNoStore(err('forbidden', 403))
  try {
    const { file, content, baseToken, expectedDraft } = await readJsonObject(req, MAX_DRAFT_BODY_BYTES)
    if (typeof file !== 'string' || !file || typeof content !== 'string' || !isPackageEditToken(baseToken)
      || (expectedDraft !== null && !isPackageEditToken(expectedDraft))) return privateNoStore(err('draft file, content and version information are required'))
    const result = await savePackageDraft((await params).id, { path: file, content, baseToken, expectedDraft }, { req, actor })
    return privateNoStore(result ? ok(result) : err('not found', 404))
  } catch (error) { return privateNoStore(failure(error, true)) }
}

export async function deleteDraftRoute(req: NextRequest, { params }: Ctx) {
  const actor = await guard(req)
  if (!actor) return privateNoStore(err('forbidden', 403))
  const path = req.nextUrl.searchParams.get('file')
  const version = req.nextUrl.searchParams.get('version')
  if (!path || !isPackageEditToken(version)) return privateNoStore(err('draft file and version are required'))
  try {
    const result = await discardPackageDraft((await params).id, path, version, { req, actor })
    return privateNoStore(result ? ok(result) : err('not found', 404))
  } catch (error) { return privateNoStore(failure(error, true)) }
}

export async function deleteFileRoute(req: NextRequest, { params }: Ctx) {
  const actor = await guard(req)
  if (!actor) return err('forbidden', 403)
  const { id } = await params
  const path = req.nextUrl.searchParams.get('path') || ''
  const expected = req.nextUrl.searchParams.get('expected')
  if (expected !== null && !isPackageEditToken(expected)) return err('invalid file token')
  try {
    const pkg = await deletePackageFile(id, path, actor.email, { req, actor }, expected ?? undefined)
    return ok({ package: summarize(pkg, await getSiteConfig()) })
  } catch (error) { return failure(error) }
}

/** POST { index } restores the file changed by that revision. */
export async function restoreRoute(req: NextRequest, { params }: Ctx) {
  const actor = await guard(req)
  if (!actor) return err('forbidden', 403)
  const { id } = await params
  const body = await req.json().catch(() => null)
  if (!Number.isInteger(body?.index) || body.index < 0) return err('revision index is required')
  if (body.expected !== undefined && !isPackageEditToken(body.expected)) return err('invalid revision token')
  try {
    const pkg = await restoreRevision(id, body.index, actor.email, { req, actor }, body.expected)
    return ok({ package: summarize(pkg, await getSiteConfig()) })
  } catch (error) { return failure(error) }
}

export async function reviewCodeRoute(req: NextRequest, { params }: Ctx) {
  const actor = await requirePerm(req, CODE_PERMISSION)
  if (!actor) return privateNoStore(err('بازبینی بستهٔ کددار به مجوز ویرایش کد نیاز دارد.', 403))
  try {
    return privateNoStore(ok({ review: await reviewCodePackage((await params).id, { req, actor }) }))
  } catch (error) { return privateNoStore(failure(error)) }
}

/** POST: commit/write a staged code package into the source tree and trigger the rebuild. */
export async function applyRoute(req: NextRequest, { params }: Ctx) {
  const actor = await requirePerm(req, CODE_PERMISSION)
  if (!actor) return err('the extensions.code permission is required to apply code packages', 403)
  const { id } = await params
  try {
    const body = await readJsonObject(req, 4096, { allowEmpty: true })
    if (body.action === 'inspect-build') {
      if (Object.keys(body).length !== 2 || typeof body.buildReceipt !== 'string') return privateNoStore(err('invalid build receipt request', 400))
      return privateNoStore(ok(await inspectPackageBuildProof(id, body.buildReceipt, { req, actor })))
    }
    if (Object.keys(body).some(key => key !== 'action' && key !== 'reviewed' && key !== 'buildReceipt')
      || body.action !== undefined && (body.action !== 'cancel' || Object.keys(body).length !== 1)
      || body.reviewed !== undefined && !isPackageEditToken(body.reviewed)
      || body.buildReceipt !== undefined && (typeof body.buildReceipt !== 'string' || !body.buildReceipt || !isPackageEditToken(body.reviewed))) return err('invalid apply action', 400)
    const result = body?.action === 'cancel' ? await cancelCodeApply(id, actor.email, undefined, { req, actor })
      : await applyCodePackage(id, actor.email, undefined, { req, actor }, typeof body.reviewed === 'string' ? body.reviewed : undefined,
        typeof body.buildReceipt === 'string' ? body.buildReceipt : undefined)
    return ok({ package: summarize(result.pkg), mode: result.mode, changed: result.changed, commit: 'commit' in result ? result.commit : undefined, url: 'url' in result ? result.url : undefined, deploy: result.deploy })
  } catch (error) { return failure(error) }
}

export async function activateCodeRoute(req: NextRequest, { params }: Ctx) {
  try {
    const actor = await requirePerm(req, CODE_PERMISSION)
    if (!actor || actor.roleId != null) return privateNoStore(err('تأیید فعال‌سازی به دسترسی کامل مدیریت نیاز دارد.', 403))
    const input = parsePackageActivation(await readJsonObject(req, 1024))
    if (!input) return privateNoStore(err('درخواست تأیید فعال‌سازی معتبر نیست.'))
    return privateNoStore(ok(await approvePackageActivation((await params).id, input, { req, actor })))
  } catch (error) { return privateNoStore(failure(error)) }
}

export async function inspectActivationRoute(req: NextRequest, { params }: Ctx) {
  try {
    const actor = await requirePerm(req, CODE_PERMISSION)
    if (!actor || actor.roleId != null) return privateNoStore(err('مشاهدهٔ تأیید فعال‌سازی به دسترسی کامل مدیریت نیاز دارد.', 403))
    return privateNoStore(ok(await inspectPackageActivation((await params).id, { req, actor })))
  } catch (error) { return privateNoStore(failure(error)) }
}

/** POST { id }: open a built-in plugin/theme's source as an editable code package. */
export async function importSourceRoute(req: NextRequest) {
  const actor = await requirePerm(req, CODE_PERMISSION)
  if (!actor) return err('the extensions.code permission is required to edit source code', 403)
  const body = await req.json().catch(() => null)
  const id = typeof body?.id === 'string' ? body.id : ''
  try {
    const pkg = await importBuiltinSource(id, actor.email, undefined, { req, actor })
    return ok({ package: summarize(pkg) })
  } catch (error) { return failure(error) }
}
