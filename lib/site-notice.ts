/**
 * The big pop-up box shown once per device when someone opens the site.
 * Change `id` when the message changes so everyone sees the new one; set `until` so it stops by itself.
 */
export interface SiteNotice {
  id: string
  /** The last day it is shown (YYYY-MM-DD, India time). */
  until: string
  title: string
  paragraphs: string[]
  button: string
}

export const SITE_NOTICE: SiteNotice | null = {
  id: '2026-12-12-downtime',
  until: '2027-01-12',
  title: 'Sorry for the downtime — we are back',
  paragraphs: [
    'VJNOTES was unavailable for about two days (10–12 December). Our hosting provider paused the site after the free plan limit was reached, so nobody could open it.',
    'We have moved the site to a new server. All notes, accounts and papers are safe, and nothing was lost.',
    'For the next few days you may see a slow page or a small error while things settle. If a page does not open, refresh it. If you still see an old "payment required" message, wait a little or try mobile data.',
    'If something looks wrong, please tell us using the Suggest page. Thank you for your patience.',
  ],
  button: 'Got it',
}
