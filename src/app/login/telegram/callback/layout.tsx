import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'ورود از تلگرام',
  robots: { index: false, follow: false, noarchive: true },
  referrer: 'no-referrer',
}

export default function TelegramCallbackLayout({ children }: { children: React.ReactNode }) {
  return children
}
