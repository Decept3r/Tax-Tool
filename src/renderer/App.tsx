import { Archive, CircleHelp, Coins, FileCheck, Inbox, Search, Settings as Gear, Table, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { counts } from '../shared/calc'
import { api } from './api'
import { Claims } from './screens/Claims'
import { Finish } from './screens/Finish'
import { Help } from './screens/Help'
import { Income } from './screens/Income'
import { Receipts, type Filter } from './screens/Receipts'
import { Review } from './screens/Review'
import { SettingsScreen } from './screens/Settings'
import { Setup } from './screens/Setup'
import { Totals } from './screens/Totals'
import { useApp } from './store'

export type Screen = 'receipts' | 'income' | 'claims' | 'totals' | 'finish' | 'settings' | 'help'
export function App() {
  const { lib, year, setYear, notice, say, addPaths } = useApp()
  const [screen, go] = useState<Screen>('receipts'), [filter, setFilter] = useState<Filter>({}), [open, setOpen] = useState<{ ids: string[]; at: number } | null>(null), [over, setOver] = useState(false)
  const depth = useRef(0), main = useRef<HTMLElement>(null)
  const was = useRef(screen)
  // Clears old messages when the screen changes, but not on opening, when there may be a warning to read.
  useEffect(() => { if (was.current === screen) return; was.current = screen; main.current?.scrollTo(0, 0); say(null) }, [screen])
  useEffect(() => { if (notice?.tone === 'good' && !notice.path) { const t = setTimeout(() => say(null), 7000); return () => clearTimeout(t) } }, [notice])
  const ready = lib.profile.setupDone
  useEffect(() => {
    const has = (e: DragEvent) => ready && !!e.dataTransfer?.types.includes('Files')
    const enter = (e: DragEvent) => { if (has(e)) { depth.current++; setOver(true) } }
    const leave = () => { depth.current = Math.max(0, depth.current - 1); if (!depth.current) setOver(false) }
    const stop = (e: DragEvent) => e.preventDefault()
    const drop = (e: DragEvent) => { e.preventDefault(); depth.current = 0; setOver(false); if (has(e)) { const paths = [...e.dataTransfer!.files].map(api.pathOf).filter(Boolean); go('receipts'); setTimeout(() => void addPaths(paths)) } }
    window.addEventListener('dragenter', enter); window.addEventListener('dragleave', leave); window.addEventListener('dragover', stop); window.addEventListener('drop', drop)
    return () => { window.removeEventListener('dragenter', enter); window.removeEventListener('dragleave', leave); window.removeEventListener('dragover', stop); window.removeEventListener('drop', drop) }
  }, [addPaths, ready])

  if (!ready) return <Setup />
  const need = lib.receipts.filter((r) => !counts(r, lib.profile)).length
  const nav: [Screen, string, typeof Inbox, number?][] = [['receipts', 'Receipts', Inbox, need], ...(lib.profile.activities.length ? [['income', 'Income', Coins] as [Screen, string, typeof Inbox]] : []), ['claims', 'Extra claims', Search], ['totals', 'Totals', Table], ['finish', 'File my taxes', FileCheck]]
  const now = new Date().getFullYear()
  const years = [...new Set([now, now - 1, now - 2, year, ...lib.receipts.flatMap((r) => (r.date ? [+r.date.slice(0, 4)] : []))])].filter((y) => y > 2000 && y <= now + 1).sort((a, b) => b - a)
  const item = ([id, label, Icon, n]: (typeof nav)[number]) => <button key={id} className={screen === id ? 'on' : ''} aria-current={screen === id ? 'page' : undefined} onClick={() => { if (id === 'receipts') setFilter({}); go(id) }}><Icon size={20} aria-hidden /><span>{label}</span>{!!n && <em aria-label={`${n} need checking`}>{n}</em>}</button>
  return <div className="app">
    <nav aria-label="Main">
      <div className="brand"><Archive size={24} aria-hidden />Shoebox</div>
      <label className="year">Tax year<select value={year} onChange={(e) => setYear(+e.target.value)}>{years.map((y) => <option key={y}>{y}</option>)}</select></label>
      {nav.map(item)}<div className="grow" />{item(['settings', 'Settings', Gear])}{item(['help', 'Help', CircleHelp])}
    </nav>
    <main ref={main}>
      {notice && <div className={`notice ${notice.tone}`} role="status"><span>{notice.text}</span>{notice.path && <button className="link" onClick={() => void api.show(notice.path!)}>Show me</button>}<button className="icon" aria-label="Close message" onClick={() => say(null)}><X size={18} /></button></div>}
      {screen === 'receipts' && <Receipts filter={filter} setFilter={setFilter} open={(ids, at) => setOpen({ ids, at })} />}
      {screen === 'income' && <Income />}
      {screen === 'claims' && <Claims go={go} />}
      {screen === 'totals' && <Totals go={go} showHeading={(heading) => { setFilter({ heading }); go('receipts') }} />}
      {screen === 'finish' && <Finish go={go} />}
      {screen === 'settings' && <SettingsScreen />}
      {screen === 'help' && <Help />}
    </main>
    {open && <Review ids={open.ids} start={open.at} close={() => setOpen(null)} />}
    {over && <div className="drop-over" aria-hidden><div>Drop your scans to add them</div></div>}
  </div>
}
