'use client'

import { useRef, useState } from 'react'
import Link from '@/components/AppLink'
import { memberListsChanged } from './member-list-events'
import { followingLabels, type FollowingKind } from '@/modules/account/domain/following'

export default function FollowingControl({ kind, id, postId, memberId, initial, href, fa = true, removalOnly = false, describedBy }: {
  kind: FollowingKind
  id: number
  postId?: number
  memberId: number | null
  initial: boolean
  href: string
  fa?: boolean
  removalOnly?: boolean
  describedBy?: string
}) {
  const [following, setFollowing] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const saving = useRef(false)
  const target = followingLabels[kind]
  const noun = fa ? target.targetFa : target.targetEn
  const label = following ? (fa ? `لغو دنبال‌کردن ${noun}` : `Unfollow ${noun}`)
    : (fa ? `دنبال‌کردن ${noun}` : `Follow ${noun}`)
  if (!memberId) return <Link className="btn btn-ghost" href={`/login?next=${encodeURIComponent(href)}`}>{label}</Link>

  async function save() {
    if (saving.current || (removalOnly && !following)) return
    saving.current = true
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/my/following', {
        method: 'PUT', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ kind, id, postId, memberId, on: !following }),
      })
      const data = await response.json()
      if (!response.ok || typeof data.following !== 'boolean') {
        setMessage((fa && data.error) || (fa ? 'درخواست ذخیره نشد.' : 'Could not save your choice.'))
        return
      }
      setFollowing(data.following)
      setMessage(data.following ? (fa ? 'دنبال می‌کنید.' : 'Following.') : (fa ? 'دنبال‌کردن لغو شد.' : 'Unfollowed.'))
      if (kind !== 'author') memberListsChanged(`${kind}:${id}`)
    } catch {
      setMessage(fa ? 'ارتباط برقرار نشد.' : 'Could not connect.')
    } finally {
      setBusy(false)
      saving.current = false
    }
  }

  return <div>
    <button type="button" className="btn btn-ghost" aria-pressed={following} aria-describedby={describedBy}
      aria-disabled={busy || (removalOnly && !following)}
      onClick={() => void save()}>{removalOnly && !following ? (fa ? 'لغو شد' : 'Unfollowed') : label}</button>
    {message && <p role="status" className="ud-muted">{message}</p>}
  </div>
}
