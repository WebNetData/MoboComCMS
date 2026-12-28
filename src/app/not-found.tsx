import type { Metadata } from 'next'
import NotFoundView from './NotFoundView'

export const metadata: Metadata = { title: 'صفحه پیدا نشد', robots: { index: false } }

export default function NotFound() {
  return <NotFoundView />
}
