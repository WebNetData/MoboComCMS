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
