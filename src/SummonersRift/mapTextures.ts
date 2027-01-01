import * as THREE from 'three'

// The map is shown before its textures have arrived at full size. The file the scene loads
// (rift-lite.glb) holds every texture as a small picture, so it is a quarter of the size and the map
// can be seen that much sooner. The full pictures (public/rift-tex/<n>.webp, about 15 MB together) are
// loaded here once the map is up, and each one takes the place of its small copy as it arrives. They
// are the same files the map had inside it before, so the map ends up looking exactly as it did.
// scripts/split-map.mjs makes both from the one original file.
const TEX_DIR = '/rift-tex/'
const AT_ONCE = 10 // downloads running side by side
// The models start to load when this much of the map is sharp. The largest surfaces come first, so it is
// reached after about 40 of the 112 pictures, or 7 of the 15 MB; the small props sharpen beside the models.
const ENOUGH = 2 / 3
const STRIPS = 8 // how many pieces a full picture is sent to the graphics card in, one per frame

// What the loader hands back for the map: only the parts used here
interface LoadedMap {
  scene: THREE.Object3D
  parser: {
    json: { textures?: { source?: number; extensions?: Record<string, { source?: number }> }[] }
    associations: Map<unknown, { textures?: number } | undefined>
    textureLoader: { loadAsync: (url: string) => Promise<unknown> }
  }
}

