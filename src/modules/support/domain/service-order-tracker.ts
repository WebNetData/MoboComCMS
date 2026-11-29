export const EXPERT_FORM_ACCEPTED = 'FORM_ACCEPTED'

export type ServiceOrderTracker = {
  acceptedAt: string | null
  stage: string
  action: 'reply' | 'none'
  ticketId: number | null
}

export function serviceOrderTracker(
  stage: string,
  acceptedAt: Date | null,
  ticket: { id: number; status: string } | undefined,
  active: boolean,
): ServiceOrderTracker {
  return {
    acceptedAt: acceptedAt?.toISOString() ?? null,
    stage,
    action: active && ticket?.status === 'PENDING' ? 'reply' : 'none',
    ticketId: ticket?.id ?? null,
  }
}
