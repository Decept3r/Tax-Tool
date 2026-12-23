import type { RawReceipt } from '../shared/ingest'
import type { AppSettings, Library, Reader, ScanFile } from '../shared/types'
type Result<T> = { ok: true; value: T } | { ok: false; error: string; stop?: boolean }
declare global { interface Window { shoebox: { call: (name: string, ...a: unknown[]) => Promise<Result<unknown>>; saveNow: (l: Library) => boolean; pathOf: (f: File) => string } } }

export class ApiError extends Error { constructor(m: string, readonly stop = false) { super(m) } }
async function call<T>(name: string, ...a: unknown[]): Promise<T> {
  const r = (await window.shoebox.call(name, ...a)) as Result<T>
  if (!r.ok) throw new ApiError(r.error, r.stop)
  return r.value
}
export const api = {
  load: () => call<{ library: Library; recovered: boolean; settings: AppSettings }>('load'),
  save: (l: Library) => call<void>('save', l),
  saveNow: (l: Library) => window.shoebox.saveNow(l),
  import: (paths: string[], known: string[]) => call<{ files: ScanFile[]; already: string[]; unsupported: string[] }>('import', paths, known),
  pick: (kind: 'files' | 'folder') => call<string[]>('pick', kind),
  original: (f: ScanFile) => call<Uint8Array>('original', f.id, f.ext),
  savePage: (id: string, n: number, jpeg: Uint8Array, text: string) => call<void>('save-page', id, n, jpeg, text),
  removeFile: (f: ScanFile) => call<void>('remove-file', f),
  readClaude: (f: ScanFile, p: Library['profile']) => call<{ receipts: RawReceipt[]; costUsd: number }>('read-claude', f, p),
  readOffline: (f: ScanFile) => call<string[]>('read-offline', f),
  setKey: (k: string) => call<AppSettings>('set-key', k),
  clearKey: () => call<AppSettings>('clear-key'),
  setReader: (r: Reader) => call<AppSettings>('set-reader', r),
  export: (what: 'excel' | 'pdf' | 'folder' | 'letter', l: Library, year: number, heading?: string) => call<string>('export', what, l, year, heading),
  backup: () => call<string>('backup'),
  restore: () => call<boolean>('restore'),
  openFolder: () => call<void>('open-folder'),
  show: (p: string) => call<void>('show', p),
  link: (u: string) => call<void>('open-link', u),
  pathOf: (f: File) => window.shoebox.pathOf(f),
}
export const pageUrl = (fileId: string, n: number) => `shoebox://page/${fileId}/${n}`
export const todayIso = () => new Date().toLocaleDateString('en-CA')
