import { useSyncExternalStore } from 'react'
import { everythingLoaded, onLoading } from './loading'

// Whether the connection is fast enough for the large files: the map's full textures and the models. The
// map's own file always comes first and has to be there anyway, so its download is the measure. On a slow
// connection the rest is not downloaded unless the visitor asks for it, and the notice says so
// (SlowNotice.tsx). The map is then shown with the small textures it came with.
export const REST_MB = 32 // the full textures and the models that stand on the map, as they are sent (compressed)
const TOO_LONG_S = 45 // more than this for the rest is too slow
const REMEMBER = 'rift-slow-connection'

// waiting: not measured yet. go: the rest is downloaded. held: it is not. asked: the visitor wants it anyway.
type Verdict = 'waiting' | 'go' | 'held' | 'asked'
interface Connection {
  verdict: Verdict
  seconds: number // how long the rest would take; 0 when that is not known
  saver: boolean // the browser asks sites to save data
}

let state: Connection = { verdict: 'waiting', seconds: 0, saver: false }
const listeners = new Set<() => void>()
const set = (next: Partial<Connection>) => {
  state = { ...state, ...next }
  listeners.forEach((listener) => listener())
}

const remembered = () => {
  try {
    return Number(localStorage.getItem(REMEMBER)) || 0
  } catch {
    return 0 // storage is switched off
  }
}
const remember = (seconds: number) => {
  try {
    if (seconds) localStorage.setItem(REMEMBER, String(seconds))
    else localStorage.removeItem(REMEMBER)
  } catch {
    // storage is switched off
  }
}

// Megabytes per second while the map's file came in, or null when it came from the browser's cache
function measure(url: string): number | null {
  const entry = (performance.getEntriesByName(new URL(url, window.location.href).href) as PerformanceResourceTiming[]).find(
    (e) => e.transferSize > 500_000,
  )
  if (!entry) return null
  return entry.transferSize / 1e6 / Math.max(0.001, (entry.responseEnd - entry.responseStart) / 1000)
}

/** Called once the map's file is here: decides whether the rest is downloaded. */
export function judgeConnection(mapUrl: string) {
  if (state.verdict !== 'waiting') return
  const saver = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true
  const speed = measure(mapUrl)
  // With the map in the browser's cache there is nothing to measure: what was found last time counts
  const seconds = speed === null ? remembered() : REST_MB / speed
  const slow = seconds > TOO_LONG_S
  remember(slow ? seconds : 0)
  set({ verdict: slow || saver ? 'held' : 'go', seconds: speed === null && !slow ? 0 : seconds, saver })
}

/** The visitor wants the rest after all. */
export const downloadAnyway = () => set({ verdict: 'asked' })

// Once it is all here it comes from the browser's cache the next time
onLoading(() => {
  if (everythingLoaded()) remember(0)
})

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
const read = () => state
export const useConnection = () => useSyncExternalStore(subscribe, read, read)
