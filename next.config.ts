import type { NextConfig } from 'next'

const dev = process.env.NODE_ENV === 'development'

const config: NextConfig = {
  // Plain files for GitHub Pages, written to out/
  output: dev ? undefined : 'export',
  // /projects is written as projects/index.html, which GitHub Pages serves without guessing
  trailingSlash: true,
  // Files named *.dev.ts(x) are routes of the dev server only
  pageExtensions: dev ? ['dev.tsx', 'dev.ts', 'tsx', 'ts'] : ['tsx', 'ts'],
  // Without this the dev server writes an AGENTS.md into the project
  agentRules: false,
  turbopack: { root: import.meta.dirname },
}

export default config