let mostlySharp = false
const listeners = new Set<() => void>()
/** Whether most of the map wears its full textures (one that failed counts, and keeps its small copy). */
export const mapMostlySharp = () => mostlySharp
export function onMapMostlySharp(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

type Picture = { width: number; height: number; close?: () => void }
// A place where a material wears a texture (its `map`, for example)
type Slot = { material: Record<string, unknown>; key: string }
type Group = { slots: Map<THREE.Texture, Slot[]>; size: number }

/**
 * Loads the map's full textures and puts them in place of the small ones. Returns what to call when the
 * scene goes away.
 *
 * Unpacked, a full picture is 16 MB, 1.8 GB for all of them. Once the graphics card has its copy the
 * page's own is thrown away. The small pictures are kept (they are tiny), and go back in whenever the card
 * loses its copies: when the scene goes away, or when the browser takes the card away for a while. The
 * full ones are then loaded again, from the browser's cache.
 */
export function sharpenMap(map: LoadedMap, gl: THREE.WebGLRenderer) {
  let stop = sharpen(map, gl)
  const lost = () => stop()
  const restored = () => {
    stop()
    stop = sharpen(map, gl)
  }
  gl.domElement.addEventListener('webglcontextlost', lost)
  gl.domElement.addEventListener('webglcontextrestored', restored)
  return () => {
    gl.domElement.removeEventListener('webglcontextlost', lost)
    gl.domElement.removeEventListener('webglcontextrestored', restored)
    stop()
  }
}

function sharpen(map: LoadedMap, gl: THREE.WebGLRenderer) {
  let live = true
  const swapped: { slot: Slot; small: THREE.Texture; full: THREE.Texture }[] = [] // what wears its full picture

  // Which picture each texture shows, and how much of the map wears it (in triangle corners)
  const groups = new Map<number, Group>()
  const defs = map.parser.json.textures ?? []
  map.scene.traverse((child) => {
    const mesh = child as THREE.Mesh
    if (!mesh.isMesh) return
    const size = mesh.geometry.index?.count ?? mesh.geometry.attributes.position?.count ?? 0
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const wears = material as unknown as Record<string, unknown>
      for (const key of Object.keys(wears)) {
        const texture = wears[key] as THREE.Texture | null
        if (!texture?.isTexture) continue
        const def = defs[map.parser.associations.get(texture)?.textures ?? -1]
        const image = def?.extensions?.EXT_texture_webp?.source ?? def?.source
        if (image === undefined) continue
        const group: Group = groups.get(image) ?? { slots: new Map(), size: 0 }
        const slots = group.slots.get(texture) ?? []
        if (slots.length === 0) group.size += size
        if (!slots.some((slot) => slot.material === wears && slot.key === key)) slots.push({ material: wears, key })
        group.slots.set(texture, slots)
        groups.set(image, group)
      }
    }
  })

  // The largest surfaces first: the ground, then the cliffs and walls, down to the small props
  const waiting = [...groups].sort((a, b) => b[1].size - a[1].size)
  const arrived: { group: Group; image: Picture }[] = []
  let sending: { group: Group; image: Picture; source: THREE.Texture; full: Map<THREE.Texture, THREE.Texture>; strip: number } | null = null
  const total = waiting.reduce((sum, [, group]) => sum + group.size, 0)
  let settled = 0
  let frame = 0

  const settle = (size: number) => {
    settled += size
    if (settled < total * ENOUGH || mostlySharp) return
    mostlySharp = true
    listeners.forEach((listener) => listener())
  }

  // Sending a whole 2048 x 2048 picture to the graphics card keeps it busy for 30 ms and more, and the
  // camera is flying in and the interface is being drawn meanwhile. So a picture goes in strips, one per
  // frame, into a texture of its own, which takes the small one's place when it is complete.
  const place = () => {
    frame = 0
    if (!sending) {
      const first = arrived.shift()
      if (!first) return
      const { group, image } = first
      const full = new Map<THREE.Texture, THREE.Texture>()
      for (const texture of group.slots.keys()) {
        const copy = texture.clone()
        copy.source = new THREE.Source(image)
        copy.source.dataReady = false // only the room for it is made, at once and empty
        copy.needsUpdate = true
        gl.initTexture(copy)
        copy.source.dataReady = true
        full.set(texture, copy)
      }
      const source = new THREE.Texture()
      source.image = image
      sending = { group, image, source, full, strip: 0 }
    }
    const { group, image, source, full, strip } = sending
    const from = Math.round((image.height * strip) / STRIPS)
    const to = Math.round((image.height * (strip + 1)) / STRIPS)
    const last = strip === STRIPS - 1
    const region = new THREE.Box2(new THREE.Vector2(0, from), new THREE.Vector2(image.width, to))
    for (const [texture, copy] of full) {
      // The smaller sizes for the distance are made from the whole picture, after its last strip
      copy.generateMipmaps = last && texture.generateMipmaps
      gl.copyTextureToTexture(source, copy, region, new THREE.Vector2(0, from))
      if (!last) continue
      for (const slot of group.slots.get(texture) ?? []) {
        slot.material[slot.key] = copy
        swapped.push({ slot, small: texture, full: copy })
      }
    }
    if (last) {
      sending = null
      image.close?.()
      settle(group.size)
    } else {
      sending.strip++
    }
    if (sending || arrived.length > 0) frame = requestAnimationFrame(place)
  }

  const next = () => {
    const entry = live ? waiting.shift() : undefined
    if (!entry) return
    const [image, group] = entry
    map.parser.textureLoader
      .loadAsync(`${TEX_DIR}${image}.webp`)
      .then((loaded) => {
        // The loader gives a bitmap, or in browsers without them a texture that holds an <img>
        const picture = ((loaded as THREE.Texture).isTexture ? (loaded as THREE.Texture).image : loaded) as Picture
        if (!live) {
          picture.close?.()
          return
        }
        arrived.push({ group, image: picture })
        if (!frame) frame = requestAnimationFrame(place)
      })
      .catch(() => {
        if (live) settle(group.size) // it keeps its small picture
      })
      .finally(next)
  }
  if (waiting.length === 0) settle(0)
  for (let i = 0; i < AT_ONCE; i++) next()

  return () => {
    if (!live) return
    live = false
    cancelAnimationFrame(frame)
    arrived.forEach(({ image }) => image.close?.())
    sending?.image.close?.()
    sending?.full.forEach((copy) => copy.dispose())
    sending = null
    for (const { slot, small, full } of swapped) {
      slot.material[slot.key] = small
      full.dispose()
    }
  }
}
