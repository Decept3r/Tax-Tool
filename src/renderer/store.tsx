import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { blankReceipt, byHand, fromClaude, fromText, TYPE_IN, untouched } from '../shared/ingest'
import { emptyYear, type AppSettings, type Library, type Receipt, type ScanFile, type YearInfo } from '../shared/types'
import { api, ApiError, todayIso } from './api'
import { makePages, scanProblem } from './scan'

interface Notice { text: string; tone: 'good' | 'bad'; path?: string }
interface Ctx {
  lib: Library; settings: AppSettings; year: number; setYear: (y: number) => void
  update: (fn: (l: Library) => Library) => void
  setYearInfo: (fn: (y: YearInfo) => YearInfo) => void
  setSettings: (s: AppSettings) => void
  notice: Notice | null; say: (n: Notice | null) => void
  addPaths: (p: string[]) => Promise<void>
  reading: { active: boolean; done: number; total: number }
  paused: string; resume: () => void; retry: (id: string) => void
  dropReceipt: (r: Receipt) => void; dropFile: (f: ScanFile) => void; typeIn: (fileId?: string, pages?: number[]) => Receipt; readBlank: () => void
  reload: () => Promise<void>
}
const C = createContext<Ctx>(null!)
export const useApp = () => useContext(C)

/** Before July most people are still working on last year. */
const startYear = () => { const d = new Date(); return d.getMonth() < 6 ? d.getFullYear() - 1 : d.getFullYear() }

/** Scans whose receipts are all still empty. */
export const blankFiles = (l: Library) => new Set(l.receipts.filter(untouched).map((r) => r.fileId).filter((id) => l.receipts.every((r) => r.fileId !== id || untouched(r))))

