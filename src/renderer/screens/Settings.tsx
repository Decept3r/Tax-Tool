import { useEffect, useState } from 'react'
import { api } from '../api'
import { useApp } from '../store'
import { Choice, Sure } from '../ui'
import { KeyForm, READERS } from './Key'
import { ProfileForm, profileProblem } from './Profile'

export function SettingsScreen() {
  const { lib, update, settings, setSettings, say, reload, reading } = useApp(); const [p, setP] = useState(lib.profile), [err, setErr] = useState(''), [wantKey, setWantKey] = useState(false), [busy, setBusy] = useState(false)
  useEffect(() => { setP(lib.profile) }, [lib.profile])
  const changed = JSON.stringify(p) !== JSON.stringify(lib.profile); const fail = (e: Error) => say({ text: e.message, tone: 'bad' })
  return <><h1>Settings</h1>
    <form className="card" onSubmit={(e) => { e.preventDefault(); const x = profileProblem(p); setErr(x); if (!x) { update((l) => ({ ...l, profile: p })); say({ text: 'Saved.', tone: 'good' }) } }}><h2>About your taxes</h2><ProfileForm p={p} set={(x) => { setP(x); setErr('') }} />{err && <p className="err" role="alert">{err}</p>}<button className="btn primary" disabled={!changed}>Save changes</button></form>
    <section className="card"><h2>Entering your receipts</h2><Choice legend="How do you want to enter your receipts?" value={settings.reader} options={READERS} onChange={(v) => { if (v === 'claude' && !settings.hasKey) setWantKey(true); else { setWantKey(false); void api.setReader(v).then(setSettings, fail) } }} />
      {settings.hasKey ? <p>Your Claude key is saved. You have used about US${lib.spentUsd.toFixed(2)} so far. <Sure label="Remove key" ask="Remove your key?" yes="Remove" onYes={() => void api.clearKey().then(setSettings, fail)} /></p> : wantKey && <KeyForm done={(s) => { setSettings(s); setWantKey(false); say({ text: 'Claude is ready. New scans will use it.', tone: 'good' }) }} />}</section>
    <section className="card"><h2>Backup</h2><p>Everything is kept on this computer in one folder: <b>{settings.folder}</b></p><p>Make a backup on a USB stick now and then, and always after you file.</p><div className="row wrap"><button className="btn primary" disabled={busy || reading.active} onClick={() => { setBusy(true); api.save(lib).then(api.backup).then((x) => { if (x) say({ text: 'Backup saved and checked.', tone: 'good', path: x }) }, fail).finally(() => setBusy(false)) }}>{busy ? 'Working…' : 'Make a backup'}</button><button className="btn" onClick={() => void api.openFolder()}>Open the folder</button>{!reading.active && !busy && <Sure className="btn" label="Restore a backup" ask="This replaces what you see now. The current version is kept in a separate folder." yes="Choose backup" onYes={() => { setBusy(true); api.save(lib).then(api.restore).then(async (x) => { if (x) { await reload(); say({ text: 'Backup restored.', tone: 'good' }) } }, fail).finally(() => setBusy(false)) }} />}</div>{reading.active && <p className="help">You can do this once your scans have been read.</p>}</section>
    <p className="help">Shoebox {settings.version}. Headings match the CRA’s 2025 forms, the newest available in December 2026. Shoebox is not made by the CRA and does not give tax advice.</p></>
}
