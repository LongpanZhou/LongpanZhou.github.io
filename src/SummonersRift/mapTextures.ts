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
const LATE_FRAME = 24 // ms between two frames: at 60 frames a second, one was missed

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

type Picture = Partial<ImageBitmap> | null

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
  const small = new Map<THREE.Texture, unknown>() // the small picture of each texture that wears its full one

  // Which picture each texture shows, and how much of the map wears it (in triangle corners)
  const groups = new Map<number, { textures: Set<THREE.Texture>; size: number }>()
  const defs = map.parser.json.textures ?? []
  map.scene.traverse((child) => {
    const mesh = child as THREE.Mesh
    if (!mesh.isMesh) return
    const size = mesh.geometry.index?.count ?? mesh.geometry.attributes.position?.count ?? 0
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      for (const value of Object.values(material as unknown as Record<string, unknown>)) {
        const texture = value as THREE.Texture | null
        if (!texture?.isTexture) continue
        const def = defs[map.parser.associations.get(texture)?.textures ?? -1]
        const image = def?.extensions?.EXT_texture_webp?.source ?? def?.source
        if (image === undefined) continue
        const group = groups.get(image) ?? { textures: new Set(), size: 0 }
        if (!group.textures.has(texture)) group.size += size
        group.textures.add(texture)
        groups.set(image, group)
      }
    }
  })

  // The largest surfaces first: the ground, then the cliffs and walls, down to the small props
  const waiting = [...groups].sort((a, b) => b[1].size - a[1].size)
  const arrived: { textures: Set<THREE.Texture>; image: unknown; size: number }[] = []
  const total = waiting.reduce((sum, [, group]) => sum + group.size, 0)
  let settled = 0
  let frame = 0

  const settle = (size: number) => {
    settled += size
    if (settled < total * ENOUGH || mostlySharp) return
    mostlySharp = true
    listeners.forEach((listener) => listener())
  }

  // At most one texture per frame: sending a 2048 x 2048 picture to the graphics card takes a few
  // milliseconds, and the camera is flying in meanwhile. After a frame that came late the next one is
  // left free, so a slower computer keeps moving and only sharpens a little later.
  let lastFrame = 0
  let rested = true
  const place = (now: number) => {
    frame = 0
    const late = now - lastFrame > LATE_FRAME && now - lastFrame < 500
    lastFrame = now
    if (late && !rested) {
      rested = true
    } else if (arrived.length > 0) {
      rested = false
      const { textures, image, size } = arrived.shift()!
      for (const texture of textures) {
        small.set(texture, texture.image)
        texture.dispose() // its storage on the card has the small picture's size: it is made again
        texture.image = image
        texture.needsUpdate = true
        // Sent to the card now, on a frame of its own, and not on whichever later frame first looks at it
        gl.initTexture(texture)
      }
      ;(image as Picture)?.close?.()
      settle(size)
    }
    if (arrived.length > 0) frame = requestAnimationFrame(place)
  }

  const next = () => {
    const entry = live ? waiting.shift() : undefined
    if (!entry) return
    const [image, group] = entry
    map.parser.textureLoader
      .loadAsync(`${TEX_DIR}${image}.webp`)
      .then((loaded) => {
        // The loader gives a bitmap, or in browsers without them a texture that holds an <img>
        const picture = (loaded as THREE.Texture).isTexture ? (loaded as THREE.Texture).image : loaded
        if (!live) {
          ;(picture as Picture)?.close?.()
          return
        }
        arrived.push({ textures: group.textures, image: picture, size: group.size })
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
    arrived.forEach(({ image }) => (image as Picture)?.close?.())
    small.forEach((image, texture) => {
      texture.dispose()
      texture.image = image
      texture.needsUpdate = true
    })
  }
}
