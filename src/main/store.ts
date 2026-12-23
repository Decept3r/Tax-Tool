import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { emptyLibrary, type Library, type ScanFile } from '../shared/types'

const TYPES = new Set(['pdf', 'jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'tif', 'tiff', 'heic', 'heif'])
export const EXPORT_MARK = 'made-by-shoebox.txt'
const ID = /^[a-f0-9]{24}$/

/** Everything lives in one ordinary folder, so it can be copied or backed up by hand. */
export class Store {
  constructor(public root: string) { this.prepare() }
  private prepare() { for (const d of ['Originals', 'Pages', 'Saved copies']) fs.mkdirSync(path.join(this.root, d), { recursive: true }) }
  private get file() { return path.join(this.root, 'shoebox-data.json') }

  load(): { library: Library; recovered: boolean } {
    const read = (f: string): Library | null => {
      // A file that is locked is not a damaged file, so let that error through.
      const text = fs.readFileSync(f, 'utf8')
      try { const x = JSON.parse(text); return x && x.version === 1 && Array.isArray(x.receipts) ? { ...emptyLibrary(), ...x } : null } catch { return null }
    }
    if (!fs.existsSync(this.file) && !this.copies().length) return { library: emptyLibrary(), recovered: false }
    const main = fs.existsSync(this.file) ? read(this.file) : null
    if (main) return { library: main, recovered: false }
    for (const c of this.copies().reverse()) {
      const x = read(path.join(this.root, 'Saved copies', c))
      if (x) {
        // Keep the damaged file for a closer look instead of overwriting it.
        if (fs.existsSync(this.file)) fs.renameSync(this.file, path.join(this.root, `damaged-${Date.now()}.json`))
        return { library: x, recovered: true }
      }
    }
    throw new Error(`Shoebox couldn’t open its data file:\n${this.file}\n\nNothing has been deleted. Restore a backup of this folder, or ask someone to look at the file.`)
  }
  private copies() { return fs.readdirSync(path.join(this.root, 'Saved copies')).filter((f) => /^data-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort() }

  save(lib: Library) {
    const tmp = `${this.file}.tmp`
    const fd = fs.openSync(tmp, 'w')
    try { fs.writeFileSync(fd, JSON.stringify(lib)); fs.fsyncSync(fd) } finally { fs.closeSync(fd) }
    // The day's first save keeps a copy of how things were before it.
    const daily = path.join(this.root, 'Saved copies', `data-${new Date().toLocaleDateString('en-CA')}.json`)
    if (fs.existsSync(this.file) && !fs.existsSync(daily)) fs.copyFileSync(this.file, daily)
    fs.renameSync(tmp, this.file)
    for (const old of this.copies().slice(0, -20)) fs.rmSync(path.join(this.root, 'Saved copies', old))
  }

  /** Copies scans in. The originals are never moved or changed. */
  import(paths: string[], knownHashes: string[]) {
    const known = new Set(knownHashes)
    const files: ScanFile[] = [], already: string[] = [], unsupported: string[] = []
    for (const p of paths.flatMap((x) => walk(x, this.root))) {
      const name = path.basename(p), ext = path.extname(p).slice(1).toLowerCase()
      if (name.startsWith('.')) continue // hidden files, such as the “._scan.jpg” copies a Mac leaves on USB sticks
      if (!TYPES.has(ext)) { if (!/^(thumbs\.db|desktop\.ini)$/i.test(name)) unsupported.push(name); continue }
      let data: Buffer
      try { data = fs.readFileSync(p) } catch { unsupported.push(name); continue }
      const hash = crypto.createHash('sha256').update(data).digest('hex')
      if (known.has(hash)) { already.push(name); continue }
      known.add(hash)
      const id = crypto.randomBytes(12).toString('hex')
      fs.writeFileSync(path.join(this.root, 'Originals', `${id}.${ext}`), data)
      files.push({ id, name, ext, hash, pageCount: 0, state: 'waiting', error: '', addedAt: new Date().toISOString() })
    }
    return { files, already, unsupported }
  }
  original(id: string, ext: string) { if (!ID.test(id) || !TYPES.has(ext)) throw new Error('Bad file'); return path.join(this.root, 'Originals', `${id}.${ext}`) }
  page(id: string, n: number, ext: 'jpg' | 'txt' = 'jpg') { if (!ID.test(id) || !Number.isInteger(n) || n < 1 || n > 9999) throw new Error('Bad page'); return path.join(this.root, 'Pages', `${id}-${n}.${ext}`) }
  remove(f: ScanFile) {
    fs.rmSync(this.original(f.id, f.ext), { force: true })
    for (let n = 1; n <= f.pageCount; n++) { fs.rmSync(this.page(f.id, n), { force: true }); fs.rmSync(this.page(f.id, n, 'txt'), { force: true }) }
  }
}

/** Lists every file, but skips Shoebox's own folder, its backups and its exports. */
function walk(p: string, own: string): string[] {
  try {
    if (!fs.statSync(p).isDirectory()) return [p]
    const names = fs.readdirSync(p)
    if (path.resolve(p) === path.resolve(own) || names.includes('shoebox-data.json') || names.includes(EXPORT_MARK)) return []
    return names.sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).flatMap((x) => walk(path.join(p, x), own))
  } catch { return [] }
}
