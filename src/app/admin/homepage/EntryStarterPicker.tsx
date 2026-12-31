import type { EntryStarter } from '@/modules/site/domain/entry-probe'
import styles from './homepage.module.css'

export default function EntryStarterPicker({ starters, selected, disabled, onChange }: {
  starters: EntryStarter[]
  selected: EntryStarter
  disabled: boolean
  onChange: (id: string) => void
}) {
  return <section className={styles.starter} data-entry-starter="" aria-label="انتخاب طرح اولیه">
    <div className={styles.wireframe} aria-hidden="true">
      {selected.rows.map((columns, row) => <div key={row}>
        {columns.map((width, index) => <span key={index} style={{ flexGrow: width }} />)}
      </div>)}
    </div>
    <div>
      <label className={styles.field}>طرح اولیهٔ پیش‌نویس‌های جدید
        <select className="select" disabled={disabled} value={selected.id}
          onChange={event => onChange(event.target.value)} aria-describedby="hp-starter-info">
          {starters.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
      </label>
      <p id="hp-starter-info" role="status">{selected.description} · {selected.rows.length.toLocaleString('fa-IR')} بخش</p>
    </div>
  </section>
}
