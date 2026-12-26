import type { PanelWording } from './return-panel-copy'

const labels = [
  'title', 'loading', 'loadError', 'retry', 'retryStatus', 'chooseReason', 'chooseItems', 'photoRequired',
  'otherDescriptionRequired', 'photoTypeError', 'requestChanged', 'submitError', 'cancelledMessage', 'submittedMessage',
  'withdrawConfirm', 'withdrawError', 'refundedCash', 'refundedCard', 'refundedWallet', 'refundableAmount', 'storeMessage',
  'milestones', 'requestFiled', 'awaitingInspection', 'inspectionComplete', 'trackReplacement', 'exchangeRequested',
  'withdrawRequest', 'cancelOrder', 'requestItemReturn', 'returnDeadline', 'requestDetails', 'requestReturn', 'selectItems',
  'deliveredCode', 'quantity', 'decrease', 'increase', 'resolution', 'refund', 'exchange', 'reason', 'description',
  'required', 'optional', 'descriptionPlaceholder', 'photos', 'photoLimit', 'photo', 'removePhoto', 'addPhoto',
  'cancelImmediate', 'cancelAfterApproval', 'estimatedRefund', 'dismiss', 'submitting', 'submitReturn', 'itemSeparator',
  'defaultPolicy',
] as const
const reasonKeys = [
  'damaged', 'wrong_item', 'not_as_described', 'missing_parts', 'code_invalid', 'code_used', 'changed_mind',
  'late_delivery', 'better_price', 'wrong_order', 'other', 'defective', 'exchange',
] as const
const eligibilityKeys = [
  'disabled', 'unpaid', 'refunded', 'open', 'closed', 'inTransit', 'code', 'digital', 'expired', 'exchange', 'partial',
] as const
const restrictionKeys = ['returned', 'code', 'digital', 'expired'] as const

type TextRow<Fields extends readonly string[]> = { readonly [Index in keyof Fields]: string }

function pair<Fields extends readonly string[]>(keys: Fields, row: TextRow<Fields>) {
  return Object.fromEntries(keys.map((key, index) => [key, row[index]])) as Record<Fields[number], string>
}

export function returnPanelWording(
  words: TextRow<typeof labels>,
  reasons: TextRow<typeof reasonKeys>,
  eligibility: TextRow<typeof eligibilityKeys>,
  restrictions: TextRow<typeof restrictionKeys>,
): PanelWording {
  return {
    ...pair(labels, words),
    reasons: pair(reasonKeys, reasons),
    eligibility: pair(eligibilityKeys, eligibility),
    lineOff: pair(restrictionKeys, restrictions),
  }
}
