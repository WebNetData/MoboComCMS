import '@/app/ticket-center.css'
import '@/app/shipping.css'
import '@/app/dashboard-tidy.css'
import '@/app/auth.css'
import '@/app/store-admin.css'
import '@/app/dashboard-shell.css'
import '@/app/marketplace.css'
import type { Metadata } from 'next'
import MiniAppShell from './MiniAppShell'
import './miniapp.css'

export const metadata: Metadata = { title: 'مینی‌اپ موبوکام', robots: { index: false, follow: false } }
export default function MiniAppLayout({ children }: { children: React.ReactNode }) { return <MiniAppShell>{children}</MiniAppShell> }
