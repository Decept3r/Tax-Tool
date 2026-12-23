import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import type { Worker } from 'tesseract.js'

const req = createRequire(__filename)
let worker: Promise<Worker> | null = null

/** Reads text on this computer. Nothing is sent anywhere. */
export async function readImage(file: string, langPath: string): Promise<string> {
  worker ??= (async () => {
    const { createWorker } = req('tesseract.js') as typeof import('tesseract.js')
    // Without its own error handler the library throws where nothing can catch it, or never answers.
    const w = await new Promise<Worker>((ok, no) => {
      const late = setTimeout(() => no(new Error('The text reader did not start. Close Shoebox, open it again and press Try again.')), 60_000)
      createWorker('eng', 1, { langPath, gzip: true, cacheMethod: 'none', errorHandler: (e: unknown) => no(new Error(String(e))) }).then((x) => { clearTimeout(late); ok(x) }, no)
    })
    await w.setParameters({ tessedit_pageseg_mode: '4' as never, preserve_interword_spaces: '1' })
    return w
  })()
  try { return (await (await worker).recognize(fs.readFileSync(file))).data.text } catch (e) { worker = null; throw e }
}
export async function stopOcr() { const w = worker; worker = null; if (w) await Promise.race([w.then((x) => x.terminate()).catch(() => undefined), new Promise((r) => setTimeout(r, 2000))]) }
export const devLangPath = (root: string) => path.join(root, 'node_modules/@tesseract.js-data/eng/4.0.0_best_int')
