import { containsExpertSecret } from '@/modules/support/domain/expert-order-ticket'
import { richTextToPlain, sanitizeMessage } from '@/shared/content/sanitize'
import { StoreError } from '@/modules/store/domain/store'

export function safeText(value: unknown, limit: number, required = true) {
  if (typeof value !== 'string' || value.length > limit) throw new StoreError('متن معتبر نیست یا بیش از حد طولانی است')
  const text = richTextToPlain(sanitizeMessage(value), limit).trim()
  if ((required && !text) || containsExpertSecret(text)) throw new StoreError('فقط توضیح غیرحساس بنویسید؛ رمز و کد را در قسمت امن ثبت کنید')
  return text
}
