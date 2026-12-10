import { normalizePersian } from '@/shared/text/persian'

export const CONSULTATION_TOPICS = { PROCEDURE: 'راهنمای انجام کار', COMPATIBILITY: 'بررسی سازگاری', TROUBLESHOOTING: 'رفع اشکال', DELIVERY_REVIEW: 'بازبینی روش تحویل' } as const
export type ConsultationView = {
  id: number; version: number
  topic: keyof typeof CONSULTATION_TOPICS
  status: 'REQUESTED' | 'ANSWERED' | 'DECLINED' | 'CANCELLED' | 'EXPIRED' | 'OBSOLETE'
  question: string; answer: string | null
  createdAt: string; expiresAt: string; decidedAt: string | null
  consultantName: string
  canAnswer: boolean; canCancel: boolean
}
export type OrderConsultationsView = {
  version: 1; canRequest: boolean
  candidates: { id: number; name: string }[]
  consultations: ConsultationView[]
}
export type ConsultationInboxView = { version: 1; consultations: ConsultationView[] }

/** Search only the inbox projection that the current actor can already read. */
export function filterConsultationInbox(rows: ConsultationView[], filters: { q: string; topic: string; state: string; sort: string }) {
  const q = normalizePersian(filters.q.slice(0, 100))
  const matches = rows.filter(row => (
    (!q || normalizePersian(row.question).includes(q) || normalizePersian(row.answer).includes(q)) &&
    (!filters.topic || row.topic === filters.topic) &&
    (!filters.state || row.status === filters.state)
  ))
  if (filters.sort === 'due') matches.sort((a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt) || a.id - b.id)
  return matches
}
