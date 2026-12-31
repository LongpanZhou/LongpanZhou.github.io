'use client'

import { lazy, Suspense, useSyncExternalStore } from 'react'
import SiteBoundary from '../src/components/SiteBoundary'
import { isMobile } from '../src/utils/isMobile'
import { showsMap } from '../src/utils/showsMap'

const loadApp = () => import('../src/App')
const App = lazy(loadApp)

// Asked for as soon as this file runs, not when React first draws it, and only on a desktop browser. The
// map's code is asked for beside it on the addresses that show the map, instead of after it.
if (typeof window !== 'undefined' && !isMobile()) {
  void loadApp()
  if (showsMap(window.location.pathname)) void import('../src/SummonersRift/SummonersRift')
}

const never = () => () => {}

// The site itself. It is drawn in the browser only: it is a 3D scene, and it reads the address and what
// the browser remembers from the start. A phone or tablet keeps the notice from layout.tsx and does not
// download the site's code.
export default function Site() {
  const desktop = useSyncExternalStore(never, () => !isMobile(), () => false)
  return desktop ? (
    <SiteBoundary>
      <Suspense fallback={null}>
        <App />
      </Suspense>
    </SiteBoundary>
  ) : null
}
