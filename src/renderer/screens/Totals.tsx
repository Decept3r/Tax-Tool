import { useState } from 'react'
import { claimOf, summarize, type FormSummary, type Line } from '../../shared/calc'
import { money, monthName, MONTHS } from '../../shared/money'
import type { Screen } from '../App'
import { useApp } from '../store'
import { Amount } from '../ui'

const cell = (v: number) => (v ? (v / 100).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '')
export function Totals({ go, showHeading }: { go: (s: Screen) => void; showHeading: (id: string) => void }) {
  const { lib, year } = useApp(); const s = summarize(lib, year); const [tab, setTab] = useState('')
  const f = s.forms.find((x) => x.key === tab) ?? s.forms.find((x) => x.lines.length || x.goods.length) ?? s.forms[0]
  return <><h1>Totals for {year}</h1>
    {s.waiting.count > 0 && <p className="card warn slim"><span><b>{s.waiting.count === 1 ? '1 receipt still needs checking' : `${s.waiting.count} receipts still need checking`}</b>{s.waiting.amount > 0 && <>, worth about {money(s.waiting.amount)}</>}. Not included below.</span><button className="btn" onClick={() => go('receipts')}>Check them</button></p>}
    {s.forms.length > 1 && <div className="tabs" role="tablist">{s.forms.map((x) => <button key={x.key} role="tab" aria-selected={x === f} onClick={() => setTab(x.key)}>{x.title}</button>)}</div>}
    {f && <FormTotals f={f} go={go} showHeading={showHeading} />}</>
}
function FormTotals({ f, go, showHeading }: { f: FormSummary; go: (s: Screen) => void; showHeading: (id: string) => void }) {
  const { lib, year } = useApp()
  const lines = [...f.goods, ...f.lines]; const extra = lines.some((l) => l.months[12])
  const cols = extra ? 13 : 12; const total = f.goodsTotal + f.expenseTotal
  const monthly = Array.from({ length: cols }, (_, i) => lines.reduce((a, l) => a + l.months[i], 0))
  const row = (l: Line) => <tr key={l.id}><th scope="row">{l.id.startsWith('stock') ? l.name : <button className="link" onClick={() => showHeading(l.id)}>{l.name}</button>}<small>{[l.line && `Line ${l.line}`, l.note].filter(Boolean).join('. ')}</small></th>{l.months.slice(0, cols).map((v, i) => <td key={i}>{cell(v)}</td>)}<td className="sum">{cell(l.total) || '0.00'}</td></tr>
  return <section><p className="help">{f.kind === 'personal' ? 'These go on your main tax return (T1).' : `These go on ${f.formName}.`}</p>
    {f.kind !== 'personal' && <dl className="figures"><div><dt>Income</dt><dd><Amount v={f.income} big /></dd></div><div><dt>Expenses</dt><dd><Amount v={total - f.personalPortion} big /></dd></div><div><dt>What’s left</dt><dd><Amount v={f.net} big /></dd></div></dl>}
    {f.kind !== 'personal' && !f.income && <p>You haven’t added any income yet. <button className="link" onClick={() => go('income')}>Add income</button></p>}
    {!lines.length ? <p className="blank">Nothing here for {year} yet. Totals appear as receipts are sorted.</p>
      : <div className="ledger" tabIndex={0} role="region" aria-label={`${f.title} by month`}><table><thead><tr><th scope="col">Heading</th>{MONTHS.map((m, i) => <th scope="col" key={m} abbr={monthName(i)}>{m}</th>)}{extra && <th scope="col">Early {year + 1}</th>}<th scope="col" className="sum">Year</th></tr></thead><tbody>{lines.map(row)}</tbody><tfoot><tr><th scope="row">Total</th>{monthly.map((v, i) => <td key={i}>{cell(v)}</td>)}<td className="sum">{cell(total) || '0.00'}</td></tr></tfoot></table></div>}
    {lines.length > 0 && <p className="help">Click a heading to see its receipts.</p>}
    {f.personalPortion > 0 && <p>The personal share, {money(f.personalPortion)}, goes on line 9949 and comes off the total.</p>}
    {f.itc > 0 && <p>GST/HST you may be able to claim back on your GST/HST return: <b>{money(f.itc)}</b>{f.qst > 0 && <>, and QST: <b>{money(f.qst)}</b></>}. Check the rules for car and home costs first.</p>}
    {f.capital.length > 0 && <><h2>Big purchases that last</h2><p>These are usually claimed over several years. Some bought in 2026 may be claimed in full the first year. Enter them in the “capital cost allowance” (CCA) section of your tax software. It asks for the date, the cost and what the item is.</p><ul className="list ruled">{f.capital.map((r) => <li key={r.id}><span className="date">{r.date}</span><span className="grow"><b>{r.vendor}</b><small>{r.description}{r.sharePct < 100 && ` (${r.sharePct}% work use)`}</small></span><Amount v={claimOf(r, lib.profile).claim} /></li>)}</ul></>}
  </section>
}
