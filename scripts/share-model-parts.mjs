// Moves what several models in public/models/rift have in common into files of its own, so that it is
// downloaded once. The four nexus models hold the same meshes and pictures, and so do the two turrets.
//
//   bun scripts/share-model-parts.mjs            (run it after pack-models.mjs)
//
// Writes public/models/rift/shared/<name>.bin and takes those bytes out of the models, which then point at
// the file. Every byte a model is made of stays the same: each one is read back and compared before
// anything is written. Running it again changes nothing.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const dir = path.resolve('public/models/rift')
// The models that stand on the map together. The other dragons are not here: one visit shows one of them.
const GROUPS = { nexus: ['nexus', 'nexus_1', 'nexus_16', 'nexus_17'], turret: ['turrets', 'turret_1'] }
const SMALLEST = 1024 // bytes; anything smaller is not worth pointing at

const pad = (b, fill = 0) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, fill)])
const chunk = (data, type) => {
  const head = Buffer.alloc(8)
  head.writeUInt32LE(data.length, 0)
  head.writeUInt32LE(type, 4)
  return Buffer.concat([head, data])
}

function read(name) {
  const glb = fs.readFileSync(path.join(dir, `${name}.glb`))
  const n = glb.readUInt32LE(12)
  const json = JSON.parse(glb.subarray(20, 20 + n).toString('utf8'))
  const bin = glb.subarray(28 + n, 28 + n + glb.readUInt32LE(20 + n))
  return { name, json, buffers: json.buffers.map((b, i) => (b.uri ? fs.readFileSync(path.join(dir, b.uri)) : i === 0 ? bin : null)) }
}
// Where each stretch of data is kept: the buffer view, or the packed data a meshopt view points at instead
const refs = (json) => json.bufferViews.map((view) => view.extensions?.EXT_meshopt_compression ?? view)
const bytes = (model, ref) => model.buffers[ref.buffer].subarray(ref.byteOffset ?? 0, (ref.byteOffset ?? 0) + ref.byteLength)
const hash = (b) => crypto.createHash('sha256').update(b).digest('hex')
const contents = (model) => refs(model.json).map((ref) => hash(bytes(model, ref)))

let before = 0
let after = 0
for (const [group, names] of Object.entries(GROUPS)) {
  const models = names.map(read)
  if (models.some((m) => m.json.buffers.some((b) => b.uri))) {
    console.log(`${group}: already shared`)
    continue
  }
  const was = models.map(contents)
  // How many of the models hold each stretch
  const holders = new Map()
  was.forEach((list) => new Set(list).forEach((h) => holders.set(h, (holders.get(h) ?? 0) + 1)))

  // One file for each set of models, so a model never waits for data that only the others need
  const files = new Map()
  const place = new Map()
  models.forEach((model, m) =>
    refs(model.json).forEach((ref, i) => {
      const h = was[m][i]
      if (holders.get(h) < 2 || ref.byteLength < SMALLEST || place.has(h)) return
      const set = names.filter((_, k) => was[k].includes(h)).join('+')
      const file = files.get(set) ?? { parts: [], length: 0 }
      files.set(set, file)
      const part = pad(bytes(model, ref))
      place.set(h, { set, offset: file.length })
      file.parts.push(part)
      file.length += part.length
    }),
  )
  const out = new Map()
  for (const [set, file] of files) {
    const data = Buffer.concat(file.parts)
    // The name holds a piece of its contents, so a changed file never answers for an old one
    out.set(set, { uri: `shared/${group}-${hash(data).slice(0, 8)}.bin`, data })
  }

  const written = models.map((model, m) => {
    const own = []
    let length = 0
    const added = new Map()
    refs(model.json).forEach((ref, i) => {
      const shared = place.get(was[m][i])
      if (shared) {
        if (!added.has(shared.set)) {
          const { uri, data } = out.get(shared.set)
          added.set(shared.set, model.json.buffers.push({ uri, byteLength: data.length }) - 1)
        }
        ref.buffer = added.get(shared.set)
        ref.byteOffset = shared.offset
        return
      }
      const part = pad(bytes(model, ref))
      ref.byteOffset = length
      own.push(part)
      length += part.length
    })
    model.json.buffers[0].byteLength = length
    const body = Buffer.concat([chunk(pad(Buffer.from(JSON.stringify(model.json)), 0x20), 0x4e4f534a), chunk(Buffer.concat(own), 0x004e4942)])
    const head = Buffer.alloc(12)
    head.writeUInt32LE(0x46546c67, 0)
    head.writeUInt32LE(2, 4)
    head.writeUInt32LE(12 + body.length, 8)
    // Read it back
    model.buffers = model.json.buffers.map((b, i) => (b.uri ? [...out.values()].find((o) => o.uri === b.uri).data : i === 0 ? Buffer.concat(own) : null))
    if (contents(model).join() !== was[m].join()) throw new Error(`${model.name}: the data is not the same any more`)
    return Buffer.concat([head, body])
  })

  fs.mkdirSync(path.join(dir, 'shared'), { recursive: true })
  names.forEach((name, i) => {
    const file = path.join(dir, `${name}.glb`)
    before += fs.statSync(file).size
    after += written[i].length
    fs.writeFileSync(file, written[i])
  })
  for (const { uri, data } of out.values()) {
    fs.writeFileSync(path.join(dir, uri), data)
    after += data.length
    console.log(`${uri} ${(data.length / 1e6).toFixed(2)} MB`)
  }
}
console.log(`${(before / 1e6).toFixed(2)} -> ${(after / 1e6).toFixed(2)} MB`)
