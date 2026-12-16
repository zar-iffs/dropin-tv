import { useCallback, useEffect, useState } from 'react'
import { fill } from '@shared/i18n'
import type { ConnStatus, FoundTv } from '@shared/api'
import { Guide } from '../components/Guide'
import { strings as s } from '../strings'

interface PairFor { host: string; pairPort?: number; connectPort?: number }

export function Connect({ status }: { status: ConnStatus }): React.JSX.Element {
  const [tvs, setTvs] = useState<FoundTv[] | null>(null)
  const [guide, setGuide] = useState(false)
  const [manual, setManual] = useState(false)
  const [address, setAddress] = useState('')
  const [pairFor, setPairFor] = useState<PairFor | null>(null)
  const [code, setCode] = useState('')
  const [pairPort, setPairPort] = useState('')
  const [connectPort, setConnectPort] = useState('')
  const [pairing, setPairing] = useState(false)
  const [problem, setProblem] = useState('')

  const look = useCallback(async () => { setTvs(null); setTvs(await window.dropin.findTvs()) }, [])
  useEffect(() => { void look() }, [look])

  const connect = async (host: string): Promise<void> => {
    setProblem('')
    const r = await window.dropin.connect(host)
    if (r.needsPairing || r.offerPairing) setPairFor({ host })
  }
  const choose = (t: FoundTv): void => {
    if (t.ready) void connect(t.host)
    else { setPairFor({ host: t.host, pairPort: t.pairPort, connectPort: t.connectPort }); setPairPort(t.pairPort ? String(t.pairPort) : ''); setConnectPort(t.connectPort ? String(t.connectPort) : '') }
  }
  const doPair = async (): Promise<void> => {
    if (!pairFor) return
    setPairing(true); setProblem('')
    let r: { ok: boolean; summary: string }
    try { r = await window.dropin.pair(pairFor.host, Number(pairPort), code, Number(connectPort)) } catch { r = { ok: false, summary: s.pairFailed } } finally { setPairing(false) }
    if (!r.ok) { setProblem(r.summary); return }
    setPairFor(null); setCode('')
    await connect(pairFor.host)
  }
  const reset = async (): Promise<void> => { await window.dropin.disconnect(); setPairFor(null); setProblem('') }

  const waiting = status.state === 'waiting-auth'
  const busy = status.state === 'connecting'

  return (
    <div className="page">
      <h1>{s.connectTitle}</h1>
      <section className="card">
        <h2>{s.onYourTv}</h2>
        <ol className="plain"><li>{s.tvStep1}</li><li>{s.tvStep2}</li><li>{s.tvStep3}</li></ol>
        <div><button onClick={() => setGuide(true)}>{s.showPictures}</button></div>
      </section>
      {guide && <Guide onClose={() => setGuide(false)} />}

      {waiting && (
        <section className="card" role="status" style={{ borderColor: 'var(--amber)' }}>
          <h2>{s.waitingTitle}</h2><p>{s.waitingText}</p>
          <div><button onClick={reset}>{s.cancel}</button></div>
        </section>
      )}
      {busy && <p role="status" className="muted">{s.connecting}</p>}
      {status.state === 'error' && (
        <section className="note err" role="alert">
          <p>{status.error}</p>
          <button className="link" onClick={reset}>{s.tryAgain}</button>
        </section>
      )}

      {pairFor && (
        <section className="card">
          <h2>{s.pairTitle}</h2><p>{s.pairText}</p>
          <label>{s.pairCodeLabel}
            <input className="code" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
          </label>
          {(!pairFor.pairPort || !pairFor.connectPort) && (
            <div className="row wrap">
              <label className="grow">{s.pairPortLabel}<input inputMode="numeric" value={pairPort} onChange={(e) => setPairPort(e.target.value.replace(/\D/g, ''))} /></label>
              <label className="grow">{s.connectPortLabel}<input inputMode="numeric" value={connectPort} onChange={(e) => setConnectPort(e.target.value.replace(/\D/g, ''))} /></label>
            </div>
          )}
          {problem && <p className="note err" role="alert">{problem}</p>}
          <div className="row">
            <button className="primary" disabled={pairing || code.length !== 6 || !pairPort || !connectPort} onClick={doPair}>{pairing ? s.pairing : s.pairButton}</button>
            <button onClick={() => { setPairFor(null); setProblem('') }}>{s.cancel}</button>
          </div>
        </section>
      )}

      {!pairFor && !waiting && (
        <section className="card">
          <div className="row space"><h2>{s.tvsFound}</h2><button onClick={look} disabled={tvs === null}>{s.lookAgain}</button></div>
          {tvs === null && <p className="muted" role="status">{s.lookingForTvs}</p>}
          {tvs?.length === 0 && <p className="muted">{s.noTvsFound}</p>}
          {tvs?.map((t) => (
            <div className="row card" key={t.host} style={{ background: 'var(--card2)' }}>
              <div className="grow"><h3>{t.name || t.host}</h3><p className="muted">{t.host}</p></div>
              <button className="primary" disabled={busy} onClick={() => choose(t)}>{s.connectButton}</button>
            </div>
          ))}
          {!manual ? <div><button className="link" onClick={() => setManual(true)}>{s.typeAddress}</button></div> : (
            <form className="row wrap" onSubmit={(e) => { e.preventDefault(); if (address.trim()) void connect(address.trim()) }}>
              <label className="grow">{s.addressLabel}<input value={address} onChange={(e) => setAddress(e.target.value)} autoFocus /></label>
              <button className="primary" type="submit" disabled={busy || !address.trim()} style={{ alignSelf: 'flex-end' }}>{s.connectButton}</button>
            </form>
          )}
        </section>
      )}
      <p className="muted">{fill(s.safetyNote, {})}</p>
    </div>
  )
}
