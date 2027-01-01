// How far the rift has loaded: the map's own file, its full textures, and every model that stands on it.
// The loading screen reads its bar from here, and the camera sets off once all three are in.

const WEIGHT = { map: 0.15, textures: 0.3, models: 0.55 } // roughly their share of the bytes
const OPENED = 0.15 // the share of a model that is left once its file is here: opening it and its shaders
const STALLED_MS = 20_000 // nothing at all arriving for this long: the rest is not waited for

let map = 0
let textures = 0
let models: { id: string; url: string }[] | null = null // null until the list is known
const files = new Map<string, number>() // how much of each model's file has arrived (0 to 1)
const placed = new Set<string>()

let complete = false
let movedAt = 0
const listeners = new Set<() => void>()

const modelsFraction = () => {
  if (!models) return 0
  if (models.length === 0) return 1
  const sum = models.reduce((n, { id, url }) => n + (placed.has(id) ? 1 : (files.get(url) ?? 0) * (1 - OPENED)), 0)
  return sum / models.length
}

/** How much of everything is here (0 to 1). */
export const loadedFraction = () => map * WEIGHT.map + textures * WEIGHT.textures + modelsFraction() * WEIGHT.models

/** The same without the map's own file: how much of the textures and models is here. */
export const restFraction = () =>
  (textures * WEIGHT.textures + modelsFraction() * WEIGHT.models) / (WEIGHT.textures + WEIGHT.models)

let covered = true
/** Whether the camera still stands behind the loading screen, so that work may hold up a frame unseen. */
export const behindLoadingScreen = () => covered
export const loadingScreenDone = () => {
  covered = false
}

/** Whether the map wears its full textures and every model stands on it (one that failed is not waited for). */
export const everythingLoaded = () => complete
export function onEverythingLoaded(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function finish() {
  if (complete) return
  complete = true
  listeners.forEach((listener) => listener())
}

function moved() {
  movedAt = performance.now()
  if (textures >= 1 && models?.every(({ id }) => placed.has(id))) finish()
}

export function mapArriving(fraction: number) {
  map = fraction
  moved()
}
export function texturesArriving(fraction: number) {
  textures = Math.max(textures, fraction)
  moved()
}
export function expectModels(list: { id: string; url: string }[]) {
  models = list
  moved()
}
export function modelArriving(url: string, fraction: number) {
  files.set(url, fraction)
  moved()
}
export function modelPlaced(id: string) {
  placed.add(id)
  moved()
}

/**
 * Gives up on what is left when nothing has arrived for a while, so a lost connection cannot keep the
 * visitor on the loading screen. Time in a hidden tab does not count: nothing is drawn there, so nothing
 * moves on. Returns what to call to stop watching.
 */
export function watchForStall() {
  movedAt = performance.now()
  const timer = window.setInterval(() => {
    if (document.hidden) movedAt = performance.now()
    else if (performance.now() - movedAt > STALLED_MS) finish()
    if (complete) window.clearInterval(timer)
  }, 1000)
  return () => window.clearInterval(timer)
}
