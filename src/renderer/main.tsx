import '@fontsource-variable/figtree'
import './styles.css'
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { api } from './api'
import { App } from './App'
import { Provider } from './store'

function Root() {
  const [first, setFirst] = useState<Awaited<ReturnType<typeof api.load>> | null>(null), [err, setErr] = useState('')
  useEffect(() => { api.load().then(setFirst, (e: Error) => setErr(e.message)) }, [])
  if (err) return <main className="fatal"><h1>Shoebox couldn’t open</h1><p style={{ whiteSpace: 'pre-wrap' }}>{err}</p></main>
  return first ? <Provider first={first}><App /></Provider> : null
}
createRoot(document.getElementById('root')!).render(<StrictMode><Root /></StrictMode>)
