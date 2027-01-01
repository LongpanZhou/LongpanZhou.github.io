import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import type { ReactNode } from 'react'
import Site from './site'
import { SITE_TITLE as title } from '../src/data/titles'
import { PRELOAD, RESTORE_ADDRESS } from './head-scripts'
import './notice.css'

// Both are open fonts (SIL Open Font License, see the folder). Cinzel, for titles, has capitals only. Alegreya
// Sans is for everything that is read.
const heading = localFont({
  src: '../src/theme/fonts/Cinzel-400-900.woff2',
  weight: '400 900',
  variable: '--font-heading',
  fallback: ['Times New Roman', 'serif'],
})
const text = localFont({
  src: [
    { path: '../src/theme/fonts/AlegreyaSans-400.woff2', weight: '400' },
    { path: '../src/theme/fonts/AlegreyaSans-500.woff2', weight: '500' },
    { path: '../src/theme/fonts/AlegreyaSans-700.woff2', weight: '700' },
  ],
  variable: '--font-text',
  fallback: ['Helvetica', 'Arial', 'sans-serif'],
})

const description =
  'Portfolio featuring projects in deep learning, kernel development, 3D graphics, and web development.'

export const metadata: Metadata = {
  metadataBase: new URL('https://longpanzhou.github.io'),
  title,
  description:
    "Longpan Zhou's portfolio — an immersive 3D Summoner's Rift experience showcasing projects in deep learning, kernel development, 3D graphics, and web development.",
  icons: { icon: { url: '/favicon.svg', type: 'image/svg+xml' } },
  openGraph: {
    type: 'website',
    title,
    description,
    url: 'https://longpanzhou.github.io',
    images: [{ url: '/og.jpg', width: 1200, height: 630 }],
  },
  twitter: { card: 'summary_large_image', title, description, images: ['/og.jpg'] },
}

export const viewport: Viewport = { themeColor: '#010a13', width: 'device-width', initialScale: 1 }

// The whole site lives here and not in the pages: the map is one scene behind several addresses, and a
// layout stays in place when the address changes while a page is taken down and built again.
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // The script below may put a class on <html> before React arrives
    <html lang="en" className={`${heading.variable} ${text.variable}`} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: RESTORE_ADDRESS }} />
        <script dangerouslySetInnerHTML={{ __html: PRELOAD }} />
        <noscript>
          <p style={{ fontFamily: 'sans-serif', padding: '2rem', color: '#f0e6d2', background: '#010a13' }}>
            Longpan Zhou, software developer. This portfolio is an interactive 3D page and needs JavaScript. Projects
            are on{' '}
            <a href="https://github.com/LongpanZhou" style={{ color: '#c8aa6e' }}>
              github.com/LongpanZhou
            </a>
            .
          </p>
        </noscript>
        <div id="mobile-notice">
          <h1>Desktop only</h1>
          <p>This website isn&apos;t available on mobile devices. Please visit it from a desktop or laptop browser.</p>
        </div>
        <div id="root">
          <Site />
        </div>
        {children}
      </body>
    </html>
  )
}
