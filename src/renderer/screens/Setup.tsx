import { Archive } from 'lucide-react'
import { useState } from 'react'
import type { Reader } from '../../shared/types'
import { api } from '../api'
import { useApp } from '../store'
import { Choice } from '../ui'
import { KeyForm, READERS } from './Key'
import { ProfileForm, profileProblem } from './Profile'

export function Setup() {
  const { lib, update, settings, setSettings } = useApp(); const [step, setStep] = useState(0), [p, setP] = useState(lib.profile), [err, setErr] = useState(''), [how, setHow] = useState<Reader | ''>('')
  const finish = () => update((l) => ({ ...l, profile: { ...p, setupDone: true } }))
  return <main className="setup"><div className="brand"><Archive size={28} aria-hidden />Shoebox</div>
    {step === 0 && <><h1>Turn a pile of receipts into tax numbers</h1><p className="lead">Add your scans. Shoebox puts each one under the right CRA heading and adds up every month and the whole year. Claude can read them for you, or you can type them in yourself.</p><p>First, two quick questions.</p><button className="btn primary" onClick={() => setStep(1)}>Get started</button></>}
    {step === 1 && <form onSubmit={(e) => { e.preventDefault(); const x = profileProblem(p); setErr(x); if (!x) setStep(2) }}><p className="help">Question 1 of 2</p><h1>About your taxes</h1><ProfileForm p={p} set={(x) => { setP(x); setErr('') }} />{err && <p className="err" role="alert">{err}</p>}<div className="row"><button type="button" className="btn" onClick={() => setStep(0)}>Back</button><button className="btn primary">Continue</button></div></form>}
    {step === 2 && <><p className="help">Question 2 of 2</p><h1>How do you want to enter your receipts?</h1><Choice legend="You can change this later in Settings." value={how} onChange={setHow} options={READERS} />
      {how === 'claude' && (settings.hasKey ? <button className="btn primary" onClick={() => void api.setReader('claude').then((s) => { setSettings(s); finish() })}>Finish</button> : <div className="card"><h2>Connect Claude</h2><p>You need your own key. This takes about five minutes, and you only do it once.</p><KeyForm done={(s) => { setSettings(s); finish() }} /></div>)}
      <div className="row"><button className="btn" onClick={() => setStep(1)}>Back</button>{how && how !== 'claude' && <button className="btn primary" onClick={() => void api.setReader(how).then((s) => { setSettings(s); finish() })}>Finish</button>}</div></>}
  </main>
}
