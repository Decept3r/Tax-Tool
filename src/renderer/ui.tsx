import { useEffect, useId, useState, type ReactNode } from 'react'
import { money, parseMoney, plain } from '../shared/money'
import { api } from './api'

export function Field({ label, help, error, children }: { label: string; help?: ReactNode; error?: string; children: (id: string, describedBy?: string) => ReactNode }) {
  const id = useId(); const d = help || error ? `${id}-d` : undefined
  return <div className="field"><label htmlFor={id}>{label}</label>{children(id, d)}{(error || help) && <p id={d} className={error ? 'err' : 'help'}>{error || help}</p>}</div>
}
export function Text({ label, value, onChange, help, placeholder, type = 'text', onBlur }: { onBlur?: () => void; label: string; value: string; onChange: (v: string) => void; help?: ReactNode; placeholder?: string; type?: string }) {
  return <Field label={label} help={help}>{(id, d) => <input id={id} aria-describedby={d} type={type} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} />}</Field>
}
/** Money box. Keeps what was typed until it makes sense, and says so when it doesn't. */
export function Money({ label, value, onChange, help, blank = 0 }: { label: string; value: number | null; onChange: (c: number | null) => void; help?: ReactNode; blank?: number | null }) {
  const show = (v: number | null) => (v === null || (v === 0 && blank === 0) ? '' : plain(v))
  const [t, setT] = useState(show(value)); const [bad, setBad] = useState(false)
  useEffect(() => { if (parseMoney(t) !== value && !(t.trim() === '' && value === blank)) { setT(show(value)); setBad(false) } }, [value])
  return <Field label={label} help={help} error={bad ? 'Type an amount like 45.20' : undefined}>{(id, d) => <div className="money"><span aria-hidden>$</span><input id={id} aria-describedby={d} aria-invalid={bad} inputMode="decimal" value={t}
    onChange={(e) => { setT(e.target.value); const p = parseMoney(e.target.value); if (e.target.value.trim() === '') { onChange(blank); setBad(false) } else if (p !== null) { onChange(p); setBad(false) } }}
    onBlur={() => { const p = parseMoney(t); if (t.trim() && p === null) { setBad(true); onChange(blank) } else if (p !== null) setT(show(p)) }} /></div>}</Field>
}
/** "12,5" is twelve and a half. "12,500" is twelve thousand five hundred. */
export const toNumber = (s: string) => parseFloat(/^\d+,\d{1,2}$/.test(s) ? s.replace(',', '.') : s.replace(/,/g, '')) || 0
export function Num({ label, value, onChange, help, suffix, max }: { label: string; value: number; onChange: (n: number) => void; help?: ReactNode; suffix?: string; max?: number }) {
  const [t, setT] = useState(value ? String(value) : '')
  useEffect(() => { if (Math.min(max ?? Infinity, toNumber(t)) !== value) setT(value ? String(value) : '') }, [value])
  return <Field label={label} help={help}>{(id, d) => <div className="money after"><input id={id} aria-describedby={d} inputMode="decimal" value={t} onChange={(e) => { const s = e.target.value.replace(/[^\d.,]/g, ''); setT(s); const n = toNumber(s); onChange(max ? Math.min(max, n) : n) }} onBlur={() => setT(value ? String(value) : '')} />{suffix && <span aria-hidden>{suffix}</span>}</div>}</Field>
}
export function Choice<T extends string>({ legend, value, options, onChange }: { legend: string; value: T | ''; options: [T, string, string?][]; onChange: (v: T) => void }) {
  const n = useId()
  return <fieldset className="choice"><legend>{legend}</legend>{options.map(([v, l, d]) => <label key={v} className={v === value ? 'on' : ''}><input type="radio" name={n} checked={v === value} onChange={() => onChange(v)} /><span><b>{l}</b>{d && <small>{d}</small>}</span></label>)}</fieldset>
}
export const Amount = ({ v, big }: { v: number; big?: boolean }) => <span className={`num${big ? ' big' : ''}`}>{money(v)}</span>
export const Link = ({ to, children }: { to: string; children: ReactNode }) => <button type="button" className="link" onClick={() => void api.link(to)}>{children}</button>
export function Sure({ label, ask, yes, onYes, className = 'btn quiet' }: { label: ReactNode; ask: string; yes: string; onYes: () => void; className?: string }) {
  const [on, set] = useState(false)
  return on ? <span className="sure" role="group"><span>{ask}</span><button type="button" className="btn danger" autoFocus onClick={() => { set(false); onYes() }}>{yes}</button><button type="button" className="btn" onClick={() => set(false)}>Keep it</button></span> : <button type="button" className={className} onClick={() => set(true)}>{label}</button>
}
