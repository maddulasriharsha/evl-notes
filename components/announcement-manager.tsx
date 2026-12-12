'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Megaphone } from 'lucide-react'
import { supabaseBrowser } from '@/lib/supabase/browser'
import { timeAgo } from '@/lib/format'

export interface AnnouncementRow {
  id: string
  message: string
  link: string | null
  active: boolean
  created_at: string
  popup?: boolean
  title?: string | null
}

/**
 * Post an announcement and switch old ones off. Staff only (enforced by the database).
 * Either a one-line bar at the top, or a pop-up box in the middle of the page (longer text, shown once per visitor).
 */
export function AnnouncementManager({ userId, items, popupReady }: { userId: string; items: AnnouncementRow[]; popupReady: boolean }) {
  const router = useRouter()
  const [popup, setPopup] = useState(false)
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [link, setLink] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const maxText = popup ? 1500 : 200

  async function post(e: React.FormEvent) {
    e.preventDefault()
    const text = message.trim()
    if (!text) return
    if (popup && !title.trim()) return setError('Give the pop-up a title.')
    const target = link.trim()
    if (target && !/^(\/[^/]|https:\/\/\S+$)/.test(target)) {
      return setError('The link must start with / (a page on this site) or https://')
    }
    setBusy('post')
    setError(null)
    const { error } = await supabaseBrowser()
      .from('announcements')
      .insert({
        message: text.slice(0, maxText),
        link: target || null,
        created_by: userId,
        ...(popup ? { popup: true, title: title.trim().slice(0, 100) } : {}),
      })
    setBusy(null)
    if (error) return setError(error.message)
    setMessage('')
    setTitle('')
    setLink('')
    router.refresh()
  }

  async function toggle(row: AnnouncementRow) {
    setBusy(row.id)
    setError(null)
    const { error } = await supabaseBrowser().from('announcements').update({ active: !row.active }).eq('id', row.id)
    setBusy(null)
    if (error) return setError(error.message)
    router.refresh()
  }

  const field = 'mt-2 w-full rounded-xl border border-line bg-bg px-3 text-sm outline-none focus:border-accent'

  return (
    <div className="max-w-2xl">
      <form onSubmit={post} className="rounded-2xl border border-line bg-surface p-5 shadow-card">
        <h2 className="flex items-center gap-2 font-semibold">
          <Megaphone className="size-4 text-accent" /> New announcement
        </h2>
        <p className="mt-1 text-xs text-ink-3">
          {popup
            ? 'Shown as a box in the middle of the page the first time each visitor opens the site. Only the newest active pop-up is shown. Visitors close it with the X or the button, and it does not come back for them.'
            : 'Shown as a bar at the top of the site. Up to five active announcements take turns in the bar, newest first; switch one off below to stop showing it. Visitors can dismiss each one.'}
        </p>

        {popupReady && (
          <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" checked={popup} onChange={(e) => setPopup(e.target.checked)} className="size-4 accent-[var(--color-accent)]" />
            Show as a pop-up box (for longer messages)
          </label>
        )}

        {popup && (
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value.slice(0, 100))}
            placeholder="Title, e.g. Sorry for the downtime"
            aria-label="Pop-up title"
            className={`${field} h-11`}
          />
        )}
        {popup ? (
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value.slice(0, maxText))}
            placeholder="The message. A new line starts a new paragraph."
            aria-label="Pop-up message"
            rows={6}
            className={`${field} py-2.5`}
          />
        ) : (
          <input
            value={message}
            onChange={(e) => setMessage(e.target.value.slice(0, maxText))}
            placeholder="e.g. Mid-2 question papers are up for every subject"
            aria-label="Announcement"
            className={`${field} h-11`}
          />
        )}
        {popup && <p className="mt-1 text-right text-xs text-ink-3">{message.length}/{maxText}</p>}
        <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Link (optional), e.g. /requests" aria-label="Link" className={`${field} h-11`} />
        {error && <p className="mt-2 text-sm text-danger">{error}</p>}
        {!popupReady && <p className="mt-2 text-xs text-ink-3">Pop-up announcements need one database update (the popup SQL) before they can be used.</p>}
        <button disabled={busy === 'post' || !message.trim()} className="mt-3 inline-flex h-11 items-center gap-2 rounded-xl bg-ink px-4 text-sm font-medium text-bg hover:opacity-90 disabled:opacity-40">
          {busy === 'post' && <Loader2 className="size-4 animate-spin" />} {popup ? 'Post pop-up' : 'Post announcement'}
        </button>
      </form>

      <ul className="mt-5 space-y-2">
        {items.map((a) => (
          <li key={a.id} className="flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3">
            <div className="min-w-0 flex-1">
              {a.popup && a.title && <p className={`break-words text-sm font-medium ${a.active ? '' : 'text-ink-3 line-through'}`}>{a.title}</p>}
              <p className={`line-clamp-3 break-words text-sm ${a.active ? '' : 'text-ink-3 line-through'}`}>{a.message}</p>
              <p className="text-xs text-ink-3">
                {a.popup ? 'Pop-up · ' : ''}
                {timeAgo(a.created_at)}
                {a.link && ` · ${a.link}`}
              </p>
            </div>
            <button
              type="button"
              disabled={busy === a.id}
              onClick={() => toggle(a)}
              className="h-8 shrink-0 rounded-lg border border-line px-2.5 text-xs font-medium hover:bg-surface-2 disabled:opacity-50"
            >
              {a.active ? 'Turn off' : 'Turn on'}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
