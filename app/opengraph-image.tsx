import { SHARE_SIZE, shareCard } from '@/lib/share-card'

export const alt = 'VJNOTES'
export const size = SHARE_SIZE
export const contentType = 'image/png'

/**
 * The link preview for every page without a card of its own (the home page, shared files). Without it,
 * chat apps pick a picture from the page, which can be a question paper's first page.
 */
export default function Image() {
  return shareCard({
    kicker: 'VNR VJIET',
    title: 'Class notes for every branch',
    subtitle: 'Notes, question papers and question banks · free, no sign-in',
  })
}
