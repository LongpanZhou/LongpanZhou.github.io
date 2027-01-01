// How far the rift has loaded: the map's own file, every model that stands on it (the nexuses, the towers
// and the jungle), and the map's full textures. The loading screen reads its bar from here. The camera sets
// off once the models stand; the textures go on sharpening the map during the flight.

const MAP_SHARE = 0.2 // of the bytes the loading screen waits for: the map's file, and the rest is models
const OPENED = 0.15 // the share of a model that is left once its file is here: opening it and its shaders
const STALLED_MS = 20_000 // nothing at all arriving for this long: the rest is not waited for

let map = 0
let textures = 0
let models: { id: string; url: string }[] | null = null // null until the list is known
const files = new Map<string, number>() // how much of each model's file has arrived (0 to 1)
const placed = new Set<string>()

let standing = false
let complete = false
let movedAt = 0
const listeners = new Set<() => void>()

const modelsFraction = () => {
  if (!models) return 0
  if (models.length === 0) return 1
  const sum = models.reduce((n, { id, url }) => n + (placed.has(id) ? 1 : (files.get(url) ?? 0) * (1 - OPENED)), 0)
  return sum / models.length
}

/** How much is here of what the camera waits for (0 to 1). */
export const loadedFraction = () => map * MAP_SHARE + modelsFraction() * (1 - MAP_SHARE)

/** The same without the map's own file: how much of the textures and models is here. */
export const restFraction = () => (textures + modelsFraction()) / 2

let covered = true
/** Whether the camera still stands behind the loading screen, so that work may hold up a frame unseen. */
export const behindLoadingScreen = () => covered
export const loadingScreenDone = () => {
  covered = false
}

/** Whether every model stands on the map (one that failed is not waited for). */
export const modelsStanding = () => standing
/** The same, and the map wears its full textures. */
export const everythingLoaded = () => complete
/** Called when the models stand, and again when everything is here. */
export function onLoading(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function settle(models: boolean, everything: boolean) {
  if (models === standing && everything === complete) return
  standing = models
  complete = everything
  listeners.forEach((listener) => listener())
}

function moved() {
  movedAt = performance.now()
  const stand = standing || !!models?.every(({ id }) => placed.has(id))
  settle(stand, complete || (stand && textures >= 1))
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
    else if (performance.now() - movedAt > STALLED_MS) settle(true, true)
    if (complete) window.clearInterval(timer)
  }, 1000)
  return () => window.clearInterval(timer)
}
