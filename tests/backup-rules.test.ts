import { describe, expect, it } from 'vitest'
import { copyIsSafe, isDueForRemoval, planRenames, removalCutoff } from '@/lib/backup-rules'

const now = new Date('2026-10-20T12:00:00Z')

describe('isDueForRemoval', () => {
  it('waits three full days', () => {
    expect(isDueForRemoval('2026-10-17T12:00:00Z', now, 3)).toBe(true)
    expect(isDueForRemoval('2026-10-17T12:00:01Z', now, 3)).toBe(false)
    expect(isDueForRemoval('2026-10-19T12:00:00Z', now, 3)).toBe(false)
  })
  it('never removes on a bad date', () => {
    expect(isDueForRemoval('not a date', now)).toBe(false)
  })
  it('gives the database the same cutoff', () => {
    expect(removalCutoff(now, 3)).toBe('2026-10-17T12:00:00.000Z')
  })
})

describe('copyIsSafe', () => {
  it('needs the same size, not in the bin, and shared', () => {
    expect(copyIsSafe({ size: 1000, trashed: false, public: true }, 1000)).toBe(true)
    expect(copyIsSafe({ size: 999, trashed: false, public: true }, 1000)).toBe(false)
    expect(copyIsSafe({ size: 1000, trashed: true, public: true }, 1000)).toBe(false)
    expect(copyIsSafe({ size: 1000, trashed: false, public: false }, 1000)).toBe(false)
    expect(copyIsSafe({ size: null, trashed: false, public: true }, 1000)).toBe(false)
    expect(copyIsSafe({ size: 1000, trashed: false, public: true }, null)).toBe(false)
  })
})

describe('planRenames', () => {
  const note = (name: string, backup: string | null, drive: string | null = null) => ({ name, mime: 'application/pdf', backup_drive_id: backup, drive_id: drive })

  it('names the site’s Drive files after their notes and leaves other files alone', () => {
    const files = [
      { id: 'a', name: '1234-Unit-2-notes.pdf' },
      { id: 'b', name: 'ab12cd34-slides.pptx' },
      { id: 'db', name: 'vjnotes-database-2026-11-28.json' },
    ]
    expect(planRenames(files, [note('Unit 2', 'a'), note('Slides', null, 'b'), note('Elsewhere', null, 'not-ours')])).toEqual([
      { id: 'a', name: 'Unit 2 - vj-notes.me.pdf' },
      { id: 'b', name: 'Slides - vj-notes.me.pptx' },
    ])
  })

  it('does nothing once the name is right, and a later link cannot rename the file', () => {
    const files = [{ id: 'a', name: 'Unit 2 - vj-notes.me.pdf' }]
    expect(planRenames(files, [note('Someone else’s title', null, 'a'), note('Unit 2', 'a')])).toEqual([])
    expect(planRenames(files, [note('Unit 2', null, 'a'), note('Copied link', null, 'a')])).toEqual([])
  })
})
