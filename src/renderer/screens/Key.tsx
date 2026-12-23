import { useState } from 'react'
import type { AppSettings, Reader } from '../../shared/types'
import { api } from '../api'
import { Field, Link } from '../ui'

export function KeyForm({ done }: { done: (s: AppSettings) => void }) {
  const [k, setK] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const go = async () => { if (!k.trim()) return setErr('Paste your key first.'); setBusy(true); setErr(''); try { done(await api.setKey(k)); setK('') } catch (e) { setErr((e as Error).message) } finally { setBusy(false) } }
  return <form className="stack" onSubmit={(e) => { e.preventDefault(); void go() }}><p><b>Did someone give you a key?</b> Paste it in the box. If not, here is how to get one:</p><ol className="how"><li>Go to <Link to="https://platform.claude.com/">platform.claude.com</Link> and make an account.</li><li>Under Billing, add a few dollars. $10 covers several hundred pages.</li><li>Under API keys, press “Create key”. If it asks where your code runs, choose “Somewhere else”. Then copy the key. It is shown only once.</li><li>Paste it in the box.</li></ol>
    <Field label="Your Claude key" error={err} help="It is stored in locked form on this computer.">{(id, d) => <input id={id} aria-describedby={d} type="password" autoComplete="off" placeholder="sk-ant-…" value={k} onChange={(e) => setK(e.target.value)} />}</Field><button className="btn primary" disabled={busy}>{busy ? 'Checking…' : 'Save key'}</button></form>
}
export const READERS: [Reader, string, string][] = [
  ['claude', 'Read with Claude (recommended)', 'Much better with crumpled, faded or handwritten receipts, and it chooses headings by what you bought. Costs about 1 to 2 US cents a page. Pictures of your receipts are sent to Anthropic, the company that makes Claude.'],
  ['manual', 'Manual: I’ll type them in myself', 'Free and private. You see each scan and type in the shop, date, total and heading. Shoebox guesses nothing, and still does all the adding up.'],
  ['offline', 'Let this computer have a try', 'Free and private. This computer fills in what it can. It makes a lot of mistakes, so you check every receipt.'],
]
