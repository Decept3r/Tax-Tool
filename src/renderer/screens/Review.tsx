import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { blockers, counts, findDuplicate, tips } from '../../shared/calc'
import { GROUP_NAMES, heading, headingsFor, UNSURE, type Group } from '../../shared/headings'
import { learn, recall, TYPE_IN } from '../../shared/ingest'
import { shortDate } from '../../shared/money'
import type { FormKind, Receipt } from '../../shared/types'
import { pageUrl } from '../api'
import { useApp } from '../store'
import { Field, Money, Num, Sure, Text } from '../ui'

export function Review({ ids: first, start, close }: { ids: string[]; start: number; close: () => void }) {
  const { lib, typeIn } = useApp(); const [at, setAt] = useState(start), [ids, setIds] = useState(first); const box = useRef<HTMLDivElement>(null)
  const live = ids.filter((id) => lib.receipts.some((r) => r.id === id)); const i = Math.min(at, live.length - 1)
  const r = lib.receipts.find((x) => x.id === live[i])
  useEffect(() => { if (!r) close() }, [r])
  useEffect(() => { const was = document.activeElement as HTMLElement | null; const k = (e: KeyboardEvent) => { if (e.key === 'Tab' && box.current) { const f = [...box.current.querySelectorAll<HTMLElement>('button:not(:disabled),input,select,textarea,summary')].filter((x) => x.offsetParent); const a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus() } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() } } }; window.addEventListener('keydown', k); return () => { window.removeEventListener('keydown', k); was?.focus?.() } }, [])
  if (!r) return null
  return <div className="review" role="dialog" aria-modal="true" aria-label="Check receipt" ref={box}>
    <Picture key={`p${r.id}`} r={r} /><Form key={r.id} r={r} place={live.length > 1 ? `${i + 1} of ${live.length}` : ''} last={i >= live.length - 1} next={() => (i < live.length - 1 ? setAt(i + 1) : close())} back={i > 0 ? () => setAt(i - 1) : undefined} close={close}
      another={r.fileId ? () => { const x = typeIn(r.fileId, r.pages); setIds([...live.slice(0, i + 1), x.id, ...live.slice(i + 1)]); setAt(i + 1) } : undefined} />
  </div>
}

function Picture({ r }: { r: Receipt }) {
  const [n, setN] = useState(0), [zoom, setZoom] = useState(1)
  if (!r.fileId || !r.pages.length) return <div className="pic none"><p>There is no scan for this one. You typed it in.</p></div>
  return <div className="pic"><div className="tools"><button className="icon" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom(Math.max(1, zoom - 0.5))}><ZoomOut size={20} /></button><button className="icon" aria-label="Zoom in" disabled={zoom >= 4} onClick={() => setZoom(Math.min(4, zoom + 0.5))}><ZoomIn size={20} /></button>
    {r.pages.length > 1 && <><button className="icon" aria-label="Page before" disabled={!n} onClick={() => setN(n - 1)}><ChevronLeft size={20} /></button><span>Page {n + 1} of {r.pages.length}</span><button className="icon" aria-label="Next page" disabled={n >= r.pages.length - 1} onClick={() => setN(n + 1)}><ChevronRight size={20} /></button></>}</div>
    <div className="paper" tabIndex={0} aria-label="Scan, scroll to see more"><img src={pageUrl(r.fileId, r.pages[n])} alt="Your scanned receipt" className={zoom > 1 ? 'zoomed' : ''} style={zoom > 1 ? { width: `${zoom * 100}%` } : undefined} onClick={() => setZoom(zoom > 1 ? 1 : 2)} /></div></div>
}

