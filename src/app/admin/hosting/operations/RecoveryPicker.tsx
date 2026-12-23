'use client'

import { useState } from 'react'
import type { RecoveryInventory } from '@/modules/hosting/domain/recovery'
import { faDate, Notice, useJson } from '../../store/shared'

const readiness: Record<RecoveryInventory['readiness'], string> = {
  ready: 'سرور برای بررسی بازیابی خاموش است.',
  'server-on': 'برای بازیابی، ابتدا سرور را خاموش کنید و فهرست را دوباره بخوانید.',
  protected: 'حفاظت بازیابی سرور فعال است.',
  unavailable: 'آمادگی سرور برای بازیابی تأیید نشد.',
}

export default function RecoveryPicker({ serviceId, selected, select, account }: {
  serviceId: number; selected: string; select: (imageId: string) => void; account: boolean
}) {
  const [page, setPage] = useState(1)
  const { data, error, loading, reload } = useJson<RecoveryInventory & { serviceId: number }>(
    '/api/admin/hosting/operations?recoveryServiceId=' + serviceId + '&recoveryPage=' + page,
  )
  const inventory = data?.serviceId === serviceId && data.snapshotPage === page && !error ? data : null
  function moveSnapshotPage(target: number) {
    select('')
    setPage(target)
  }
  return <>
    {error && <Notice tone="error">{error}</Notice>}
    {inventory && <p className="sa-hint" role="status">
      {account && inventory.readiness === 'ready' ? 'حساب برای بازیابی قابل بررسی است.' : readiness[inventory.readiness]}
    </p>}
    {inventory?.archivesUnavailable && <p className="sa-hint" role="status">برخی آرشیوهای پشتیبان از Proxmox قابل بررسی نبودند.</p>}
    {!inventory && loading && <p role="status">در حال دریافت نسخه‌های بازیابی…</p>}
    {inventory && inventory.images.length === 0 && <p className="sa-hint">نسخهٔ آمادهٔ بازیابی برای این سرویس پیدا نشد.</p>}
    {inventory && inventory.images.length > 0 && <label className="sa-field">
      <span>نسخهٔ بازیابی</span>
      <select className="input" value={selected} onChange={event => select(event.target.value)}
        disabled={loading || inventory.readiness !== 'ready'}>
        <option value="">انتخاب کنید</option>
        {inventory.images.map(image => <option key={image.id} value={image.id}>
          {image.id.startsWith('pve-archive-') ? 'آرشیو پشتیبان' : image.kind === 'backup' ? 'پشتیبان' : 'اسنپ‌شات'}
          {' · '}{faDate(image.createdAt, true)}{' · '}{image.id.replace(/^pve-archive-/, '').slice(0, 16)}
        </option>)}
      </select>
    </label>}
    <div className="hx-row">
      {page > 1 && <button className="btn btn-ghost" type="button" disabled={loading}
        onClick={() => moveSnapshotPage(page - 1)}>نسخه‌های جدیدتر</button>}
      {inventory?.hasOlderSnapshots && page < 10_000 && <button className="btn btn-ghost" type="button" disabled={loading}
        onClick={() => moveSnapshotPage(page + 1)}>نسخه‌های قدیمی‌تر</button>}
      <button className="btn btn-ghost" type="button" disabled={loading} onClick={() => {
        select('')
        void reload()
      }}>بازخوانی نسخه‌های بازیابی</button>
    </div>
  </>
}
