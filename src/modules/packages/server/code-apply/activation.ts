import type { Prisma } from '@prisma/client'
import { adminNeedsTwoFactor, getRawToken, resolveCurrentUser } from '@/modules/identity/server/access'
import { fileFingerprint, reviewToken } from '@/modules/packages/domain/code-snapshot'
import { auditSystemStrict } from '@/platform/audit/server'
import { applyStatus, applyTarget } from '../code-apply'
import type { StoredPackage } from '../store'
import { auditPackageCommand, packageCommandActor, PackageAuthorityError, type PackageCommandContext } from '../store/authority'
import { loadPackageFrom, packageTransaction } from '../store/persistence'
import { PackageEditConflict, isPackageEditToken } from '../store/revision-tokens'
import { packageFiles } from './operation'

const APPROVAL_WINDOW = 10 * 60_000
const SESSION_WINDOW = 15 * 60_000
const uuid = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value)
const commit = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value)
const packageIdPattern = /^[a-z][a-z0-9-]{1,49}$/
const elapsed = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0
const unavailable = () => new PackageEditConflict('تأیید فعال‌سازی برای این نسخه در دسترس نیست.')

type Activation = 'promote' | 'rollback'
type Candidate = { headSha: string; artifact: string }
type Identity = Candidate & { id: string; packageId: string; target: string; base: string; dependencies: string; reviewed: string }
type Approval = { operation: Activation; actorId: number; actorEmail: string; authAt: number; authMethod?: string; expiresAt: number }
type ActivationRecord = { identity: Identity; state: 'pending' | 'active' | 'rolled-back'; approval: Approval }
type Request = Candidate & { operationId: string; action: Activation }

export function parsePackageActivation(input: { [key: string]: unknown }): Request | null {
  if (Object.keys(input).length !== 4 || !uuid(input.operationId) || !commit(input.headSha) || !isPackageEditToken(input.artifact)
    || (input.action !== 'promote' && input.action !== 'rollback')) return null
  return { operationId: input.operationId, action: input.action, headSha: input.headSha, artifact: input.artifact }
}

const settingKey = (id: string) => `packages.activation.${id}.v1`
const latestKey = (packageId: string) => `packages.activation.latest.${packageId}.v1`
const recentSession = (authAt: unknown, now: number): authAt is number => elapsed(authAt) && authAt <= now && now - authAt <= SESSION_WINDOW

async function readRecord(tx: Prisma.TransactionClient, packageId: string, operationId: string): Promise<ActivationRecord | null> {
  if (typeof packageId !== 'string' || !packageIdPattern.test(packageId) || !uuid(operationId)) throw unavailable()
  const row = await tx.setting.findUnique({ where: { key: settingKey(operationId) } })
  if (!row) return null
  const record = JSON.parse(row.value) as ActivationRecord | null
  if (!record) throw unavailable()
  const { identity, approval, state } = record
  if (!identity || !approval || identity.id !== operationId || identity.packageId !== packageId || !commit(identity.base) || !commit(identity.headSha)
    || ![identity.target, identity.artifact, identity.dependencies, identity.reviewed].every(isPackageEditToken)
    || !['pending', 'active', 'rolled-back'].includes(state) || !['promote', 'rollback'].includes(approval.operation)
    || !elapsed(approval.actorId) || typeof approval.actorEmail !== 'string' || !elapsed(approval.authAt) || !elapsed(approval.expiresAt)
    || (approval.authMethod !== undefined && typeof approval.authMethod !== 'string')) throw unavailable()
  return record
}

async function appliedCandidate(pkg: StoredPackage | null): Promise<Identity | null> {
  const op = pkg?.codeApply
  if (!pkg || pkg.codeStatus !== 'applied' || !op?.build || !op.git || op.phase !== 'applied'
    || op.mode !== 'git' || op.intent === 'cancel' || op.deploy) return null
  const status = await applyStatus()
  if (!status.ready || status.mode !== 'git' || op.target !== applyTarget(status)
    || op.fingerprint !== fileFingerprint(packageFiles(pkg))) return null
  const packageId = pkg.manifest.id
  return { id: op.id, packageId, target: op.target, headSha: op.git.commit, artifact: op.build.artifact,
    base: op.build.base, dependencies: op.build.dependencies, reviewed: reviewToken(packageId, op.fingerprint, op.target) }
}

async function appliedIdentity(tx: Prisma.TransactionClient, packageId: string, operationId: string): Promise<Identity> {
  const candidate = await appliedCandidate(await loadPackageFrom(packageId, tx, true))
  if (!candidate || candidate.id !== operationId) throw unavailable()
  return candidate
}

function identityMatches(left: Identity, right: Identity) {
  return left.id === right.id && left.packageId === right.packageId && left.target === right.target && left.headSha === right.headSha
    && left.artifact === right.artifact && left.base === right.base && left.dependencies === right.dependencies && left.reviewed === right.reviewed
}

