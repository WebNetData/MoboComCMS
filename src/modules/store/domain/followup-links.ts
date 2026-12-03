export type OrderFollowupLinksView = {
  version: 1
  asOf: string
  canLink: boolean
  primaryTicketId: number | null
  candidates: { id: number; createdAt: string; updatedAt: string; status: string }[]
  links: { id: number; linkedAt: string }[]
}

export type StoreFollowupContext = { orderId: number; ticketId: number; href: string }
