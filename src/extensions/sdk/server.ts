import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { db } from '@/platform/database/prisma'

const SAFE_KEY = /^[a-zA-Z0-9._:-]{1,100}$/

export interface ExtensionStorage {
  get<T = unknown>(key: string): Promise<T | null>
  set(key: string, value: unknown): Promise<void>
  delete(key: string): Promise<void>
}

export function extensionStorage(pluginId: string): ExtensionStorage {
  const prefix = `extension.${pluginId}.data.`
  const keyOf = (key: string) => {
    if (!SAFE_KEY.test(key)) throw new Error('invalid extension storage key')
    return prefix + key
  }
  return {
    async get<T>(key: string) {
      const row = await db.setting.findUnique({ where: { key: keyOf(key) } })
      if (!row) return null
      try { return JSON.parse(row.value) as T } catch { return null }
    },
    async set(key: string, value: unknown) {
      const encoded = JSON.stringify(value)
      if (encoded.length > 100_000) throw new Error('extension storage value is too large')
      const full = keyOf(key)
      await db.setting.upsert({ where: { key: full }, create: { key: full, value: encoded }, update: { value: encoded } })
    },
    async delete(key: string) { await db.setting.deleteMany({ where: { key: keyOf(key) } }) },
  }
}


export async function enqueueExtensionJob(pluginId: string, jobName: string, payload: Record<string, unknown> = {}, dedupeKey?: string) {
  if (!SAFE_KEY.test(jobName)) throw new Error('invalid extension job name')
  const key = dedupeKey || `${pluginId}:${jobName}:${randomUUID()}`
  if (key.length > 200) throw new Error('extension job dedupe key is too long')
  const body = JSON.stringify({ pluginId, jobName, payload })
  const enqueue = async (dedupeKey: string) => {
    const where = { dedupeKey }
    try {
      return await db.fulfillmentJob.upsert({ where, create: { kind: 'EXTENSION_JOB', dedupeKey, payload: body }, update: {} })
    } catch (error) {
      if ((error as { code?: string }).code !== 'P2002') throw error
      return db.fulfillmentJob.findUniqueOrThrow({ where })
    }
  }

  // Preserve the first claim used by older releases. A different handler sharing
  // the caller's key gets its own stable row without changing the existing payload.
  const legacy = await enqueue(`extension:${pluginId}:${key}`)
  if (legacy.kind === 'EXTENSION_JOB') {
    try {
      const original = JSON.parse(legacy.payload) as { pluginId?: string; jobName?: string } | null
      if (original?.pluginId === pluginId && original.jobName === jobName) return legacy
    } catch { /* Leave an unreadable historical row untouched. */ }
  }
  return enqueue('extension-job:v2:' + JSON.stringify([pluginId, jobName, key]))
}

/** A JSON response for an extension API route (plugins do not import `next/server` themselves). */
export function extensionJson(body: unknown, status = 200) {
  return NextResponse.json(body, { status })
}
