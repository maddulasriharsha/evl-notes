import { downloadName } from '@/lib/format'

/** Days a verified Drive copy must exist before the Storage original may be removed (0 = right after the copy is verified). */
export const KEEP_ORIGINAL_DAYS = 0

const DAY = 24 * 60 * 60 * 1000

/** Is a file backed up long enough ago that its original can go? */
export function isDueForRemoval(backedUpAt: string | Date, now: Date = new Date(), days = KEEP_ORIGINAL_DAYS): boolean {
  const t = typeof backedUpAt === 'string' ? Date.parse(backedUpAt) : backedUpAt.getTime()
  return Number.isFinite(t) && now.getTime() - t >= days * DAY
}

/** The moment from which a backed-up file counts as due (for the database query). */
export function removalCutoff(now: Date = new Date(), days = KEEP_ORIGINAL_DAYS): string {
  return new Date(now.getTime() - days * DAY).toISOString()
}

export interface NamedNote {
  name: string
  mime: string
  backup_drive_id: string | null
  drive_id: string | null
}

/**
 * Which of the site's own Drive files need a new name, because a Drive download is saved under the
 * file's name in Drive. Only files listed from the site's folder are considered, so pasted links to
 * other people's files are never touched. `notes` must be oldest first: when several notes point at
 * one file, the note it is the backup of wins, else the first one that linked it.
 */
export function planRenames(files: { id: string; name: string }[], notes: NamedNote[]): { id: string; name: string }[] {
  const owner = new Map<string, NamedNote>()
  for (const n of notes) if (n.backup_drive_id && !owner.has(n.backup_drive_id)) owner.set(n.backup_drive_id, n)
  for (const n of notes) if (n.drive_id && !owner.has(n.drive_id)) owner.set(n.drive_id, n)
  return files.flatMap((f) => {
    const note = owner.get(f.id)
    if (!note) return []
    // The file's current name is the best guide to its real ending (.pdf, .docx, …).
    const name = downloadName(note.name, note.mime, f.name)
    return name === f.name ? [] : [{ id: f.id, name }]
  })
}

/**
 * The Drive copy may replace the original only if it is the same size, still in the folder
 * (not in the bin) and still readable by anyone with the link.
 */
export function copyIsSafe(copy: { size: number | null; trashed: boolean; public: boolean }, expectedSize: number | null): boolean {
  if (copy.trashed || !copy.public) return false
  return expectedSize !== null && copy.size === expectedSize
}
