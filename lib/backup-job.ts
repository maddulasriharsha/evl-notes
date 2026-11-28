import 'server-only'

import { copyIsSafe, KEEP_ORIGINAL_DAYS, planRenames, removalCutoff, type NamedNote } from '@/lib/backup-rules'
import { deleteBackup, driveBackupConfigured, inspectBackup, listFolderFiles, md5, renameBackup, uploadBackup } from '@/lib/drive-backup'
import { publicFileUrl, STORAGE_BUCKET } from '@/lib/env'
import { downloadName } from '@/lib/format'
import { adminConfigured, supabaseAdmin } from '@/lib/supabase/admin'

export interface BackupReport {
  configured: boolean
  backedUp: number
  removed: number
  /** Drive copies given their download name. */
  renamed: number
  failed: number
  stoppedEarly: boolean
  errors: string[]
}

type PendingRow = { id: string; name: string; storage_path: string; mime: string; size_bytes: number }
type DueRow = { id: string; storage_path: string; size_bytes: number; backup_drive_id: string }

const short = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 300)

export function backupReady() {
  return adminConfigured() && driveBackupConfigured()
}

/**
 * One pass of the job:
 *   1. Originals whose Drive copy is old enough (KEEP_ORIGINAL_DAYS) and still intact are removed from Storage.
 *   2. New uploads are copied to Drive, checked (size and checksum) and recorded. With KEEP_ORIGINAL_DAYS = 0
 *      the original is removed right away, as soon as the Drive copy has been verified.
 *   3. Drive files whose name is not the download name (older copies, renamed notes) are renamed.
 * It stops when the time budget is used up; the next run picks up where this one left off.
 * An original is only ever removed after the Drive copy has been looked at again just beforehand.
 */
