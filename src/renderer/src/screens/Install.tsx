import { useCallback, useEffect, useRef, useState } from 'react'
import { fill } from '@shared/i18n'
import type { AppFile, ConnStatus, FeaturedApp, InstallResult, Skipped } from '@shared/api'
import { featuredIconById, featuredIconByPackage } from '../featuredIcons'
import { strings as s } from '../strings'

const mb = (n: number): string => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(n > 10 * 1024 * 1024 ? 0 : 1)} MB`)

interface Props { status: ConnStatus; onDone: (r: InstallResult[]) => void; onBusy: (b: boolean) => void }

export function Install({ status, onDone, onBusy }: Props): React.JSX.Element {
  const [featured, setFeatured] = useState<FeaturedApp[] | null>(null)
  const [files, setFiles] = useState<AppFile[]>([])
  const [skipped, setSkipped] = useState<Skipped[]>([])
  const [over, setOver] = useState(false)
  const [busy, setBusy] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [label, setLabel] = useState('')
  const [pct, setPct] = useState(0)
  const running = useRef(false)

  const loadFeatured = useCallback(async () => { setFeatured(null); setFeatured(await window.dropin.listFeatured()) }, [])
  useEffect(() => { void loadFeatured() }, [loadFeatured])
  // Look again whenever the window comes back into view, so a release published meanwhile is picked up without a restart.
  useEffect(() => {
    const again = (): void => { if (!running.current) void window.dropin.listFeatured().then(setFeatured).catch(() => {}) }
    window.addEventListener('focus', again)
    return () => window.removeEventListener('focus', again)
  }, [])
  useEffect(() => window.dropin.onProgress((p) => {
    if (p.tool !== 'install' || !('file' in p)) return
    setLabel(fill(s.sending, { file: p.file })); setPct(p.total ? Math.min(100, Math.round((p.sent / p.total) * 100)) : 0)
  }), [])

  const add = async (paths: string[]): Promise<void> => {
    const clean = paths.filter(Boolean)
    if (!clean.length) return
    const r = await window.dropin.inspect(clean)
    setFiles((cur) => [...cur, ...r.files.filter((f) => !cur.some((c) => c.sha256 === f.sha256))])
    setSkipped((cur) => [...cur, ...r.skipped])
  }
  const run = async (job: () => Promise<InstallResult[]>): Promise<void> => {
    if (running.current) return
    running.current = true; setBusy(true); onBusy(true); setStopping(false); setPct(0); setLabel(s.readingFiles)
    try { onDone(await job()) } catch { onDone([{ file: '', ok: false, summary: s.installFailed, warnings: [] }]) } finally { running.current = false; setBusy(false); onBusy(false) }
  }

  const name = status.probe?.model || status.host || ''
  return (
    <div className="page">
      <div className="row space wrap"><h1>{s.installTitle}</h1><div className="row"><span className="badge ok">{fill(s.connectedBadge, { name })}</span><button className="link" disabled={busy} onClick={() => void window.dropin.disconnect()}>{s.disconnect}</button></div></div>

      {(featured === null || featured.length > 0) && (
        <section className="card" aria-label={s.featuredTitle}>
          <h2>{s.featuredTitle}</h2>
          {featured === null && <p className="muted" role="status">{s.checkingGithub}</p>}
          {featured?.map((f) => {
            const same = f.installed !== null && f.installed === f.latest
            const text = f.installed === null ? s.featuredInstall : same ? s.featuredAgain : s.featuredUpdate
            return (
              <div className="row wrap" key={f.id}>
                <img className="icon" src={featuredIconById[f.id]} alt="" width={56} height={56} />
                <div className="grow">
                  <div className="row"><h3>{f.name}</h3><span className="badge feat">★ {s.featuredBadge}</span></div><p>{f.blurb}</p>
                  <p className="muted">{f.installed ? fill(s.versionOnTv, { version: f.installed }) : s.versionNotOnTv}{f.latest ? ` · ${fill(s.versionLatest, { version: f.latest })}` : ''}</p>
                  <p className="muted">{s.featuredFrom}</p>
                  {f.latest === null && <p className="warn" role="alert">{s.githubDown} <button className="link" onClick={loadFeatured}>{s.tryAgain}</button></p>}
                </div>
                <button className="primary" disabled={busy || f.latest === null} onClick={() => run(async () => [await window.dropin.installFeatured(f.id)])}>{fill(text, { name: f.name })}</button>
              </div>
            )
          })}
        </section>
      )}

      <section
        className={`drop${over ? ' over' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setOver(!busy) }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (!busy) void add([...e.dataTransfer.files].map((f) => window.dropin.pathOf(f))) }}
      >
        <span className="big">{over ? s.dropOver : s.dropTitle}</span>
        <p className="muted">{s.dropHint}</p>
        <button disabled={busy} onClick={async () => add(await window.dropin.pickApks())}>{s.chooseFiles}</button>
      </section>

      {files.map((f) => (
        <section className="card" key={f.sha256}>
          <div className="row wrap space">
            {(f.icon ?? featuredIconByPackage[f.package]) ? <img className="icon" src={(f.icon ?? featuredIconByPackage[f.package])!} alt="" width={56} height={56} /> : <span className="icon tile" aria-hidden="true">{(f.known?.appName ?? f.package).charAt(0).toUpperCase()}</span>}
            <div className="grow">
              <h3>{f.known?.appName ?? f.package}{f.versionName ? ` ${f.versionName}` : ''}</h3>
              <p className="muted">{f.file} · {mb(f.size)}</p>
              <p className="hash" title={f.sha256}>{s.hashLabel}: {f.sha256.slice(0, 12)}</p>
            </div>
            <button className="link" disabled={busy} onClick={() => setFiles(files.filter((x) => x !== f))}>{s.remove}</button>
          </div>
          {f.known ? <p className="badge ok" style={{ alignSelf: 'flex-start' }}>✔ {fill(s.matchOfficial, { name: f.known.appName })}</p>
            : <p className="note warn">⚠ {s.notKnown}</p>}
          <p className="muted">{f.installed === null ? s.newOnTv : f.installed === f.versionName ? s.sameVersion : fill(s.updateFrom, { from: f.installed, to: f.versionName ?? '?' })}</p>
        </section>
      ))}

      {skipped.length > 0 && (
        <section className="card"><h3>{s.skippedTitle}</h3>
          <ul className="plain">{skipped.map((k, i) => <li key={i}><b>{k.file}</b>: {k.reason}</li>)}</ul>
        </section>
      )}

      {busy && (
        <section className="card" role="status">
          <p>{label}</p><div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={label}><div style={{ width: `${pct}%` }} /></div>
          <div><button disabled={stopping} onClick={() => { setStopping(true); void window.dropin.stopInstall() }}>{stopping ? s.stopping : s.stop}</button></div>
        </section>
      )}

      {files.length > 0 && !busy && (
        <div className="row">
          <button className="primary" onClick={() => run(async () => { const r = await window.dropin.install(files.map((f) => f.path)); setFiles([]); setSkipped([]); return r })}>{s.installOnTv}</button>
          <button onClick={() => { setFiles([]); setSkipped([]) }}>{s.clearAll}</button>
        </div>
      )}
      <p className="muted">{s.safetyNote}</p>
    </div>
  )
}
