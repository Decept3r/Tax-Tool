import { useState } from 'react'
import { bestMedical, carWorkKm, findGaps, summarize } from '../../shared/calc'
import { asksFor } from '../../shared/checklist'
import { newId } from '../../shared/ingest'
import { isDate, money, monthName, niceDate, shortDate } from '../../shared/money'
import { ratesFor } from '../../shared/rates'
import { emptyHome, emptyYear, type HomeOffice } from '../../shared/types'
import type { Screen } from '../App'
import { todayIso } from '../api'
import { useApp } from '../store'
import { Choice, Field, Money, Num, Sure, Text } from '../ui'

export function Claims({ go }: { go: (s: Screen) => void }) {
  const { lib, year, setYearInfo } = useApp(); const info = lib.years[year] ?? emptyYear(); const biz = lib.profile.activities.filter((a) => a.kind === 'business')
  const [pick, setPick] = useState(''), id = biz.find((b) => b.id === pick)?.id ?? biz[0]?.id ?? ''
  const s = summarize(lib, year), form = s.forms.find((f) => f.key === id), sells = !!form && (form.goods.length > 0 || !!info.stock[id])
  const gaps = findGaps(lib, year, todayIso()), asks = asksFor(lib.profile), left = asks.filter((a) => !info.checklist[a.id]), from = ratesFor(year).from
  return <><h1>Extra claims for {year}</h1><p className="lead">These are the things people most often forget or get wrong. Do the ones that fit you and skip the rest.</p>
    {from !== year && <p className="card warn slim">Shoebox doesn’t have the CRA’s limits for {year}, so it is using {from}. Your tax software will use the right ones.</p>}
    {gaps.length > 0 && <section className="card"><h2>Bills that might be missing</h2><p>These show up most months, but not all.</p><ul className="list">{gaps.map((g) => <li key={g.vendor}><span className="grow"><b>{g.vendor}</b><small>Nothing for {g.months.map(monthName).join(', ')}</small></span></li>)}</ul><p className="help">Look in your email or the company’s website, then add them under Receipts.</p></section>}
    {biz.length > 1 && <section className="card"><Field label="Which business are you working on?" help="Answer the next questions once for each business.">{(x) => <select id={x} value={id} onChange={(e) => setPick(e.target.value)}>{biz.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>}</Field></section>}
    {biz.length > 0 && <><Home key={`h${year}${id}`} id={id} home={info.homes[id] ?? emptyHome()} result={form?.home} big={!!form?.capital.length} /><Car key={`c${year}${id}`} id={id} result={form?.car} />{sells && <StockCard key={`s${year}${id}`} id={id} />}</>}
    {lib.profile.personal && <Medical />}
    <section className="card"><h2>Easy to forget</h2><p>{left.length ? `${left.length} questions left. If the answer is yes, find the receipts and add them.` : 'You have answered every question.'}</p>
      <ul className="asks">{asks.map((a) => { const v = info.checklist[a.id]; const put = (x: 'have' | 'no') => setYearInfo((y) => { const c = { ...y.checklist }; if (c[a.id] === x) delete c[a.id]; else c[a.id] = x; return { ...y, checklist: c } }); return <li key={a.id} className={v ? 'done' : ''}><div className="grow"><b>{a.q}</b><small>{a.rule}</small></div><div className="pair" role="group" aria-label={a.q}><button aria-pressed={v === 'have'} onClick={() => put('have')}>Yes, added</button><button aria-pressed={v === 'no'} onClick={() => put('no')}>Not me</button></div></li> })}</ul><button className="btn" onClick={() => go('receipts')}>Go to receipts</button></section></>
}

function StockCard({ id }: { id: string }) {
  const { lib, year, setYearInfo } = useApp(); const s = lib.years[year]?.stock[id] ?? { open: 0, close: 0 }
  const set = (p: Partial<typeof s>) => setYearInfo((y) => ({ ...y, stock: { ...y.stock, [id]: { ...s, ...p } } }))
  return <section className="card"><h2>Stock you haven’t sold</h2><p>You only claim the cost of what you sold. Add up what your unsold stock cost you on each of these days.</p><div className="two"><Money label={`Unsold on January 1, ${year}`} value={s.open} onChange={(v) => set({ open: v ?? 0 })} help="Use the closing amount from last year’s return." /><Money label={`Unsold on December 31, ${year}`} value={s.close} onChange={(v) => set({ close: v ?? 0 })} help="Leave blank if you don’t keep stock." /></div></section>
}
function Home({ id, home: h, result, big }: { id: string; big: boolean; home: HomeOffice; result?: NonNullable<ReturnType<typeof summarize>['forms'][number]['home']> }) {
  const { setYearInfo, year } = useApp(); const set = (p: Partial<HomeOffice>) => setYearInfo((y) => ({ ...y, homes: { ...y.homes, [id]: { ...(y.homes[id] ?? emptyHome()), ...p } } }))
  const no = h.qualifies === 'neither' || (h.qualifies === 'clients' && !h.onlyForWork)
  return <section className="card"><h2>Working from home</h2><p>You can claim part of your heat, hydro, insurance, rent and other home costs. This is for self-employed work.</p>
    <Choice legend="Which one is true for you?" value={h.qualifies} onChange={(qualifies) => set({ qualifies })} options={[['principal', 'Home is where I do most of my work'], ['clients', 'I use a space only for work, and I regularly meet clients there'], ['neither', 'Neither']]} />
    {h.qualifies && h.qualifies !== 'neither' && <><div className="two"><Num label="Size of your work space" value={h.officeArea} onChange={(officeArea) => set({ officeArea })} suffix="sq ft" /><Num label="Size of your whole home" value={h.homeArea} onChange={(homeArea) => set({ homeArea })} suffix="sq ft" /></div>
      <Choice legend="Is the space used only for work?" value={h.onlyForWork ? 'yes' : 'no'} onChange={(v) => set({ onlyForWork: v === 'yes' })} options={[['yes', 'Yes, only for work'], ['no', 'No, we use it for other things too']]} />
      {!h.onlyForWork && <div className="two"><Num label="Work hours on a work day" value={h.hoursPerDay} max={24} onChange={(hoursPerDay) => set({ hoursPerDay })} suffix="hours" /><Num label="Work days each week" value={h.daysPerWeek} max={7} onChange={(daysPerWeek) => set({ daysPerWeek })} suffix="days" /></div>}
      <Money label="Left over from last year (optional)" value={h.carryForward} onChange={(v) => set({ carryForward: v ?? 0 })} help={`On your ${year - 1} Form T2125, this is the home office amount you could carry forward.`} />{(big || h.cca > 0) && <Money label="Capital cost allowance (CCA) this year (optional)" value={h.cca} onChange={(v) => set({ cca: v ?? 0 })} help="Your tax software works this out from your big purchases. It lowers how much home office you can claim this year." />}</>}
    {no && h.qualifies && <p className="result">The CRA doesn’t allow a home office claim in this case.</p>}
    {!no && result && result.ready && <div className="result"><p><b>{money(result.claim)}</b> goes on line 9945. That is {(result.share * 100).toFixed(1)}% of {money(result.pool)} in home costs.</p>{result.carryOut > 0 && <p>{money(result.carryOut)} carries forward to next year.</p>}{!result.pool && <p>Add your home bills under Receipts and choose a “Home” heading.</p>}{result.warnings.map((w) => <p key={w}>{w}</p>)}<p className="help">If you own your home, don’t claim “capital cost allowance” on it without advice. It can lead to tax when you sell.</p></div>}</section>
}
function Car({ id, result }: { id: string; result?: NonNullable<ReturnType<typeof summarize>['forms'][number]['car']> }) {
  const { lib, year, setYearInfo } = useApp(); const info = lib.years[year] ?? emptyYear(), c = info.car; const set = (p: Partial<typeof c>) => setYearInfo((y) => ({ ...y, car: { ...y.car, ...p } }))
  const [d, setD] = useState(''), [where, setWhere] = useState(''), [why, setWhy] = useState(''), [km, setKm] = useState(0), [err, setErr] = useState(''), [n, setN] = useState(0)
  const trips = c.trips.filter((t) => t.activityId === id && t.date.startsWith(`${year}-`)).sort((a, b) => b.date.localeCompare(a.date))
  const add = () => { if (!isDate(d) || !km) return setErr('Fill in the date and the km.'); if (!d.startsWith(`${year}-`)) return setErr(`That date isn’t in ${year}.`); set({ trips: [...c.trips, { id: newId(), activityId: id, date: d, where: where.trim(), why: why.trim(), km }] }); setErr(''); setKm(0); setN(n + 1) }
  return <section className="card"><h2>Driving for work</h2><p>Add your gas, insurance and repair receipts at their full amount. Shoebox counts only the work share, based on your kilometres. This works for one car.</p>
    <div className="two"><Num label={`All km driven in ${year}`} value={c.totalKm} onChange={(totalKm) => set({ totalKm })} suffix="km" help="The odometer on December 31 minus the odometer on January 1." />{trips.length ? <div className="field"><label>Work km</label><p className="static">{carWorkKm(info, year, id).toLocaleString('en-CA')} km, from your trips below</p></div> : <Num label="Work km" value={c.workKm[id] ?? 0} onChange={(km) => set({ workKm: { ...c.workKm, [id]: km } })} suffix="km" help="From your logbook. Or list your trips below and Shoebox adds them up." />}</div>
    <details open={trips.length > 0}><summary>List my work trips</summary><p className="help">The CRA expects a record with the date, where you went, why, and the km.</p><form className="inline" key={n} onSubmit={(e) => { e.preventDefault(); add() }}><Field label="Date">{(id) => <input id={id} type="date" min={`${year}-01-01`} max={`${year}-12-31`} value={d} onChange={(e) => setD(e.target.value)} />}</Field><Text label="Where" value={where} onChange={setWhere} /><Text label="Why" value={why} onChange={setWhy} /><Num label="Km, both ways" value={km} onChange={setKm} suffix="km" /><button className="btn">Add trip</button>{err && <p className="err wide" role="alert">{err}</p>}</form>
      {trips.length > 0 && <ul className="list ruled">{trips.map((t) => <li key={t.id}><span className="date">{shortDate(t.date)}</span><span className="grow"><b>{t.where || 'Trip'}</b><small>{t.why}</small></span><span className="num">{t.km} km</span><Sure label="Remove" ask="Remove this trip?" yes="Remove" onYes={() => set({ trips: c.trips.filter((x) => x.id !== t.id) })} /></li>)}</ul>}</details>
    {result && result.ready && <div className="result"><p><b>{money(result.claim)}</b> goes on line 9281. That is {(result.share * 100).toFixed(1)}% of {money(result.pool)} in car costs{result.parking > 0 && <>, plus {money(result.parking)} in work parking</>}.</p>{result.warnings.map((w) => <p key={w}>{w}</p>)}</div>}</section>
}
function Medical() {
  const { lib, year, setYearInfo } = useApp(); const m = bestMedical(lib, year), net = lib.years[year]?.netIncome ?? 0
  return <section className="card"><h2>Medical costs</h2><p>You can use any 12 months in a row that end in {year}. Shoebox finds the 12 months that add up to the most. Add receipts from {year - 1} too, unless you already claimed them.</p>
    <Money label="Net income of the person claiming (line 23600)" value={net} onChange={(v) => setYearInfo((y) => ({ ...y, netIncome: v ?? 0 }))} help="Don’t know it yet? Leave it blank and use last year’s number later. For couples, it often works best when the person with the lower income claims, as long as they owe some tax." />
    {m.count > 0 ? <div className="result"><p>Best 12 months: <b>{niceDate(m.start)} to {niceDate(m.end)}</b></p><p>You paid {money(m.paid)}. The first {money(m.threshold)} doesn’t count{m.usesMax ? ' (it could be less, depending on income)' : ''}, which leaves <b>{money(m.claim)}</b>.</p>{m.claim > m.calendarClaim && <p>That is {money(m.claim - m.calendarClaim)} more than using January to December.</p>}<p className="help">Enter the full {money(m.paid)} on line 33099. Your software takes off the part that doesn’t count.</p></div> : <p className="blank">No checked medical receipts yet.</p>}</section>
}
