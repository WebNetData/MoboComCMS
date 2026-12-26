import Link from '@/components/AppLink'
import Icon from '@/components/site/Icon'
import { formatBytes } from '@/components/media/api'
import { directionOfLanguage, languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { storeCheckoutLanguagePath } from '@/modules/checkout/domain/language'
import { productDownloadCopy } from '@/modules/store/domain/product-download-copy'
import s from './ProductFiles.module.css'

type Access = { open: boolean; reason: string; files: { id: number; label: string; filename: string; sizeBytes: string; sha256: string }[] }

export function FileStoreDoor({ settings }: { settings: { showFileStore: boolean; fileStoreName?: string; fileStoreTitle: string; fileStoreDescription: string } }) {
  if (!settings.showFileStore) return null
  return <Link className={s.door} href="/products?files=1"><span className={s.doorIcon}><Icon name="download" size={31} /></span><div><small>{settings.fileStoreName || 'فروشگاه فایل'}</small><h2>{settings.fileStoreTitle}</h2><p>{settings.fileStoreDescription}</p></div><span className={s.doorAction}>کشف فایل‌ها<Icon name="arrow" size={19} /></span></Link>
}

export default function ProductDownloads({ access, slug, title, anchor = 'downloads', orderId, locale = 'fa' }: {
  access: Access
  slug: string
  title: string
  anchor?: string
  orderId?: number
  locale?: 'fa' | TranslationLocale
}) {
  const copy = productDownloadCopy(locale)
  const product = '/products/' + encodeURIComponent(slug)
  const heading = anchor + '-title'
  const [beforeTitle, afterTitle] = copy.files.split('{title}')
  const description = access.reason === 'purchased' ? copy.purchased : access.reason === 'free' ? copy.included : copy.howToAccess
  return <section id={anchor} className={s.downloads} aria-labelledby={heading} lang={languageTag(locale)} dir={directionOfLanguage(locale)}>
    <header className={s.header}>
      <div>
        <span className={s.eyebrow}><Icon name="download" size={16} />{copy.delivery}</span>
        <h2 id={heading}>{beforeTitle}<bdi>{title}</bdi>{afterTitle}</h2>
        <p>{description}</p>
      </div>
      <span className={s.status}><Icon name={access.open ? 'check' : 'lock'} size={16} />{access.open ? copy.active : copy.required}</span>
    </header>
    {!access.files.length ? <p className={s.note}>{copy.empty}</p> : <ul className={s.list}>{access.files.map(file => <li key={file.id}>
      <span className={s.fileIcon}><Icon name="file" size={24} /></span>
      <div className={s.fileName}><h3 dir="auto">{file.label}</h3><span dir="auto">{file.filename}</span><small dir="ltr">{formatBytes(Number(file.sizeBytes))}</small></div>
      {access.open
        ? <a className={s.download} href={`/api/store/files/${file.id}${orderId && access.reason === 'purchased' ? `?order=${orderId}` : ''}`}><Icon name="download" size={16} />{copy.download}</a>
        : <span className={s.locked}><Icon name="lock" size={16} />{copy.locked}</span>}
    </li>)}</ul>}
    {!access.open && <div className={s.footer}>
      {access.reason === 'login'
        ? <Link className="btn btn-primary" href={`/login?next=${encodeURIComponent(storeCheckoutLanguagePath(product + '#downloads', locale))}`}>{copy.signIn}</Link>
        : <Link className="btn btn-primary" href={storeCheckoutLanguagePath(product + '#product-purchase', locale)}>{copy.pricing}</Link>}
      <p className={s.note}>{copy.orderNote}</p>
    </div>}
  </section>
}