export async function inspectPackageActivation(packageId: string, context: PackageCommandContext) {
  if (!packageIdPattern.test(packageId)) throw unavailable()
  const token = await getRawToken(context.req)
  return packageTransaction(async tx => {
    const actor = await packageCommandActor(context, tx, 'extensions.code')
    if (!actor || actor.roleId != null || String(token?.uid) !== String(actor.id)) throw new PackageAuthorityError()
    const pkg = await loadPackageFrom(packageId, tx, true)
    const latest = await tx.setting.findUnique({ where: { key: latestKey(packageId) } })
    const candidate = await appliedCandidate(pkg)
    const operationIds = new Set([pkg?.codeApply?.id, latest?.value].filter(uuid))
    const items = []
    for (const id of operationIds) {
      const current = candidate?.id === id ? candidate : null
      const record = await readRecord(tx, packageId, id)
      if (!current && (!record || record.state === 'pending')) continue
      const identity = record?.identity ?? current
      if (!identity || current && !identityMatches(current, identity)) throw unavailable()
      const state = record?.state ?? 'ready'
      const action = state === 'active' ? 'rollback' : state === 'rolled-back' ? null : 'promote'
      const approvedAction = record?.approval.operation === action ? action : null
      items.push({ operationId: id, headSha: identity.headSha, artifact: identity.artifact, state, action, approvedAction,
        expiresAt: approvedAction ? record!.approval.expiresAt : null })
    }
    return { items, freshSession: recentSession(token?.authAt, Date.now()) }
  })
}

export async function approvePackageActivation(packageId: string, input: Request, context: PackageCommandContext) {
  if (!parsePackageActivation(input)) throw unavailable()
  const token = await getRawToken(context.req)
  const authAt = token?.authAt
  if (!elapsed(authAt) || String(token?.uid) !== String(context.actor.id)) throw new PackageAuthorityError()
  const authMethod = typeof token?.authMethod === 'string' ? token.authMethod : undefined
  return packageTransaction(async tx => {
    const actor = await packageCommandActor(context, tx, 'extensions.code')
    const now = Date.now()
    if (!actor || actor.roleId != null || !recentSession(authAt, now)) throw new PackageAuthorityError()
    const previous = await readRecord(tx, packageId, input.operationId)
    if (input.action === 'rollback' ? previous?.state !== 'active' : previous && previous.state !== 'pending') throw unavailable()
    const identity = input.action === 'promote' ? await appliedIdentity(tx, packageId, input.operationId) : previous!.identity
    if (identity.artifact !== input.artifact || identity.headSha !== input.headSha || previous && !identityMatches(identity, previous.identity)) throw unavailable()
    const approval = { operation: input.action, actorId: actor.id, actorEmail: actor.email, authAt, authMethod,
      expiresAt: Math.min(now + APPROVAL_WINDOW, authAt + SESSION_WINDOW) }
    const record = { identity, approval, state: previous?.state ?? 'pending' }
    const key = settingKey(identity.id)
    const value = JSON.stringify(record)
    await tx.setting.upsert({ where: { key }, create: { key, value }, update: { value } })
    await auditPackageCommand(tx, context, actor, `activation.${input.action}.approve`, packageId,
      { operationId: identity.id, headSha: identity.headSha, artifact: identity.artifact, expiresAt: approval.expiresAt })
    return { operationId: identity.id, action: input.action, expiresAt: approval.expiresAt }
  })
}

/** Recheck canonical authority at each privileged use by the installed host worker. */
export async function packageActivationAuthority(packageId: string, operationId: string, operation: Activation) {
  return packageTransaction(async tx => {
    const record = await readRecord(tx, packageId, operationId)
    if (!record || record.approval.operation !== operation || record.state !== (operation === 'promote' ? 'pending' : 'active')) throw unavailable()
    const { approval, identity } = record
    if (approval.expiresAt <= Date.now()) throw unavailable()
    const actor = await resolveCurrentUser(approval.actorId, approval.authAt, tx, approval.authMethod)
    if (!actor || actor.role !== 'ADMIN' || actor.roleId != null || await adminNeedsTwoFactor(actor, tx)) throw new PackageAuthorityError()
    if (operation === 'promote' && !identityMatches(identity, await appliedIdentity(tx, packageId, operationId))) throw unavailable()
    return { ...identity, operation, expiresAt: approval.expiresAt }
  })
}

/** Trusted host observation after the exact runtime has been independently confirmed. */
export async function recordPackageActivationOutcome(packageId: string, operationId: string, operation: Activation, candidate: Candidate) {
  return packageTransaction(async tx => {
    const record = await readRecord(tx, packageId, operationId)
    if (!record || record.identity.artifact !== candidate.artifact || record.identity.headSha !== candidate.headSha) throw unavailable()
    const state = operation === 'promote' ? 'active' : 'rolled-back'
    if (record.state === state) return { state }
    if (record.approval.operation !== operation || record.state !== (operation === 'promote' ? 'pending' : 'active')) throw unavailable()
    await tx.setting.update({ where: { key: settingKey(operationId) }, data: { value: JSON.stringify({ ...record, state }) } })
    const key = latestKey(packageId)
    await tx.setting.upsert({ where: { key }, create: { key, value: operationId }, update: { value: operationId } })
    await auditSystemStrict({ actor: { id: record.approval.actorId, email: record.approval.actorEmail },
      action: `package.activation.${operation}.observed`, targetType: 'package', targetId: packageId,
      metadata: { operationId, artifact: candidate.artifact, headSha: candidate.headSha } }, tx)
    return { state }
  })
}
