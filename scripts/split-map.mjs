// Splits the map so the site can show it before its textures have all arrived.
//
//   node scripts/split-map.mjs            (needs: npm i --no-save sharp)
//
// Reads scripts/rift-opt.glb, the whole map in one file (about 20 MB, most of it textures), and writes:
//   public/rift-lite.glb     the same map with every texture shrunk to a small picture. The site loads
//                            this first and shows it.
//   public/rift-tex/<n>.webp the textures at full size, one file each, byte for byte as they are in the
//                            source file. The site loads them next and swaps each one in (mapTextures.ts).
// <n> is the image's index in the file. In rift-lite.glb the materials are also marked as unlit and the
// normals are left out. No light falls on the map (its pictures have the light painted in), so the normals
// were never used, and they were a quarter of the download. Materials whose picture has see-through parts are
// marked as cut out, so leaves are not drawn with the black round them. The rest is copied as it is.
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

const SMALL = 256 // the longer side of a shrunk texture, in pixels
const source = path.resolve('scripts/rift-opt.glb')
const liteFile = path.resolve('public/rift-lite.glb')
const texDir = path.resolve('public/rift-tex')

const glb = fs.readFileSync(source)
const jsonLength = glb.readUInt32LE(12)
const json = JSON.parse(glb.subarray(20, 20 + jsonLength).toString('utf8'))
const bin = glb.subarray(20 + jsonLength + 8, 20 + jsonLength + 8 + glb.readUInt32LE(20 + jsonLength))

// The buffer that is the file's own binary part: the one with no address of its own that is not a
// stand-in (meshopt leaves an empty stand-in buffer for readers that cannot decode it)
const own = json.buffers.findIndex((b) => b.uri === undefined && !b.extensions?.EXT_meshopt_compression?.fallback)

// One piece came without a picture (it was lost when the map was exported) and showed as a plain white shape
// behind the south base. It is really two things, which are taken apart here:
//   - the towers and arches behind the base and the leaves on them, whose own picture is south-platform.webp
//     (the game's south_platform_periph_coll)
//   - a cloth in the far north. Its picture could not be found, so it wears that of the ornament it hangs on
const textureOf = (material) => json.materials[material].pbrMetallicRoughness?.baseColorTexture?.index
const fresh = new Map() // buffer views made here, with their bytes
const addView = (bytes, more = {}) => {
  const view = { buffer: own, byteOffset: Infinity, byteLength: bytes.length, ...more }
  fresh.set(view, bytes)
  return json.bufferViews.push(view) - 1
}
await MeshoptDecoder.ready
const read = (accessor) => {
  const { bufferView, byteOffset = 0, count, type } = json.accessors[accessor]
  const packed = json.bufferViews[bufferView].extensions.EXT_meshopt_compression
  const out = new Uint8Array(packed.count * packed.byteStride)
  MeshoptDecoder.decodeGltfBuffer(out, packed.count, packed.byteStride, bin.subarray(packed.byteOffset, packed.byteOffset + packed.byteLength), packed.mode, packed.filter)
  const signed = json.accessors[accessor].componentType === 5122
  const data = new (signed ? Int16Array : Uint16Array)(out.buffer)
  const wide = { SCALAR: 1, VEC3: 3 }[type]
  return Array.from({ length: count }, (_, i) => Array.from(data.subarray((byteOffset + i * packed.byteStride) / 2, (byteOffset + i * packed.byteStride) / 2 + wide)))
}
const addMaterial = (name, texture) => json.materials.push({ name, doubleSided: true, pbrMetallicRoughness: { baseColorTexture: { index: texture } } }) - 1
json.images.push({ name: 'south_platform_periph_coll', mimeType: 'image/webp', bufferView: addView(fs.readFileSync(path.resolve('scripts/south-platform.webp'))) })
json.textures.push({ sampler: 0, extensions: { EXT_texture_webp: { source: json.images.length - 1 } } })
const south = addMaterial('south_platform', json.textures.length - 1)
const ORNAMENT = 14 // the picture of the ornament
const cloth = addMaterial('north_cloth', json.textures.findIndex((t) => (t.source ?? t.extensions.EXT_texture_webp.source) === ORNAMENT))
for (const mesh of json.meshes)
  mesh.primitives = mesh.primitives.flatMap((primitive) => {
    if (textureOf(primitive.material) !== undefined) return [primitive]
    const position = read(primitive.attributes.POSITION)
    const corners = read(primitive.indices).flat()
    const north = []
    const rest = []
    // The cloth is the only part at the far end of the map
    for (let i = 0; i < corners.length; i += 3) (position[corners[i]][1] > -15000 ? north : rest).push(...corners.slice(i, i + 3))
    console.log(`the piece without a picture: ${rest.length / 3} triangles in the south, ${north.length / 3} in the north`)
    return [[rest, south], [north, cloth]].map(([list, material]) => ({
      ...primitive,
      attributes: { ...primitive.attributes },
      material,
      indices: json.accessors.push({ bufferView: addView(Buffer.from(new Uint16Array(list).buffer), { target: 34963 }), componentType: 5123, count: list.length, type: 'SCALAR' }) - 1,
    }))
  })

