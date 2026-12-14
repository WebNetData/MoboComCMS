import type { Prisma } from '@prisma/client'
import { automationAvailable } from './availability'
import { isModuleEnabled } from '@/extensions/server/modules'

type Milestone =
  | { name: 'club.prize'; id: number; facts: { points: number } }
  | { name: 'cloud.maintained'; id: string; facts: { command: string; driver: string } }
  | { name: 'catalog.published'; id: string; facts: { locale: string; type: string } }

export const milestoneOwner = (name: string) =>
  name === 'club.prize' ? 'store' : name === 'cloud.maintained' ? 'hosting' : null

/** Atomic outbox for non-personal events. Only opted-in rules receive a typed fact set. */
export async function recordMilestone(tx: Prisma.TransactionClient, event: Milestone) {
  if (!(await tx.automationRule.findFirst({ where: { enabled: true, trigger: event.name }, select: { id: true } })))
    return
  if (!(await automationAvailable(tx))) return
  const owner = milestoneOwner(event.name)
  if (owner && !(await isModuleEnabled(owner, tx))) return
  const key = event.name + ':' + event.id
  await tx.automationEvent.createMany({
    data: [{ dedupeKey: key, name: event.name, subjectKey: key, userId: null, payload: JSON.stringify(event.facts) }],
    skipDuplicates: true,
  })
}
