// Local models for the rift's layout editor inventory. Only the dev server has this address: files that
// end in .dev.ts are left out of the build (pageExtensions in next.config.ts).
// It serves every .glb under one folder, which lies beside the source tree as ./modelviewer
// (LOCAL_MODELS_DIR overrides it) and is ignored by git, so the files are never committed.
//   GET /local-models/list        -> [{ path, size, side }] for every .glb, searched recursively
//   GET /local-models/file/<path> -> that file
import fs from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'

const dir = path.resolve(process.env.LOCAL_MODELS_DIR ?? path.join(process.cwd(), 'modelviewer'))

// League calls the blue side Order and the red side Chaos. Many models say which one inside the
// file, in the names of their materials and parts (SRUAP_OrderNexus_Mat, Cannon_Chaos_Mat), so
// the side is read from there, once per file.
const sides = new Map<string, { mtime: number; side?: 'order' | 'chaos' }>()
const sideOf = (file: string, mtime: number): 'order' | 'chaos' | undefined => {
  const cached = sides.get(file)
  if (cached && cached.mtime === mtime) return cached.side
  let side: 'order' | 'chaos' | undefined
  try {
    const fd = fs.openSync(file, 'r')
    try {
      const head = Buffer.alloc(20)
      fs.readSync(fd, head, 0, 20, 0)
      const length = head.readUInt32LE(12) // the glTF JSON chunk comes first
      const chunk = Buffer.alloc(length)
      fs.readSync(fd, chunk, 0, length, 20)
      const json = JSON.parse(chunk.toString('utf8'))
      const names: string[] = [...(json.materials ?? []), ...(json.nodes ?? []), ...(json.meshes ?? [])].map(
        (item: { name?: string }) => item.name ?? '',
      )
      const order = names.some((n) => /order/i.test(n))
      const chaos = names.some((n) => /chaos/i.test(n))
      side = order && !chaos ? 'order' : chaos && !order ? 'chaos' : undefined
    } finally {
      fs.closeSync(fd)
    }
  } catch {
    // Not a readable GLB: it simply has no side.
  }
  sides.set(file, { mtime, side })
  return side
}

const walk = (folder: string, depth = 0): { path: string; size: number; side?: 'order' | 'chaos' }[] => {
  if (depth > 3) return []
  const found: { path: string; size: number; side?: 'order' | 'chaos' }[] = []
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const full = path.join(folder, entry.name)
    if (entry.isDirectory()) found.push(...walk(full, depth + 1))
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.glb')) {
      const stat = fs.statSync(full)
      found.push({ path: path.relative(dir, full).split(path.sep).join('/'), size: stat.size, side: sideOf(full, stat.mtimeMs) })
    }
  }
  return found
}

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const [what, ...rest] = (await params).path.map(decodeURIComponent)
  if (what === 'list') return Response.json(fs.existsSync(dir) ? walk(dir) : [])
  const file = path.resolve(dir, rest.join('/'))
  // Only .glb files inside the folder, never anything outside it
  const inside = what === 'file' && file.startsWith(dir + path.sep) && file.toLowerCase().endsWith('.glb')
  if (!inside || !fs.existsSync(file)) return new Response('Not found', { status: 404 })
  return new Response(Readable.toWeb(fs.createReadStream(file)) as ReadableStream, {
    headers: { 'Content-Type': 'model/gltf-binary', 'Content-Length': String(fs.statSync(file).size) },
  })
}
