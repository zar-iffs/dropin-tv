import { useState } from 'react'
import type { ConnStatus, InstallResult } from '@shared/api'
import { strings as s } from '../strings'

interface Props { results: InstallResult[]; status: ConnStatus; onAnother: () => void }

export function Finish({ results, status, onAnother }: Props): React.JSX.Element {
  const [how, setHow] = useState(false)
  const [checking, setChecking] = useState(false)
  const [check, setCheck] = useState<{ off: boolean; summary: string } | null>(null)
  const connected = status.state === 'connected'
  return (
    <div className="page">
      <h1 tabIndex={-1} ref={(el) => el?.focus()}>{results.length ? s.finishTitle : s.finishNone}</h1>
      {results.map((r, i) => (
        <section className={`note ${r.ok ? 'ok' : 'err'}`} key={i} role="status">
          <p><b className={r.ok ? 'ok' : 'err'}>{r.ok ? `✔ ${s.resultOk}` : `✖ ${s.resultFail}`}</b> · {r.summary}</p>
          {r.warnings.map((w, j) => <p className="warn" key={j}>⚠ {w}</p>)}
        </section>
      ))}
      {!connected && !check && <p className="note warn" role="alert">{s.lostTv}</p>}
      <div><button className="primary" onClick={onAnother}>{s.installAnother}</button></div>

      <section className="card">
        <h2>{s.debugOffTitle}</h2><p>{s.debugOffText}</p>
        {how && <ol className="plain"><li>{s.debugOffHow1}</li><li>{s.debugOffHow2}</li><li>{s.debugOffHow3}</li></ol>}
        <div className="row wrap">
          <button onClick={() => setHow(!how)} aria-expanded={how}>{how ? s.hideHow : s.showHow}</button>
          <button disabled={checking} onClick={async () => { setChecking(true); setCheck(await window.dropin.checkDebugOff()); setChecking(false) }}>{checking ? s.checking : s.check}</button>
          {check && <span className={`badge ${check.off ? 'ok' : 'warn'}`} role="status">{check.off ? `✔ ${s.checkOff}` : `⚠ ${s.checkOn}`}</span>}
        </div>
        {check && !check.off && <p className="muted">{check.summary}</p>}
      </section>
    </div>
  )
}
