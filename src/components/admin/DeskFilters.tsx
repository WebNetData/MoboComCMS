import type { FormEvent, ReactNode } from 'react'

export type DeskOption = readonly [value: string, label: string]

export function DeskFilters({ label, children, onSubmit }: {
  label: string
  children: ReactNode
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void
}) {
  return <form className="sa-toolbar" role="search" aria-label={label} onSubmit={onSubmit ?? (event => event.preventDefault())}>
    {children}
  </form>
}

export function DeskSelect({ label, value, options, onChange }: {
  label: string
  value: string
  options: readonly DeskOption[]
  onChange: (value: string) => void
}) {
  return <label className="sa-field"><span>{label}</span>
    <select className="select" value={value} onChange={event => onChange(event.target.value)}>
      {options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
    </select>
  </label>
}
