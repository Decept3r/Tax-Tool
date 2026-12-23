import { FilePlus, FolderPlus, PenLine, ScanLine } from 'lucide-react'
import { useMemo, useState } from 'react'
import { blockers, counts, taxYearOf } from '../../shared/calc'
import { GROUP_NAMES, heading, headingName, HEADINGS } from '../../shared/headings'
import { money, shortDate } from '../../shared/money'
import { untouched } from '../../shared/ingest'
import { belongsName } from '../../shared/report'
import type { Receipt } from '../../shared/types'
import { api } from '../api'
import { blankFiles, useApp } from '../store'
import { Sure } from '../ui'

export interface Filter { heading?: string; text?: string }
export function Receipts({ filter, setFilter, open }: { filter: Filter; setFilter: (f: Filter) => void; open: (ids: string[], at: number) => void }) {
  const { lib, year, setYear, addPaths, reading, paused, resume, retry, dropFile, typeIn, readBlank, settings, setSettings, say } = useApp()
  const [limit, setLimit] = useState(100)
  const pick = async (k: 'files' | 'folder') => { try { await addPaths(await api.pick(k)) } catch (e) { say({ text: (e as Error).message, tone: 'bad' }) } }
  const type = (id?: string) => { const r = typeIn(id); open([r.id], 0) }
  const { check, sorted, other } = useMemo(() => {
    const check: Receipt[] = [], sorted: Receipt[] = [], other = new Map<number, number>()
    for (const r of lib.receipts) {
      const y = taxYearOf(r)
      if (!counts(r, lib.profile)) check.push(r)
      else if (y === year || y === null) sorted.push(r)
      else other.set(y, (other.get(y) ?? 0) + 1)
    }
    sorted.sort((a, b) => b.date.localeCompare(a.date))
    return { check, sorted, other: [...other].sort((a, b) => b[0] - a[0]) }
  }, [lib.receipts, lib.profile, year])
  const group = filter.heading === 'car' || filter.heading === 'home' ? filter.heading : null
  const q = (filter.text ?? '').trim().toLowerCase()
  const shown = sorted.filter((r) => (!filter.heading || (group ? heading(r.heading)?.group === group : r.heading === filter.heading)) && (!q || `${r.vendor} ${r.description} ${r.note} ${headingName(r.heading)} ${r.total === null ? '' : r.total / 100}`.toLowerCase().includes(q)))
  const failed = lib.files.filter((f) => f.state === 'failed')
  const used = HEADINGS.filter((h) => sorted.some((r) => r.heading === h.id))
  const blank = settings.reader === 'claude' ? blankFiles(lib).size : 0, manual = settings.reader === 'manual'
  const empty = !lib.receipts.length && !lib.files.length

  const adders = <div className="row wrap"><button className="btn primary" onClick={() => void pick('files')}><FilePlus size={20} aria-hidden />Add scans</button><button className="btn" onClick={() => void pick('folder')}><FolderPlus size={20} aria-hidden />Add a whole folder</button><button className="btn quiet" onClick={() => type()}><PenLine size={20} aria-hidden />Type one in</button></div>
  if (empty) return <><h1>Receipts</h1><section className="dropzone"><ScanLine size={44} aria-hidden /><h2>Add your scanned receipts</h2><p>Drag your scans into this window, or press a button below. PDFs and photos both work, and one scan can hold several receipts.</p>{adders}<p className="help">Shoebox makes its own copy. Your files stay where they are.</p></section></>

  return <>
    <header className="top"><h1>Receipts</h1>{adders}</header>
    {reading.active && <section className="progress" role="status"><p><b>{manual ? 'Getting your scans ready.' : 'Reading your scans.'}</b> {reading.done} of {reading.total} done. You can keep working while this runs.</p><progress max={reading.total} value={reading.done} aria-label="Scans read" /></section>}
    {paused && <section className="card warn"><h2>Reading has stopped</h2><p>{paused} Your scans are safe and waiting.</p><div className="row wrap"><button className="btn primary" onClick={resume}>Try again</button>{settings.reader === 'claude' && <button className="btn" onClick={() => void api.setReader('offline').then((s) => { setSettings(s); setTimeout(resume, 0) })}>Let this computer have a try</button>}{settings.reader === 'claude' && <button className="btn" onClick={() => void api.setReader('manual').then((s) => { setSettings(s); setTimeout(resume, 0) })}>Type them in myself</button>}</div></section>}
    {failed.length > 0 && <section className="card"><h2>{failed.length === 1 ? '1 scan needs help' : `${failed.length} scans need help`}</h2>{failed.length > 1 && <button className="btn" onClick={() => failed.forEach((f) => retry(f.id))}>Try all of them again</button>}<ul className="list">{failed.map((f) => <li key={f.id}><div className="grow"><b>{f.name}</b><small>{f.error}</small></div><button className="btn" onClick={() => retry(f.id)}>Try again</button><button className="btn" onClick={() => type(f.id)}>Type it in</button><Sure label="Remove" ask="Remove this scan?" yes="Remove" onYes={() => dropFile(f)} /></li>)}</ul></section>}

    {check.length > 0 && <section className="card check"><div className="top"><div><h2>{check.length === 1 ? `1 receipt to ${manual ? 'fill in' : 'check'}` : `${check.length} receipts to ${manual ? 'fill in' : 'check'}`}</h2><p>These are not in your totals until you {manual ? 'fill them in' : 'check them'}.</p></div><div className="row wrap">{blank > 0 && <button className="btn" onClick={readBlank}>Let Claude read {blank === 1 ? '1 empty one' : `the ${blank} empty ones`}</button>}<button className="btn primary" onClick={() => open(check.map((r) => r.id), 0)}>{manual ? 'Fill them in' : 'Check them now'}</button></div></div>
      <ul className="list">{check.slice(0, 8).map((r, i) => <li key={r.id}><button className="rowbtn" onClick={() => open(check.map((x) => x.id), i)}><span className="date">{shortDate(r.date)}</span><span className="grow"><b>{r.vendor || (untouched(r) ? lib.files.find((f) => f.id === r.fileId)?.name : '') || 'Unknown seller'}</b><small>{r.reasons[0] ?? blockers(r, lib.profile)[0] ?? 'Please check this one.'}</small></span><span className="num">{money(r.total) || 'No total'}</span></button></li>)}</ul>{check.length > 8 && <p className="help">And {check.length - 8} more.</p>}</section>}
    {!check.length && !reading.active && !paused && sorted.length > 0 && <p className="allgood">Every receipt has been checked.</p>}

    {other.length > 0 && <p className="help">Looking for more? {other.map(([y, n], i) => <span key={y}>{i > 0 && ', '}<button className="link" onClick={() => setYear(y)}>{n} from {y}</button></span>)}</p>}
    {sorted.length > 0 && <section><div className="top"><h2>Sorted for {year}</h2><div className="row wrap"><input type="search" aria-label="Search receipts" placeholder="Search" value={filter.text ?? ''} onChange={(e) => setFilter({ ...filter, text: e.target.value })} />
      <select aria-label="Show heading" value={filter.heading ?? ''} onChange={(e) => setFilter({ ...filter, heading: e.target.value || undefined })}><option value="">All headings</option>{group && <option value={group}>{GROUP_NAMES[group]}</option>}{used.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></div></div>
      <ul className="list ruled">{shown.slice(0, limit).map((r, i) => <li key={r.id}><button className="rowbtn" onClick={() => open(shown.map((x) => x.id), i)}><span className="date">{shortDate(r.date)}</span><span className="grow"><b>{r.vendor || 'Unknown seller'}</b><small>{[headingName(r.heading), lib.profile.activities.length > 1 || r.belongsTo === 'personal' ? belongsName(lib, r) : ''].filter(Boolean).join(', ')}</small></span><span className="num">{money(r.total)}</span></button></li>)}</ul>
      {!shown.length && <p>No receipts match. <button className="link" onClick={() => setFilter({})}>Show all</button></p>}
      {shown.length > limit && <button className="btn" onClick={() => setLimit(limit + 200)}>Show more</button>}</section>}
  </>
}
