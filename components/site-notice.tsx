'use client'

import { useEffect, useRef, useState } from 'react'
import Link from '@/components/link'
import { Megaphone, X } from 'lucide-react'
import { supabaseConfigured } from '@/lib/env'
import { publicRest } from '@/lib/supabase/browser'
import { SITE_NOTICE } from '@/lib/site-notice'

const KEY = 'vj-notice-seen'

interface Notice {
  id: string
  title: string
  paragraphs: string[]
  link: string | null
  button: string
}

interface PopupRow {
  id: string
  title: string | null
  message: string
  link: string | null
}

/** Whether this visitor has already closed this notice. */
function seen(id: string) {
  try {
    return localStorage.getItem(KEY) === id
  } catch {
    return false
  }
}

/**
 * A big announcement box in the middle of the page, shown once per device. The newest active
 * pop-up set by an admin or moderator (Admin → Announcements) is shown; if there is none, the
 * built-in notice in lib/site-notice.ts is used while its date has not passed.
 */
export function SiteNotice() {
  const ref = useRef<HTMLDialogElement>(null)
  const [notice, setNotice] = useState<Notice | null>(null)

  useEffect(() => {
    let live = true
    const fallback = (): Notice | null => {
      const n = SITE_NOTICE
      // Stops by itself after the last day (India time).
      const today = new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10)
      return n && today <= n.until ? { id: n.id, title: n.title, paragraphs: n.paragraphs, link: null, button: n.button } : null
    }
    const pick = (n: Notice | null) => live && n && !seen(n.id) && setNotice(n)
    if (!supabaseConfigured) {
      pick(fallback())
      return
    }
    publicRest<PopupRow[]>('announcements?select=id,title,message,link&active=eq.true&popup=eq.true&order=created_at.desc&limit=1')
      .then((rows) => {
        const r = Array.isArray(rows) ? rows[0] : undefined
        pick(
          r
            ? {
                id: r.id,
                title: r.title ?? 'Announcement',
                paragraphs: r.message.split(/\n{1,}/).map((p) => p.trim()).filter(Boolean),
                link: r.link,
                button: 'Got it',
              }
            : fallback(),
        )
      })
      // Before the database change is applied there is no such column: use the built-in notice.
      .catch(() => pick(fallback()))
    return () => {
      live = false
    }
  }, [])

  useEffect(() => {
    if (!notice) return
    // A moment after the page appears, so it does not fight the opening animation.
    const t = setTimeout(() => {
      const el = ref.current
      if (el && !el.open) el.showModal()
    }, 1200)
    return () => clearTimeout(t)
  }, [notice])

  if (!notice) return null

  function close() {
    try {
      localStorage.setItem(KEY, notice!.id)
    } catch {
      // Ignore: it will show again next time.
    }
    ref.current?.close()
  }

  const link = notice.link
  const linkClass = 'mt-2 inline-flex h-11 w-full items-center justify-center rounded-xl border border-line text-sm font-medium hover:bg-surface-2'

  return (
    <dialog
      ref={ref}
      aria-labelledby="site-notice-title"
      onClose={close}
      onClick={(e) => e.target === ref.current && close()}
      className="m-auto max-h-[90dvh] w-[min(92vw,34rem)] overflow-y-auto rounded-3xl border border-line bg-surface p-0 text-ink shadow-card backdrop:bg-black/60 backdrop:backdrop-blur-sm"
    >
      <div className="relative p-6 sm:p-8">
        <button type="button" aria-label="Close" onClick={close} className="absolute right-3 top-3 grid size-9 place-items-center rounded-xl hover:bg-surface-2">
          <X className="size-5" />
        </button>
        <span className="grid size-12 place-items-center rounded-2xl bg-accent-soft text-accent">
          <Megaphone className="size-6" />
        </span>
        <h2 id="site-notice-title" className="mt-4 break-words pr-8 font-display text-2xl font-semibold leading-tight">
          {notice.title}
        </h2>
        <div className="mt-3 space-y-3 break-words text-[15px] leading-relaxed text-ink-2">
          {notice.paragraphs.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
        <button type="button" onClick={close} className="btn-primary mt-6 inline-flex h-12 w-full items-center justify-center rounded-xl text-sm font-semibold">
          {notice.button}
        </button>
        {link &&
          (link.startsWith('/') ? (
            <Link href={link} onClick={close} className={linkClass}>
              Open the link
            </Link>
          ) : (
            <a href={link} target="_blank" rel="noopener noreferrer" className={linkClass}>
              Open the link
            </a>
          ))}
      </div>
    </dialog>
  )
}
