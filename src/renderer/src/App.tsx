import { useEffect, useRef, useState } from 'react'
import type { ConnStatus, InstallResult } from '@shared/api'
import { LogDrawer } from './components/LogDrawer'
import { StepBar, type Step } from './components/StepBar'
import { Connect } from './screens/Connect'
import { Finish } from './screens/Finish'
import { Install } from './screens/Install'

export function App(): React.JSX.Element {
  const [status, setStatus] = useState<ConnStatus>({ state: 'idle' })
  const [step, setStep] = useState<Step>('connect')
  const [results, setResults] = useState<InstallResult[]>([])
  const busy = useRef(false)

  useEffect(() => { void window.dropin.status().then(setStatus); return window.dropin.onStatus(setStatus) }, [])
  useEffect(() => {
    if (status.state === 'connected' && step === 'connect') setStep('install')
    // A TV that went away sends the person back to Connect, unless an install is still reporting its result.
    if (status.state !== 'connected' && step === 'install' && !busy.current) setStep('connect')
  }, [status, step])

  return (
    <div className="app">
      <header className="top"><span className="brand">DropIn <b>TV</b></span><StepBar step={step} /></header>
      <main className="main">
        {step === 'connect' && <Connect status={status} />}
        {step === 'install' && <Install status={status} onBusy={(b) => { busy.current = b }} onDone={(r) => { setResults(r); setStep('finish') }} />}
        {step === 'finish' && <Finish results={results} status={status} onAnother={() => setStep(status.state === 'connected' ? 'install' : 'connect')} />}
      </main>
      <LogDrawer />
    </div>
  )
}