export async function runBackup(budgetMs = 45_000): Promise<BackupReport> {
  const report: BackupReport = { configured: backupReady(), backedUp: 0, removed: 0, renamed: 0, failed: 0, stoppedEarly: false, errors: [] }
  if (!report.configured) return report
  const deadline = Date.now() + budgetMs
  const db = supabaseAdmin()
  const now = new Date().toISOString()

  // ---- 1. remove originals that have a verified, week-old copy
  const { data: due } = await db
    .from('files')
    .select('id, storage_path, size_bytes, backup_drive_id')
    .not('backup_drive_id', 'is', null)
    .is('original_removed_at', null)
    .not('storage_path', 'is', null)
    .lte('backed_up_at', removalCutoff())
    .limit(100)
  for (const f of (due ?? []) as DueRow[]) {
    if (Date.now() > deadline) {
      report.stoppedEarly = true
      break
    }
    try {
      const copy = await inspectBackup(f.backup_drive_id)
      if (!copy.exists || !copyIsSafe(copy, f.size_bytes)) {
        report.failed += 1
        await db.from('files').update({ backup_error: 'Drive copy is missing, in the bin, private or a different size; original kept' }).eq('id', f.id)
        continue
      }
      const removed = await db.storage.from(STORAGE_BUCKET).remove([f.storage_path])
      if (removed.error) throw new Error(removed.error.message)
      await db.from('files').update({ original_removed_at: new Date().toISOString(), backup_error: null }).eq('id', f.id)
      report.removed += 1
    } catch (e) {
      report.failed += 1
      report.errors.push(`remove ${f.id}: ${short(e)}`)
    }
  }

  // ---- 2. copy new uploads to Drive
  if (!report.stoppedEarly) {
    const { data: pending } = await db
      .from('files')
      .select('id, name, storage_path, mime, size_bytes')
      .is('backup_drive_id', null)
      .is('drive_id', null)
      .not('storage_path', 'is', null)
      .order('created_at', { ascending: true })
      .limit(200)
    for (const f of (pending ?? []) as PendingRow[]) {
      if (Date.now() > deadline) {
        report.stoppedEarly = true
        break
      }
      let uploaded: string | null = null
      try {
        const res = await fetch(publicFileUrl(f.storage_path))
        if (!res.ok) throw new Error(`download failed (${res.status})`)
        const bytes = new Uint8Array(await res.arrayBuffer())
        if (bytes.length !== f.size_bytes) throw new Error(`size mismatch: stored ${bytes.length}, expected ${f.size_bytes}`)
        const copy = await uploadBackup({ name: downloadName(f.name, f.mime, f.storage_path), mime: f.mime, bytes })
        uploaded = copy.id
        if (copy.size !== bytes.length || copy.md5 !== md5(bytes)) throw new Error('Drive copy does not match the original')
        const { data: written } = await db
          .from('files')
          .update({ backup_drive_id: copy.id, backed_up_at: now, backup_error: null })
          .eq('id', f.id)
          .is('backup_drive_id', null)
          .select('id')
        if (!written || written.length === 0) {
          // Another run got there first: drop our duplicate.
          await deleteBackup(copy.id).catch(() => undefined)
        } else {
          report.backedUp += 1
          if (KEEP_ORIGINAL_DAYS === 0) {
            // The copy's size and checksum were just checked, so the original can go now.
            const gone = await db.storage.from(STORAGE_BUCKET).remove([f.storage_path])
            if (gone.error) throw new Error(`copied, but the original could not be removed: ${gone.error.message}`)
            await db.from('files').update({ original_removed_at: new Date().toISOString() }).eq('id', f.id)
            report.removed += 1
          }
        }
      } catch (e) {
        report.failed += 1
        report.errors.push(`backup ${f.id}: ${short(e)}`)
        // Only drop the Drive copy if it was never recorded; a recorded copy must stay.
        const recorded = uploaded
          ? ((await db.from('files').select('backup_drive_id').eq('id', f.id).maybeSingle()).data as { backup_drive_id: string | null } | null)?.backup_drive_id === uploaded
          : false
        if (uploaded && !recorded) await deleteBackup(uploaded).catch(() => undefined)
        await db.from('files').update({ backup_error: short(e) }).eq('id', f.id)
      }
    }
  }
  // ---- 3. give Drive files their download names
  if (!report.stoppedEarly) {
    try {
      const notes: NamedNote[] = []
      for (let from = 0; ; from += 1000) {
        const { data, error } = await db
          .from('files')
          .select('name, mime, backup_drive_id, drive_id')
          .or('backup_drive_id.not.is.null,drive_id.not.is.null')
          .order('created_at', { ascending: true })
          .order('id', { ascending: true })
          .range(from, from + 999)
        if (error) throw new Error(error.message)
        notes.push(...((data ?? []) as NamedNote[]))
        if (!data || data.length < 1000) break
      }
      for (const r of planRenames(await listFolderFiles(), notes)) {
        if (Date.now() > deadline) {
          report.stoppedEarly = true
          break
        }
        try {
          await renameBackup(r.id, r.name)
          report.renamed += 1
        } catch (e) {
          report.failed += 1
          report.errors.push(`rename ${r.id}: ${short(e)}`)
        }
      }
    } catch (e) {
      report.errors.push(`renaming: ${short(e)}`)
    }
  }
  report.errors = report.errors.slice(0, 5)
  return report
}

export interface BackupStatus {
  uploaded: number
  backedUp: number
  waiting: number
  removed: number
  errors: number
  /** Notes saved as Google Drive links: no file is stored on the site, so there is nothing to copy. */
  links: number
}

/** Counts for the admin page. */
export async function backupStatus(): Promise<BackupStatus | null> {
  if (!adminConfigured()) return null
  const db = supabaseAdmin()
  const head = () => db.from('files').select('id', { count: 'exact', head: true }).is('drive_id', null).not('storage_path', 'is', null)
  const linkHead = db.from('files').select('id', { count: 'exact', head: true }).not('drive_id', 'is', null).is('deleted_at', null)
  const [uploaded, backedUp, removed, errors, links] = await Promise.all([
    head(),
    head().not('backup_drive_id', 'is', null),
    head().not('original_removed_at', 'is', null),
    head().not('backup_error', 'is', null).is('original_removed_at', null),
    linkHead,
  ])
  if (uploaded.error) return null
  const n = (r: { count: number | null }) => r.count ?? 0
  return { uploaded: n(uploaded), backedUp: n(backedUp), waiting: n(uploaded) - n(backedUp), removed: n(removed), errors: n(errors), links: n(links) }
}
