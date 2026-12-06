import { parseTelegramWidgetRedirect } from '../telegram-widget-redirect'

/** Only this exact sign-in continuation receives the isolated recovery shell. */
export const RECOVERY_LOGIN_HEADER = 'x-core-recovery-login'
export const RECOVERY_PATH = '/admin/recovery'

export function isRecoveryLogin(method: string, pathname: string, params: URLSearchParams) {
  if (method !== 'GET') return false
  if (pathname === '/login/telegram/callback') {
    return params.getAll('next').length === 1 && params.get('next') === RECOVERY_PATH && !!parseTelegramWidgetRedirect(params)
  }
  return (pathname === '/login' || pathname === '/login/google') && Array.from(params.entries()).length === 1 && params.get('next') === RECOVERY_PATH
}

export function googleTicketReturn(ticket: string, next: string) {
  const query = next === RECOVERY_PATH ? `?next=${encodeURIComponent(RECOVERY_PATH)}` : ''
  return `/login/google${query}#${new URLSearchParams({ ticket, next }).toString()}`
}