function Form({ r: saved, place, last, next, back, close, another }: { another?: () => void; r: Receipt; place: string; last: boolean; next: () => void; back?: () => void; close: () => void }) {
  const { lib, update, dropReceipt } = useApp()
  const [r, setR] = useState(saved), [tried, setTried] = useState(false); const top = useRef<HTMLHeadingElement>(null)
  useEffect(() => { top.current?.focus() }, [])
  const set = (p: Partial<Receipt>) => setR((x) => ({ ...x, ...p }))
  const p = lib.profile, act = p.activities.find((a) => a.id === r.belongsTo)
  const kind: FormKind = act?.kind ?? 'personal'; const h = heading(r.heading), aside = h?.group === 'aside'
  const medical = r.heading === 'p-medical' || r.heading === 'p-medicalother'
  const stop = blockers(r, p); const pooled = h?.group === 'car' || h?.group === 'home'
  const changed = JSON.stringify(r) !== JSON.stringify(saved)
  const put = (x: Receipt, teach: boolean) => update((l) => ({ ...l, receipts: l.receipts.map((o) => (o.id === x.id ? x : o)), vendors: teach ? learn(l, x) : l.vendors }))
  const ok = () => { setTried(true); if (stop.length) return; const shopChanged = saved.status === 'check' || saved.heading !== r.heading || saved.belongsTo !== r.belongsTo || saved.sharePct !== r.sharePct; put({ ...r, status: 'ok', reasons: [] }, shopChanged); next() }
  const skip = () => { leave(); next() }
  const leave = () => { if (changed) put(counts(saved, p) && stop.length ? { ...r, status: 'check' } : r, false) }
  const leaving = useRef(leave); leaving.current = leave
  useEffect(() => {
    // Nothing typed is lost when the person presses Escape or closes the window.
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { leaving.current(); close() } }, bye = () => leaving.current()
    window.addEventListener('keydown', esc); window.addEventListener('beforeunload', bye, true)
    return () => { window.removeEventListener('keydown', esc); window.removeEventListener('beforeunload', bye, true) }
  }, [])
  const groups = (Object.keys(GROUP_NAMES) as Group[]).map((g) => [g, headingsFor(kind).filter((x) => x.group === g)] as const).filter(([, x]) => x.length)
  const twin = r.readBy === 'hand' && saved.status === 'check' ? findDuplicate(r, lib.receipts) : undefined
  const advice = tips(r, p)
  const fresh = saved.reasons.includes(TYPE_IN)
  // A shop filed before fills in its own heading. The person can still change it.
  const sameShop = () => { if (r.readBy === 'hand' && r.heading === UNSURE) { const m = recall(lib, r.vendor); if (m) set(m) } }
  return <form className="edit" onSubmit={(e) => { e.preventDefault(); ok() }}>
    <header><div><h2 tabIndex={-1} ref={top}>{counts(saved, p) ? 'Receipt' : fresh ? 'Fill in this receipt' : 'Check this receipt'}</h2>{place && <span className="help">{place}</span>}</div><button type="button" className="icon" aria-label="Close" onClick={() => { leave(); close() }}><X size={22} /></button></header>
    <div className="body">
      {fresh ? <p className="help">Type in what the receipt says. If the page is blank, delete it below.</p> : saved.reasons.length > 0 && <div className="why"><b>Please look at this</b><ul>{saved.reasons.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      <Text label="Seller" value={r.vendor} onChange={(vendor) => set({ vendor })} onBlur={sameShop} />
      <div className="two"><Field label="Date">{(id) => <input id={id} type="date" max="9999-12-31" value={r.date} onChange={(e) => set({ date: e.target.value })} />}</Field><Money label="Total paid, with tax" value={r.total} blank={null} onChange={(total) => set({ total })} /></div>
      {twin && <div className="why" role="status"><b>Is this one already in?</b> It looks the same as {twin.vendor || 'a receipt with no name'}, {shortDate(twin.date)}. If it is the same receipt, delete this copy below.</div>}
      <Field label="What was it for?">{(id) => <select id={id} value={act ? r.belongsTo : 'personal'} onChange={(e) => { const k = p.activities.find((a) => a.id === e.target.value)?.kind ?? 'personal'; set({ belongsTo: e.target.value, heading: h?.form === k ? r.heading : UNSURE }) }}>{p.activities.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.kind === 'business' ? 'business' : 'rental'})</option>)}<option value="personal">Personal</option></select>}</Field>
      <Field label="CRA heading" help={h?.help}>{(id, d) => <select id={id} aria-describedby={d} value={h?.form === kind ? r.heading : UNSURE} onChange={(e) => set({ heading: e.target.value })}><option value={UNSURE}>Choose a heading</option>{groups.map(([g, list]) => <optgroup key={g} label={GROUP_NAMES[g]}>{list.map((x) => <option key={x.id} value={x.id}>{x.name}{x.line ? ` (line ${x.line})` : ''}</option>)}</optgroup>)}</select>}</Field>
      {!aside && kind !== 'personal' && !pooled && <Num label={kind === 'business' ? 'Share used for work' : 'Share used for the rental'} suffix="%" max={100} value={r.sharePct} onChange={(sharePct) => set({ sharePct })} help={kind === 'business' ? 'Use 100 if it was only for work. For a phone you also use yourself, enter your honest estimate.' : 'Use 100 if it was only for the rental.'} />}
      {pooled && <p className="help">{h!.group === 'car' ? 'Enter the full amount. Shoebox works out the work share from your kilometres.' : 'Enter the full amount. Shoebox works out the work share from the size of your work space.'}</p>}
      {medical && <><Text label="Who was it for?" value={r.patient} onChange={(patient) => set({ patient })} /><label className="tick"><input type="checkbox" checked={r.claimedBefore} onChange={(e) => set({ claimedBefore: e.target.checked })} />I already claimed this on last year’s return</label></>}
      {!aside && (medical || r.heading === 'p-childcare') && <Money label="Paid back by insurance or anyone else" value={r.reimbursed} onChange={(v) => set({ reimbursed: v ?? 0 })} />}
      {!aside && <Text label="What did you buy?" value={r.description} onChange={(description) => set({ description })} />}
      <Text label="Note (optional)" value={r.note} onChange={(note) => set({ note })} />
      {advice.length > 0 && <div className="tips"><b>Good to know</b><ul>{advice.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      <details open={r.currency !== 'CAD' || (saved.readBy === 'hand' && p.gstMode === 'regular' && kind !== 'personal') || undefined}><summary>Tax and other details</summary><div className="two"><Money label="GST/HST" value={r.gst} onChange={(v) => set({ gst: v ?? 0 })} /><Money label="PST/QST" value={r.pst} onChange={(v) => set({ pst: v ?? 0 })} /></div><div className="two"><Text label="Seller’s GST/HST number" value={r.gstNumber} onChange={(gstNumber) => set({ gstNumber })} /><Field label="Currency">{(id) => <select id={id} value={r.currency} onChange={(e) => set({ currency: e.target.value })}>{[...new Set(['CAD', 'USD', 'EUR', 'GBP', r.currency])].map((c) => <option key={c}>{c}</option>)}</select>}</Field></div>{!medical && r.heading !== 'p-childcare' && !aside && <Money label="Paid back by anyone" value={r.reimbursed} onChange={(v) => set({ reimbursed: v ?? 0 })} />}</details>
      <div className="row wrap">{another && <button type="button" className="btn" onClick={() => { if (fresh && !stop.length) put({ ...r, status: 'ok', reasons: [] }, true); else leave(); another() }}>Add another receipt from this scan</button>}<Sure label="Delete this receipt" ask="Delete it for good?" yes="Delete" onYes={() => dropReceipt(saved)} /></div>
    </div>
    <footer>{tried && stop.length > 0 && <p className="err" role="alert">{stop.join(' ')}</p>}<div className="row">{back && <button type="button" className="btn" onClick={() => { leave(); back() }}>Back</button>}<span className="grow" />{(!last || saved.status === 'check') && <button type="button" className="btn" onClick={skip}>{saved.status === 'check' ? 'Skip for now' : 'Next'}</button>}<button className="btn primary">{saved.status !== 'check' ? 'Save' : fresh ? 'Save receipt' : 'Looks good'}</button></div></footer>
  </form>
}
