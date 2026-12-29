'use client'

import { useId, useLayoutEffect, useRef, useState } from 'react'
import { gridPageNumbers } from '@/modules/site/domain/builder-grid'
import './grid-pages.css'

type Props = {
  page: number
  pages: number
  fa: boolean
  label: string
  pending?: boolean
  go: (page: number) => void
}

function readPage(input: string) {
  const digits = '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩'
  const normalized = input.trim().replace(/[۰-۹٠-٩]/g, digit => String(digits.indexOf(digit) % 10))
  if (!/^\d+$/.test(normalized)) return null
  const value = Number(normalized)
  return Number.isSafeInteger(value) ? value : null
}

function PageJump({ fa, pages, disabled, submit }: {
  fa: boolean
  pages: number
  disabled: boolean
  submit: (page: number) => void
}) {
  const [value, setValue] = useState('')
  const [invalid, setInvalid] = useState(false)
  const error = useId()
  const jump = () => {
    if (disabled) return
    const target = readPage(value)
    if (target === null || target < 1 || target > pages) {
      setInvalid(true)
      return
    }
    setInvalid(false)
    setValue('')
    submit(target)
  }
  return <div className="br-grid-jump">
    <div className="br-grid-jump-fields">
      <label>
        <span>{fa ? 'شمارهٔ صفحه' : 'Page number'}</span>
        <input className="input" type="text" inputMode="numeric" dir="ltr" autoComplete="off" maxLength={16}
          data-grid-page-jump value={value} readOnly={disabled} aria-invalid={invalid || undefined}
          aria-describedby={invalid ? error : undefined}
          onChange={event => { setValue(event.currentTarget.value); setInvalid(false) }}
          onKeyDown={event => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
            event.preventDefault()
            jump()
          }} />
      </label>
      <button type="button" className="btn btn-ghost" data-grid-page-action="jump" aria-disabled={disabled}
        onClick={jump}>{fa ? 'برو' : 'Go'}</button>
    </div>
    {invalid && <p id={error} role="alert">{fa
      ? `شماره‌ای بین ۱ و ${pages.toLocaleString('fa-IR')} وارد کنید.`
      : `Enter a page number from 1 to ${pages.toLocaleString('en-US')}.`}</p>}
  </div>
}

/** One-based pager shared by in-memory and server-rendered builder feeds. */
export default function GridPages({ page, pages, fa, label, pending = false, go }: Props) {
  const nav = useRef<HTMLElement>(null)
  const status = useRef<HTMLParagraphElement>(null)
  const focusOnChange = useRef<{ page: number } | null>(null)
  const last = Math.max(1, pages)
  const outOfRange = page > last
  const show = pages > 1 || outOfRange
  const format = (value: number) => value.toLocaleString(fa ? 'fa-IR' : 'en-US')
  const pageLabel = (value: number) => fa ? `صفحهٔ ${format(value)}` : `Page ${format(value)}`
  const announcement = pending ? (fa ? 'در حال دریافت صفحه…' : 'Loading page…')
    : outOfRange ? (fa ? 'این صفحه در دسترس نیست.' : 'This page is unavailable.')
    : fa ? `صفحهٔ ${format(page)} از ${format(last)}` : `Page ${format(page)} of ${format(last)}`

  useLayoutEffect(() => {
    const previous = focusOnChange.current
    if (!previous || pending || page === previous.page) return
    focusOnChange.current = null
    if (document.activeElement !== document.body) return
    const fallback = nav.current?.querySelector<HTMLElement>('[aria-current="page"]') ?? status.current
    fallback?.focus({ preventScroll: true })
  }, [page, pending])

  const select = (target: number) => {
    if (pending || target === page || target < 1 || target > last) return
    focusOnChange.current = nav.current?.contains(document.activeElement) ? { page } : null
    go(target)
  }

  return <>
    {show && <nav className="br-grid-pages" ref={nav} aria-label={label} data-grid-pages="">
      {outOfRange ? <button type="button" className="btn btn-ghost" data-grid-page-action="recover"
        aria-disabled={pending} onClick={() => select(last)}>
        {pages > 1 ? (fa ? 'آخرین صفحهٔ موجود' : 'Last available page') : (fa ? 'صفحهٔ اول' : 'First page')}
      </button> : <>
        <div className="br-grid-page-row">
          <button type="button" className="btn btn-ghost" data-grid-page-action="prev" aria-disabled={pending || page <= 1}
            onClick={() => select(page - 1)}>{fa ? 'قبلی' : 'Previous'}</button>
          <ul className="br-grid-page-numbers">
            {gridPageNumbers(page, pages).map((number, index) => number === 'gap' ?
              <li key={`gap-${index}`} className="br-grid-page-gap" aria-hidden="true">…</li> :
              <li key={number}><button type="button" className="btn btn-ghost" data-grid-page={number}
                aria-current={number === page ? 'page' : undefined} aria-disabled={pending}
                aria-label={pageLabel(number)} onClick={() => select(number)}>{format(number)}</button></li>)}
          </ul>
          <button type="button" className="btn btn-ghost" data-grid-page-action="next" aria-disabled={pending || page >= last}
            onClick={() => select(page + 1)}>{fa ? 'بعدی' : 'Next'}</button>
        </div>
        {pages > 7 && <PageJump fa={fa} pages={pages} disabled={pending} submit={select} />}
      </>}
    </nav>}
    <p className="br-grid-page-status" role="status" ref={status} tabIndex={-1} data-grid-page-status=""
      data-grid-page-status-hidden={show ? undefined : ''}>{announcement}</p>
  </>
}
