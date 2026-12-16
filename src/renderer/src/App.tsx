import { useEffect, useState } from 'react'
import type { ConnStatus, InstallResult, UpdateInfo } from '@shared/api'
import { About } from './components/About'
import { LogDrawer } from './components/LogDrawer'
import { StepBar, type Step } from './components/StepBar'
import { fill } from '@shared/i18n'
import { Connect } from './screens/Connect'
import { Finish } from './screens/Finish'
import { Install } from './screens/Install'
import { strings as s } from './strings'

export function App(): React.JSX.Element {
  const [status, setStatus] = useState<ConnStatus>({ state: 'idle' })
  const [step, setStep] = useState<Step>('connect')
  const [results, setResults] = useState<InstallResult[]>([])
  const [busy, setBusy] = useState(false)
  const [about, setAbout] = useState(false)
  const [update, setUpdate] = useState<UpdateInfo | null>(null)
  // One quiet look at launch; only a newer version shows anything.
  useEffect(() => { void window.dropin.checkUpdate().then((u) => { if (u.newer) setUpdate(u) }).catch(() => {}) }, [])

  useEffect(() => { void window.dropin.status().then(setStatus); return window.dropin.onStatus(setStatus) }, [])
  useEffect(() => {
    if (status.state === 'connected' && step === 'connect') setStep('install')
    // A TV that went away sends the person back to Connect, unless an install is still reporting its result.
    if (status.state !== 'connected' && step === 'install' && !busy) setStep('connect')
  }, [status, step, busy])

  return (
    <div className="app">
      <header className="top"><span className="brand">DropIn <b>TV</b></span><StepBar step={step} /><button className="link" onClick={() => setAbout(true)}>{s.about}</button></header>
      {update && <div className="note warn" role="status" style={{ margin: '12px 28px 0' }}>{fill(s.updateBanner, { latest: update.latest ?? '' })} <button className="link" onClick={() => void window.dropin.openLink(update.url)}>{s.updateDownload}</button></div>}
      {about && <About onClose={() => setAbout(false)} />}
      <main className="main">
        {step === 'connect' && <Connect status={status} />}
        {step === 'install' && <Install status={status} onBusy={setBusy} onDone={(r) => { setResults(r); setStep('finish') }} />}
        {step === 'finish' && <Finish results={results} status={status} onAnother={() => setStep(status.state === 'connected' ? 'install' : 'connect')} />}
      </main>
      <LogDrawer />
    </div>
  )
}
