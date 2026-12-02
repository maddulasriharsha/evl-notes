import { ImageResponse } from 'next/og'

export const SHARE_SIZE = { width: 1200, height: 630 }

/** The picture WhatsApp, Telegram and Instagram show when a subject or chapter link is pasted. */
export function shareCard({ kicker, title, subtitle }: { kicker: string; title: string; subtitle?: string }) {
  const size = title.length > 60 ? 54 : title.length > 36 ? 66 : 80
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: '#050505',
          color: '#ffffff',
          padding: '64px 72px',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          {/* The site's own logo, the same drawing as app/icon.svg. */}
          <svg width="72" height="72" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
            <rect x="0.75" y="0.75" width="62.5" height="62.5" rx="16" fill="#000" stroke="#ffffff" strokeOpacity="0.4" strokeWidth="1.5" />
            <g fill="#ffffff" transform="translate(4 4) scale(0.875)">
              <path d="M26 28Q29 43 41 46Q29 49 26 63Q23 49 9 46Q23 43 26 28Z" />
              <path d="M30 42C42 38 51 30 62 12C52 33 41 45 28 52Z" />
              <path d="M5 10C11 24 17 35 25 44L22 48C15 38 8 25 5 10Z" />
            </g>
          </svg>
          <div style={{ fontSize: 40, fontWeight: 800, letterSpacing: 2 }}>VJNOTES</div>
          <div style={{ marginLeft: 12, fontSize: 24, color: '#a1a1aa', border: '2px solid #3f3f46', borderRadius: 999, padding: '4px 18px' }}>
            VNR VJIET
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ fontSize: 28, color: '#a1a1aa', letterSpacing: 4, textTransform: 'uppercase' }}>{kicker}</div>
          <div style={{ fontSize: size, fontWeight: 800, lineHeight: 1.1 }}>{title}</div>
          {subtitle ? <div style={{ fontSize: 34, color: '#d4d4d8' }}>{subtitle}</div> : null}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 28, color: '#a1a1aa' }}>
          <div>Free class notes, question papers and question banks</div>
          <div style={{ color: '#ffffff', fontWeight: 700 }}>vj-notes.me</div>
        </div>
      </div>
    ),
    SHARE_SIZE,
  )
}
