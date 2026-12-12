'use client'

import { useId, type ReactNode, type RefObject } from 'react'
import { ThemeIcon } from '@/themes/sdk/client'

export default function Drawer({ dialog, title, close, end, children }: {
  dialog: RefObject<HTMLDialogElement | null>
  title: string
  close: string
  end?: boolean
  children: ReactNode
}) {
  const id = useId()
  return <dialog ref={dialog} className="nova-drawer" data-side={end ? 'end' : 'start'} aria-labelledby={id}
    onKeyDown={event => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      event.currentTarget.close()
    }}
    onClick={event => { if (event.target === event.currentTarget) dialog.current?.close() }}>
    <div className="nova-drawer-inner">
      <header className="nova-drawer-head">
        <h2 id={id}>{title}</h2>
        <form method="dialog"><button className="icon-btn" type="submit" aria-label={close}><ThemeIcon name="close" size={20} /></button></form>
      </header>
      {children}
    </div>
  </dialog>
}
