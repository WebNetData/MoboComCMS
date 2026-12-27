import { RECIPES, renderMessage, type Action, type Facts, type Rule } from './automation'

type TranslatedFields = Partial<Record<'title' | 'text', string>>

// Recipe drafts become editable rule text. The English copy only applies to an exact
// match on the stored trigger and action parameters, including discount amount and validity.
const englishRecipes: Readonly<Partial<Record<string, TranslatedFields[]>>> = {
  welcome: [{ title: 'Welcome to {site}', text: 'Your account is ready. You can find everything in your dashboard.' }],
  cart: [{
    title: 'Your shopping cart is waiting',
    text: 'The items you selected are still in your cart. Use code {code} for 5% off for one week.',
  }],
  winback: [{ title: 'We missed you', text: 'Use code {code} for 10% off purchases on the site for two weeks.' }],
  renewal: [
    { title: 'Your {plan} subscription is expiring', text: 'Your subscription expires in {days_left} days. Renew it to avoid an interruption.' },
    { text: '{user_name}, your {plan} subscription expires in {days_left} days. {site}' },
  ],
  sla: [{ title: 'Request #{submission_id} in “{form_title}” has been unassigned for {hours_waiting} hours' }],
  'ticket-sla': [{ title: 'Ticket #{ticket_id} ({department}) has gone unanswered for {hours_waiting} hours' }],
  'ticket-close': [{ text: 'We closed this ticket because we did not receive a reply. Reply whenever you need to reopen it.' }],
  stock: [{ title: 'Stock for “{product_name}” dropped to {stock}' }],
  daily: [{
    title: 'Yesterday: {orders} orders and {revenue} tomans in sales',
    text: '{new_users} new users · {form_requests} form requests · {open_tickets} open tickets · {waiting_requests} requests awaiting an agent',
  }],
}

export function automationRecipeCopy(trigger: Rule['trigger'], action: Action, facts: Facts) {
  const { titleEn, textEn } = action.params
  if (titleEn || textEn) return { title: renderMessage(titleEn || '', facts), text: renderMessage(textEn || '', facts) }
  for (const recipe of RECIPES) {
    const copies = englishRecipes[recipe.id]
    if (!copies || recipe.rule.trigger !== trigger) continue
    const index = recipe.rule.actions.findIndex(candidate => candidate.type === action.type &&
      Object.keys(candidate.params).length === Object.keys(action.params).length &&
      Object.entries(candidate.params).every(([key, value]) => action.params[key] === value))
    const copy = copies[index]
    if (copy) return { title: renderMessage(copy.title ?? '', facts), text: renderMessage(copy.text ?? '', facts) }
  }
  return null
}

export function automationInboxCopy(action: Action, facts: Facts, english: ReturnType<typeof automationRecipeCopy>) {
  return {
    titleFa: renderMessage(action.params.title, facts).slice(0, 200),
    titleEn: english?.title.slice(0, 200) ?? '',
    bodyFa: renderMessage(action.params.text, facts).slice(0, 500),
    bodyEn: english?.text.slice(0, 500) ?? '',
  }
}
