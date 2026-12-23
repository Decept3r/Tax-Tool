import { useState } from 'react'
import { newId } from '../../shared/ingest'
import { isDate, money, MONTHS, shortDate } from '../../shared/money'
import { ratesFor } from '../../shared/rates'
import type { Library } from '../../shared/types'
import { todayIso } from '../api'
import { useApp } from '../store'
import { Amount, Field, Money, Sure, Text } from '../ui'

/** Highest business income in any four calendar quarters in a row, which is how the GST/HST limit works. */
function busiestYear(lib: Library): number {
  const biz = new Set(lib.profile.activities.filter((a) => a.kind === 'business').map((a) => a.id)); const q = new Map<number, number>()
  for (const i of lib.income) if (biz.has(i.activityId) && isDate(i.date)) { const k = +i.date.slice(0, 4) * 4 + Math.floor((+i.date.slice(5, 7) - 1) / 3); q.set(k, (q.get(k) ?? 0) + i.amount) }
  return Math.max(0, ...[...q.keys()].map((k) => [0, 1, 2, 3].reduce((s, d) => s + (q.get(k - d) ?? 0), 0)))
}
export function Income() {
  const { lib, year, update } = useApp(); const acts = lib.profile.activities
  const [date, setDate] = useState(''), [payer, setPayer] = useState(''), [amount, setAmount] = useState<number | null>(null), [gst, setGst] = useState(0), [act, setAct] = useState(acts[0]?.id ?? ''), [err, setErr] = useState(''), [n, setN] = useState(0)
  const biz = acts.some((a) => a.kind === 'business'), lost = lib.income.filter((i) => !acts.some((a) => a.id === i.activityId))
  const list = lib.income.filter((i) => i.date.startsWith(`${year}-`) && !lost.includes(i)).sort((a, b) => b.date.localeCompare(a.date)); const total = list.reduce((s, i) => s + i.amount, 0)
  const months = MONTHS.map((_, m) => list.filter((i) => +i.date.slice(5, 7) === m + 1).reduce((s, i) => s + i.amount, 0))
  const limit = ratesFor(year).rates.smallSupplier, peak = lib.profile.gstMode === 'no' ? busiestYear(lib) : 0
  const add = () => {
    if (!isDate(date) || amount === null) return setErr('Fill in the date and the amount.')
    update((l) => ({ ...l, income: [...l.income, { id: newId(), date, payer: payer.trim(), amount, gst, activityId: act }] }))
    setErr(date.startsWith(`${year}-`) ? '' : `Saved under ${date.slice(0, 4)}, because of its date.`); setAmount(null); setGst(0); setPayer(''); setN(n + 1)
  }
  return <><h1>Income for {year}</h1><p className="lead">Add the money your {acts.every((a) => a.kind === 'rental') ? 'rental' : 'business'} brought in. You can add each payment, or one total for each month. {biz && 'Use the date you did the work or sent the bill, even if you were paid later. That is how the CRA wants most businesses to report it. '}Don’t add pay from a job here. That comes from your T4.</p>
    {peak >= limit * 0.85 && <section className="card warn"><h2>{peak > limit ? 'You may need to register for GST/HST' : 'You are getting close to the GST/HST limit'}</h2><p>Your business brought in {money(peak)} over four quarters in a row. Most businesses must register once they pass {money(limit)}.</p></section>}
    {lost.length > 0 && <section className="card warn"><h2>Some income needs a home</h2><p>It belonged to a business or property you removed. It isn’t counted until you choose where it goes.</p><ul className="list">{lost.map((i) => <li key={i.id}><span className="date">{i.date}</span><b className="grow">{i.payer || 'Payment'}</b><Amount v={i.amount} /><select aria-label="Move to" style={{ width: 220 }} value="" onChange={(e) => update((l) => ({ ...l, income: l.income.map((x) => (x.id === i.id ? { ...x, activityId: e.target.value } : x)) }))}><option value="" disabled>Move to…</option>{acts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></li>)}</ul></section>}
    <form className="card inline" key={n} onSubmit={(e) => { e.preventDefault(); add() }}><Field label="Date">{(id) => <input id={id} type="date" max={todayIso()} value={date} onChange={(e) => setDate(e.target.value)} />}</Field><Text label="Who paid you" value={payer} onChange={setPayer} /><Money label={lib.profile.gstMode === 'no' ? 'Amount' : 'Amount before GST/HST'} value={amount} blank={null} onChange={setAmount} />{lib.profile.gstMode !== 'no' && <Money label="GST/HST collected" value={gst} onChange={(v) => setGst(v ?? 0)} />}{acts.length > 1 && <Field label="For">{(id) => <select id={id} value={act} onChange={(e) => setAct(e.target.value)}>{acts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>}</Field>}<button className="btn primary">Add income</button>{err && <p className="err wide" role="alert">{err}</p>}</form>
    {list.length > 0 ? <><h2>Total: <Amount v={total} /></h2><ol className="months">{months.map((v, i) => <li key={MONTHS[i]}><span>{MONTHS[i]}</span><Amount v={v} /></li>)}</ol><ul className="list ruled">{list.map((i) => <li key={i.id}><span className="date">{shortDate(i.date)}</span><span className="grow"><b>{i.payer || 'Payment'}</b>{acts.length > 1 && <small>{acts.find((a) => a.id === i.activityId)?.name}</small>}</span><Amount v={i.amount} /><Sure label="Remove" ask="Remove this?" yes="Remove" onYes={() => update((l) => ({ ...l, income: l.income.filter((x) => x.id !== i.id) }))} /></li>)}</ul></> : <p className="blank">No income added for {year} yet.</p>}</>
}