// The map is drawn unlit (see SummonersRiftModel), which needs no normals
for (const material of json.materials) material.extensions = { KHR_materials_unlit: {} }
json.extensionsUsed = [...json.extensionsUsed.filter((e) => !e.startsWith('KHR_materials_')), 'KHR_materials_unlit']
const unused = new Set()
for (const mesh of json.meshes)
  for (const primitive of mesh.primitives) {
    if (primitive.attributes.NORMAL !== undefined) unused.add(json.accessors[primitive.attributes.NORMAL]?.bufferView)
    delete primitive.attributes.NORMAL
  }
const accessorsUsed = new Set(json.meshes.flatMap((m) => m.primitives.flatMap((p) => [p.indices, ...Object.values(p.attributes)])))
// So is the list of corners of the piece that was taken apart
json.accessors.forEach((a, i) => accessorsUsed.has(i) || unused.add(a.bufferView))
for (const i of accessorsUsed) unused.delete(json.accessors[i].bufferView)
const renumber = (list, keep) => {
  const to = new Map()
  const kept = list.filter((_, i) => keep(i) && to.set(i, to.size))
  return [kept, (i) => to.get(i)]
}
const [accessors, accessorTo] = renumber(json.accessors, (i) => accessorsUsed.has(i))
const [views, viewTo] = renumber(json.bufferViews, (i) => !unused.has(i))
json.accessors = accessors
json.bufferViews = views
for (const a of json.accessors) a.bufferView = viewTo(a.bufferView)
for (const image of json.images) image.bufferView = viewTo(image.bufferView)
for (const mesh of json.meshes)
  for (const p of mesh.primitives) {
    p.indices = accessorTo(p.indices)
    for (const k of Object.keys(p.attributes)) p.attributes[k] = accessorTo(p.attributes[k])
  }

// Every stretch of the binary part that something points at: a buffer view, or the packed data a
// meshopt buffer view points at instead
const parts = []
json.bufferViews.forEach((view, index) => {
  if (fresh.has(view)) {
    parts.push({ ref: view, index, bytes: fresh.get(view) })
    return
  }
  const packed = view.extensions?.EXT_meshopt_compression
  const ref = packed && packed.buffer === own ? packed : view.buffer === own ? view : null
  if (ref) parts.push({ ref, index, bytes: bin.subarray(ref.byteOffset ?? 0, (ref.byteOffset ?? 0) + ref.byteLength) })
})

fs.rmSync(texDir, { recursive: true, force: true })
fs.mkdirSync(texDir, { recursive: true })
const cutOut = new Set() // the images with see-through parts: leaves and flowers, cut out of their picture
let full = 0
let small = 0
const shrink = async (image, n) => {
  const part = parts.find((p) => p.index === image.bufferView)
  if (!part || image.mimeType !== 'image/webp') throw new Error(`image ${n} is not a WebP inside the file`)
  fs.writeFileSync(path.join(texDir, `${n}.webp`), part.bytes)
  full += part.bytes.length
  const { data, info } = await sharp(part.bytes).resize(SMALL, SMALL, { fit: 'inside' }).raw().toBuffer({ resolveWithObject: true })
  if (info.channels === 4 && data.some((v, i) => i % 4 === 3 && v < 128)) cutOut.add(n)
  part.bytes = await sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } }).webp({ quality: 80, effort: 6 }).toBuffer()
  small += part.bytes.length
}
await Promise.all(json.images.map(shrink))
const imageOf = (texture) => texture.source ?? Object.values(texture.extensions)[0].source
json.materials.forEach((material, i) => {
  const texture = textureOf(i)
  if (texture !== undefined && cutOut.has(imageOf(json.textures[texture]))) Object.assign(material, { alphaMode: 'MASK', alphaCutoff: 0.4 })
})

// The binary part again, with the small pictures in place of the full ones
let offset = 0
const pieces = []
for (const part of parts.sort((a, b) => (a.ref.byteOffset ?? 0) - (b.ref.byteOffset ?? 0))) {
  part.ref.byteOffset = offset
  part.ref.byteLength = part.bytes.length
  const padded = Buffer.alloc(Math.ceil(part.bytes.length / 4) * 4)
  part.bytes.copy(padded)
  pieces.push(padded)
  offset += padded.length
}
json.buffers[own].byteLength = offset
const newBin = Buffer.concat(pieces)
let newJson = Buffer.from(JSON.stringify(json), 'utf8')
newJson = Buffer.concat([newJson, Buffer.alloc((4 - (newJson.length % 4)) % 4, 0x20)])
const header = Buffer.alloc(12)
header.writeUInt32LE(0x46546c67, 0) // "glTF"
header.writeUInt32LE(2, 4)
header.writeUInt32LE(12 + 8 + newJson.length + 8 + newBin.length, 8)
const chunk = (length, type) => {
  const b = Buffer.alloc(8)
  b.writeUInt32LE(length, 0)
  b.writeUInt32LE(type, 4)
  return b
}
fs.writeFileSync(liteFile, Buffer.concat([header, chunk(newJson.length, 0x4e4f534a), newJson, chunk(newBin.length, 0x004e4942), newBin]))

const mb = (n) => (n / 1e6).toFixed(2) + ' MB'
console.log(`source ${mb(glb.length)}: ${json.images.length} textures, ${mb(full)}`)
console.log(`rift-lite.glb ${mb(fs.statSync(liteFile).size)} (textures ${mb(small)}), rift-tex ${mb(full)}`)
