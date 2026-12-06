'use client'

import { useState, type FormEvent } from 'react'
import Link from '@/components/AppLink'
import Icon from '@/components/site/Icon'
import styles from './MyCollections.module.css'

type Collection = { id: number; title: string; description: string; cover: string; visibility: string; _count: { items: number } }
type Row = Collection & { ownerId: number }
type Saved = Collection & { shareToken: string | null; owner: { name: string } }

const VISIBILITY = {
  PRIVATE: { fa: 'خصوصی', en: 'Private' },
  UNLISTED: { fa: 'فقط با لینک', en: 'Unlisted' },
  PUBLIC: { fa: 'عمومی', en: 'Public' },
} as const

type Visibility = keyof typeof VISIBILITY

function CollectionCard({ row, href, detail, fa }: { row: Collection; href: string; detail: string; fa: boolean }) {
  const count = row._count.items.toLocaleString(fa ? 'fa-IR' : 'en-US')
  return <Link href={href} className={`collections-card ${styles.card}`}>
    <span className={`collections-cover ${styles.cover}`} aria-hidden="true">
      {row.cover ? <img src={row.cover} alt="" loading="lazy" /> : <Icon name="layers" size={30} />}
    </span>
    <span className={styles.cardBody}>
      <strong dir="auto">{row.title}</strong>
      <span className={styles.metadata}>
        {detail && <bdi>{detail}</bdi>}
        <span>{count} {fa ? 'مورد' : 'items'}</span>
      </span>
      {row.description && <span className={styles.description} dir="auto">{row.description}</span>}
    </span>
  </Link>
}

function NewCollectionForm({ fa }: { fa: boolean }) {
  const lang = fa ? 'fa' : 'en'
  const [title, setTitle] = useState('')
  const [visibility, setVisibility] = useState<Visibility>('PRIVATE')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const name = title.trim()
    if (!name) {
      setError(fa ? 'عنوان مجموعه را وارد کنید.' : 'Enter a collection title.')
      return
    }

    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/collections', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title: name, visibility }),
      })
      if (!response.ok) throw new Error('Collection creation failed')
      const { id } = await response.json()
      if (!Number.isSafeInteger(id) || id < 1) throw new Error('Invalid collection ID')
      window.location.assign(`/collections/${id}`)
    } catch {
      setError(fa ? 'مجموعه ساخته نشد. دوباره تلاش کنید.' : 'The collection could not be created. Try again.')
      setBusy(false)
    }
  }

  return <form className={`ud-card collections-create ${styles.form}`} aria-labelledby="collections-create-title" onSubmit={create}>
      <header className={styles.formHeader}>
        <span className={styles.icon} aria-hidden="true"><Icon name="folder" size={21} /></span>
        <h2 id="collections-create-title">{fa ? 'مجموعهٔ تازه' : 'New collection'}</h2>
      </header>
      <div className={styles.field}>
        <label htmlFor="collection-title">{fa ? 'عنوان' : 'Title'}</label>
        <input className="input" id="collection-title" dir="auto" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} required readOnly={busy} />
      </div>
      <div className={styles.field}>
        <label htmlFor="collection-visibility">{fa ? 'نمایش' : 'Visibility'}</label>
        <select id="collection-visibility" className="input" value={visibility} onChange={(event) => setVisibility(event.target.value as Visibility)} disabled={busy}>
          {Object.entries(VISIBILITY).map(([value, label]) => <option value={value} key={value}>{label[lang]}</option>)}
        </select>
      </div>
      <button className="btn btn-primary" type="submit" disabled={busy}>
        <Icon name={busy ? 'clock' : 'plus'} size={18} />
        {busy ? (fa ? 'در حال ساخت…' : 'Creating…') : (fa ? 'ساخت مجموعه' : 'Create collection')}
      </button>
      {error && <p role="alert" className={styles.error}>{error}</p>}
    </form>
}

export default function MyCollectionsClient({ initial, saved, ownerId, fa }: { initial: Row[]; saved: Saved[]; ownerId: number; fa: boolean }) {
  const lang = fa ? 'fa' : 'en'
  return <div className={styles.workspace} data-workspace-collections="member">
    <NewCollectionForm fa={fa} />

    <section className={styles.section} aria-labelledby="collections-owned-title">
      <h2 id="collections-owned-title">{fa ? 'فهرست مجموعه‌ها' : 'Collection list'}</h2>
      {initial.length ? <div className={`collections-owned ${styles.cards}`}>
        {initial.map((row) => {
          const label = row.visibility === 'EDITORIAL'
            ? (fa ? 'منتخب تحریریه' : 'Featured')
            : (VISIBILITY[row.visibility as Visibility]?.[lang] ?? VISIBILITY.PRIVATE[lang])
          const detail = row.ownerId === ownerId ? label : `${fa ? 'همکار' : 'Collaborator'} · ${label}`
          return <CollectionCard key={row.id} href={`/collections/${row.id}`} row={row} detail={detail} fa={fa} />
        })}
      </div> : <div className={styles.empty}>
        <span className={styles.icon} aria-hidden="true"><Icon name="layers" size={25} /></span>
        <p>{fa ? 'هنوز مجموعه‌ای نساخته‌اید.' : 'You have not created a collection yet.'}</p>
        <span>{fa ? 'برای شروع، عنوان و نحوهٔ نمایش مجموعه را انتخاب کنید.' : 'Choose a title and visibility to start your first collection.'}</span>
      </div>}
    </section>

    {saved.length > 0 && <section className={`${styles.section} ${styles.saved}`} aria-labelledby="collections-saved-title">
      <h2 id="collections-saved-title">{fa ? 'مجموعه‌های ذخیره‌شده' : 'Saved collections'}</h2>
      <div className={`collections-grid ${styles.cards}`}>
        {saved.map((row) => {
          const query = row.visibility === 'UNLISTED' && row.shareToken ? `?share=${encodeURIComponent(row.shareToken)}` : ''
          return <CollectionCard key={row.id} href={`/collections/${row.id}${query}`} row={row} detail={row.owner.name} fa={fa} />
        })}
      </div>
    </section>}
  </div>
}
