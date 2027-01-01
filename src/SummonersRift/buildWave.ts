import type * as THREE from 'three'
import { modelPlaced } from './loading'
import { onRevealed } from './monsterClips'

// The towers and nexuses are built one after the other, on both sides of the map at once: the two nexuses
// first, then the turrets beside them, and so on from both bases until the two sides meet in the middle. The
// two sides mirror each other, so the n-th nearest to one base goes up together with the n-th nearest to the
// other. The camera waits for the last pair: a structure counts as loaded once it stands.

const NEXT_S = 0.28 // from one pair to the next
const BUILD_S = 1.5 // how long each structure takes to build
const LIES_STILL_S = 7.5 // a tower's pieces barely stir for the first half of its 15-second clip: that is skipped
const PATIENCE_MS = 30_000 // the wave starts without a structure that has not turned up by then

interface Structure {
  id: string
  x: number
  z: number
}

export const isStructure = (url: string) => /(nexus|turret)[^/]*\.glb$/i.test(url)

/** Sets a structure's spawn clip up for its turn: where it starts, and how fast it runs. */
export function prepareBuild(action: THREE.AnimationAction) {
  const { duration } = action.getClip()
  const from = duration > 2 * LIES_STILL_S - 1 ? LIES_STILL_S : 0
  action.time = from
  action.timeScale = (duration - from) / BUILD_S
}

let turns = new Map<string, number>() // seconds into the wave, by entity
let startedAt: number | null = null
let patience = 0
const waiting = new Map<string, () => void>()
const timers = new Map<string, number>()

/** The structures that take part. Once the wave has started this changes nothing. */
export function expectStructures(list: Structure[]) {
  if (startedAt !== null) return
  turns = new Map()
  if (list.length > 0) {
    // The bases lie in two opposite corners of the map, and each one's nexus is the furthest out
    const corner = (s: Structure) => s.x - s.z
    const ends = [list.reduce((a, b) => (corner(b) < corner(a) ? b : a)), list.reduce((a, b) => (corner(b) > corner(a) ? b : a))]
    const from = (s: Structure, end: Structure) => Math.hypot(s.x - end.x, s.z - end.z)
    const sides: { id: string; away: number }[][] = [[], []]
    for (const s of list) {
      const [a, b] = ends.map((end) => from(s, end))
      sides[a <= b ? 0 : 1].push({ id: s.id, away: Math.min(a, b) })
    }
    sides.forEach((side) => side.sort((a, b) => a.away - b.away))
    for (const side of sides) side.forEach((s, n) => turns.set(s.id, n * NEXT_S))
  }
  startWhenReady()
}

function startWhenReady() {
  if (startedAt !== null || turns.size === 0) return
  if ([...turns.keys()].every((id) => waiting.has(id))) onRevealed(start)
  else if (!patience) onRevealed(() => (patience ||= window.setTimeout(start, PATIENCE_MS)))
}

function start() {
  if (startedAt !== null) return
  window.clearTimeout(patience)
  startedAt = performance.now()
  waiting.forEach((_, id) => schedule(id))
}

function schedule(id: string) {
  const left = (turns.get(id) ?? 0) * 1000 - (performance.now() - startedAt!)
  const go = () => {
    timers.delete(id)
    const build = waiting.get(id)
    waiting.delete(id)
    build?.()
    // By the clock: one that is out of view is not animated, and so never says that it is done
    window.setTimeout(() => modelPlaced(id), BUILD_S * 1000)
  }
  if (left <= 0) go()
  else timers.set(id, window.setTimeout(go, left))
}

/** This one's model could not be loaded: the others do not wait for it. */
export function structureFailed(id: string) {
  if (turns.delete(id)) startWhenReady()
}

/** Calls `build` when it is this structure's turn, at once if that has passed. Returns what calls it off. */
export function onBuildTurn(id: string, build: () => void) {
  waiting.set(id, build)
  if (startedAt !== null) schedule(id)
  else startWhenReady()
  return () => {
    if (waiting.get(id) !== build) return
    waiting.delete(id)
    window.clearTimeout(timers.get(id))
    timers.delete(id)
  }
}
