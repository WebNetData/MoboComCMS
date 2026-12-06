import fs from 'node:fs/promises'
import path from 'node:path'
import { filesRoot } from '@/modules/downloads/server/files'
import { backupDirectory } from '@/modules/notifications/server/backup-status'
import { boundedHealthCheck } from './bounded-health-check'

type Reading =
  | { state: 'available'; free: number; total: number; usedPercent: number }
  | { state: 'missing' | 'unavailable' }

export type StorageCapacity = Record<'site' | 'downloads' | 'backups', Reading>

async function readCapacity(directory: string): Promise<Reading> {
  try {
    if (!(await fs.stat(directory)).isDirectory()) return { state: 'unavailable' }
    const stat = await fs.statfs(directory)
    const total = stat.blocks * stat.bsize
    const free = stat.bavail * stat.bsize
    if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(free) || free < 0 || free > total) {
      return { state: 'unavailable' }
    }

    return { state: 'available', total, free, usedPercent: Math.round(100 * (1 - free / total)) }
  } catch (error) {
    return { state: (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'missing' : 'unavailable' }
  }
}

const unavailable = (): Reading => ({ state: 'unavailable' })
const siteCapacity = boundedHealthCheck(() => readCapacity(path.resolve(process.cwd(), 'storage')), unavailable)
const downloadCapacity = boundedHealthCheck(() => readCapacity(filesRoot()), unavailable)
const backupCapacity = boundedHealthCheck(() => readCapacity(backupDirectory()), unavailable)

export async function storageCapacity(): Promise<StorageCapacity> {
  const [site, downloads, backups] = await Promise.all([siteCapacity(), downloadCapacity(), backupCapacity()])
  return { site, downloads, backups }
}
