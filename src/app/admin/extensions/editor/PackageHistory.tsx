export type PackageRevisionRow = {
  at: string
  path: string
  actor: string
  note: string
  restorable: boolean
  token: string
}

const timestamp = {
  fa: new Intl.DateTimeFormat('fa-IR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Tehran' }),
  en: new Intl.DateTimeFormat('en-US', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Tehran' }),
}

export default function PackageHistory({ revisions, fa, label, disabled, onCompare, onRestore }: {
  revisions: PackageRevisionRow[]
  fa: boolean
  label: (english: string, persian: string) => string
  disabled: boolean
  onCompare: (token: string, trigger: HTMLButtonElement) => void
  onRestore: (index: number) => void
}) {
  const date = timestamp[fa ? 'fa' : 'en']
  return <aside className="pe-history" aria-label={label('History', 'تاریخچه')}>
    <strong>{label('History', 'تاریخچه')}</strong>
    {!revisions.length && <p className="muted text-sm">{label('No changes yet.', 'هنوز تغییری ثبت نشده است.')}</p>}
    <ol>{revisions.map((revision, index) => <li key={revision.token}>
      <span dir="ltr">{revision.path === '*' ? label('package', 'بسته') : revision.path}</span>
      <small>{revision.note} · <time dateTime={revision.at}>{date.format(new Date(revision.at))}</time></small>
      <small dir="ltr">{revision.actor}</small>
      {revision.restorable && <div className="pe-history-actions">
        <button type="button" className="btn btn-ghost btn-sm" onClick={event => onCompare(revision.token, event.currentTarget)} disabled={disabled}>{label('Compare', 'مقایسه')}</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onRestore(index)} disabled={disabled}>{label('Restore previous', 'بازگردانی نسخهٔ قبل')}</button>
      </div>}
    </li>)}</ol>
  </aside>
}
