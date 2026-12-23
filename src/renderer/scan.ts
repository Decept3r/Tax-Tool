import type { ScanFile } from '../shared/types'
import { api } from './api'

// Sized to stay just inside what Claude can see at full detail, so nothing is shrunk twice.
const MAX_EDGE = 2576, MAX_AREA = 3_300_000
const fit = (w: number, h: number, canGrow: boolean) => { const s = Math.min(MAX_EDGE / Math.max(w, h), Math.sqrt(MAX_AREA / (w * h))); return canGrow ? s : Math.min(1, s) }

function canvas(w: number, h: number) {
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h))
  const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); return { c, x }
}
const jpeg = (c: HTMLCanvasElement) => new Promise<Uint8Array>((ok, no) => c.toBlob((b) => (b ? b.arrayBuffer().then((a) => ok(new Uint8Array(a)), no) : no(new Error('Could not make a picture'))), 'image/jpeg', 0.86))

async function fromPixels(w: number, h: number, rgba: ArrayLike<number>) {
  const bmp = await createImageBitmap(new ImageData(new Uint8ClampedArray(rgba), w, h)); return shrink(bmp)
}
function shrink(bmp: ImageBitmap) {
  const s = fit(bmp.width, bmp.height, false); const { c, x } = canvas(bmp.width * s, bmp.height * s)
  x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, c.width, c.height); bmp.close(); return jpeg(c)
}

/** Turns any scan into page pictures. Returns the number of pages. */
export async function makePages(f: ScanFile): Promise<number> {
  const data = new Uint8Array(await api.original(f))
  if (f.ext === 'pdf') return pdfPages(f, data)
  if (f.ext === 'tif' || f.ext === 'tiff') {
    const UTIF = await import('utif2')
    const buf = data.buffer as ArrayBuffer; const ifds = UTIF.decode(buf); let n = 0
    for (const i of ifds) {
      UTIF.decodeImage(buf, i); if (!i.width || !i.height) continue
      await api.savePage(f.id, ++n, await fromPixels(i.width, i.height, UTIF.toRGBA8(i)), '')
    }
    if (!n) throw new Error('empty'); return n
  }
  if (f.ext === 'heic' || f.ext === 'heif') {
    const decode = (await import('heic-decode')).default
    const p = await decode({ buffer: data }); await api.savePage(f.id, 1, await fromPixels(p.width, p.height, p.data), ''); return 1
  }
  await api.savePage(f.id, 1, await shrink(await createImageBitmap(new Blob([data as BlobPart]))), ''); return 1
}

async function pdfPages(f: ScanFile, data: Uint8Array): Promise<number> {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href
  const base = new URL('./pdf/', location.href).href
  const task = pdfjs.getDocument({ data, cMapUrl: `${base}cmaps/`, cMapPacked: true, standardFontDataUrl: `${base}standard_fonts/`, wasmUrl: `${base}wasm/`, isEvalSupported: false } as Parameters<typeof pdfjs.getDocument>[0])
  const doc = await task.promise
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n); const v = page.getViewport({ scale: 1 })
      const vp = page.getViewport({ scale: fit(v.width, v.height, true) }); const { c, x } = canvas(vp.width, vp.height)
      await page.render({ canvas: c, canvasContext: x, viewport: vp, intent: 'print' }).promise
      const items = (await page.getTextContent()).items.flatMap((i) => ('str' in i && i.str.trim() ? [{ s: i.str, x: i.transform[4] as number, y: i.transform[5] as number }] : []))
      // Put words that share a line back together, top to bottom.
      const rows: { y: number; w: typeof items }[] = []
      for (const i of items.sort((a, b) => b.y - a.y)) { const r = rows.find((q) => Math.abs(q.y - i.y) < 3); if (r) r.w.push(i); else rows.push({ y: i.y, w: [i] }) }
      const text = rows.map((r) => r.w.sort((a, b) => a.x - b.x).map((w) => w.s).join(' ')).join('\n')
      await api.savePage(f.id, n, await jpeg(c), text.length > 40 ? text : ''); page.cleanup()
    }
    return doc.numPages
  } finally { await task.destroy() }
}
export function scanProblem(e: unknown): string {
  const n = (e as Error)?.name ?? ''
  if (n === 'PasswordException') return 'This PDF has a password. Save a copy without one, then add it again.'
  return 'Shoebox couldn’t open this file. It may be damaged. Scan it again, or type it in yourself.'
}