export function Provider({ first, children }: { first: { library: Library; recovered: boolean; settings: AppSettings }; children: ReactNode }) {
  const reset = (l: Library): Library => ({ ...l, files: l.files.map((f) => (f.state === 'reading' ? { ...f, state: 'waiting' } : f)) })
  const [lib, setLib] = useState(() => reset(first.library))
  const [settings, setSettings] = useState(first.settings)
  const [year, setYear] = useState(startYear)
  const [notice, say] = useState<Notice | null>(first.recovered ? { text: 'The data file was damaged, so Shoebox opened the most recent saved copy. Please check your latest changes.', tone: 'bad' } : null)
  const [paused, setPaused] = useState('')
  const [batch, setBatch] = useState({ done: 0, total: 0 })
  const ref = useRef(lib), cfg = useRef(settings), stopped = useRef(false), running = useRef(0), timer = useRef(0), dirty = useRef(false)
  cfg.current = settings

  const update = useCallback((fn: (l: Library) => Library) => {
    const next = fn(ref.current); if (next === ref.current) return
    ref.current = next; dirty.current = true; setLib(next)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      dirty.current = false
      api.save(ref.current).catch((e: Error) => { dirty.current = true; say({ text: `Your last change was not saved. ${e.message}`, tone: 'bad' }) })
    }, 300)
  }, [])
  useEffect(() => {
    const flush = () => { if (dirty.current && api.saveNow(ref.current)) dirty.current = false }
    window.addEventListener('pagehide', flush); window.addEventListener('beforeunload', flush)
    return () => { window.removeEventListener('pagehide', flush); window.removeEventListener('beforeunload', flush) }
  }, [])

  const patchFile = useCallback((id: string, p: Partial<ScanFile>) => update((l) => ({ ...l, files: l.files.map((f) => (f.id === id ? { ...f, ...p } : f)) })), [update])

  const readOne = useCallback(async (f0: ScanFile) => {
    let f = f0
    try {
      if (!f.pageCount) {
        let n: number
        try { n = await makePages(f) } catch (e) { if (e instanceof ApiError) throw e; console.error('could not open scan', (e as Error)?.name, (e as Error)?.message); throw new ApiError(scanProblem(e)) }
        f = { ...f, pageCount: n }; patchFile(f.id, { pageCount: n })
      }
      let found: Receipt[], cost = 0
      if (cfg.current.reader === 'claude') {
        const r = await api.readClaude(f, ref.current.profile); cost = r.costUsd
        found = fromClaude(r.receipts, f, ref.current, todayIso())
      } else if (cfg.current.reader === 'manual') found = byHand(f, ref.current)
      else found = fromText(await api.readOffline(f), f, ref.current, todayIso())
      update((l) => l.files.some((x) => x.id === f.id) ? { ...l, spentUsd: l.spentUsd + cost, receipts: [...l.receipts, ...found], files: l.files.map((x) => (x.id === f.id ? { ...x, state: found.length ? 'done' : 'failed', error: found.length ? '' : 'No receipt was found on this scan.' } : x)) } : l)
      setBatch((b) => ({ ...b, done: b.done + 1 }))
    } catch (e) {
      const err = e instanceof ApiError ? e : new ApiError('Something went wrong while reading this file.')
      if (err.stop) { stopped.current = true; setPaused(err.message); patchFile(f.id, { state: 'waiting' }) }
      else { patchFile(f.id, { state: 'failed', error: err.message }); setBatch((b) => ({ ...b, done: b.done + 1 })) }
    }
  }, [patchFile, update])

  const pump = useCallback(() => {
    if (stopped.current || !ref.current.profile.setupDone) return
    const limit = cfg.current.reader === 'claude' ? 3 : 1
    while (running.current < limit) {
      const next = ref.current.files.find((f) => f.state === 'waiting'); if (!next) break
      running.current++; patchFile(next.id, { state: 'reading' })
      void readOne(next).finally(() => { running.current--; pump() })
    }
  }, [patchFile, readOne])

  const waiting = lib.files.filter((f) => f.state === 'waiting' || f.state === 'reading').length
  useEffect(() => { if (waiting) pump(); else setBatch({ done: 0, total: 0 }) }, [waiting, lib.profile.setupDone, pump])

  const addPaths = useCallback(async (paths: string[]) => {
    if (!paths.length) return
    try {
      const r = await api.import(paths, ref.current.files.map((f) => f.hash))
      if (r.files.length) update((l) => ({ ...l, files: [...l.files, ...r.files] }))
      const bits: string[] = []
      if (r.files.length) bits.push(`Added ${r.files.length} ${r.files.length === 1 ? 'scan' : 'scans'}.`)
      if (r.already.length) bits.push(`Skipped ${r.already.length} you already added.`)
      if (r.unsupported.length) bits.push(`Couldn’t use ${r.unsupported.slice(0, 3).join(', ')}${r.unsupported.length > 3 ? ` and ${r.unsupported.length - 3} more` : ''}. Shoebox reads PDFs and pictures.`)
      say({ text: bits.join(' ') || 'No scans were found there.', tone: r.files.length ? 'good' : 'bad' })
    } catch (e) { say({ text: (e as Error).message, tone: 'bad' }) }
  }, [update])

  const resume = useCallback(() => { stopped.current = false; setPaused(''); pump() }, [pump])
  const retry = useCallback((id: string) => { stopped.current = false; setPaused(''); patchFile(id, { state: 'waiting', error: '' }) }, [patchFile])
  const dropFile = useCallback((f: ScanFile) => { update((l) => ({ ...l, files: l.files.filter((x) => x.id !== f.id), receipts: l.receipts.filter((r) => r.fileId !== f.id) })); api.removeFile(f).catch(console.error) }, [update])
  const dropReceipt = useCallback((r: Receipt) => {
    const f = ref.current.files.find((x) => x.id === r.fileId)
    if (f && !ref.current.receipts.some((x) => x.fileId === f.id && x.id !== r.id)) return dropFile(f)
    update((l) => ({ ...l, receipts: l.receipts.filter((x) => x.id !== r.id) }))
  }, [dropFile, update])
  const typeIn = useCallback((fileId = '', pages?: number[]) => {
    const f = ref.current.files.find((x) => x.id === fileId)
    const r = blankReceipt({ fileId, pages: pages ?? (f ? Array.from({ length: f.pageCount }, (_, i) => i + 1) : []), belongsTo: ref.current.profile.activities[0]?.id ?? 'personal', reasons: [f ? TYPE_IN : 'Fill in the boxes below.'] })
    update((l) => ({ ...l, receipts: [...l.receipts, r], files: l.files.map((x) => (x.id === fileId ? { ...x, state: 'done', error: '' } : x)) })); return r
  }, [update])
  /** Hands scans that nobody has started typing in over to Claude. */
  const readBlank = useCallback(() => update((l) => {
    const ids = blankFiles(l); return { ...l, receipts: l.receipts.filter((r) => !ids.has(r.fileId)), files: l.files.map((f) => (ids.has(f.id) ? { ...f, state: 'waiting', error: '' } : f)) }
  }), [update])
  const reload = useCallback(async () => { const d = await api.load(); const l = reset(d.library); clearTimeout(timer.current); dirty.current = false; ref.current = l; setLib(l); setSettings(d.settings) }, [])
  const setYearInfo = useCallback((fn: (y: YearInfo) => YearInfo) => update((l) => ({ ...l, years: { ...l.years, [year]: fn(l.years[year] ?? emptyYear()) } })), [update, year])

  const reading = { active: waiting > 0 && !paused, done: batch.done, total: batch.done + waiting }
  const value = useMemo<Ctx>(() => ({ lib, settings, year, setYear, update, setYearInfo, setSettings, notice, say, addPaths, reading, paused, resume, retry, dropReceipt, dropFile, typeIn, readBlank, reload }),
    [lib, settings, year, notice, paused, batch, waiting])
  return <C.Provider value={value}>{children}</C.Provider>
}
