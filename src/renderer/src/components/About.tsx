import { useEffect, useState } from 'react'
import { fill } from '@shared/i18n'
import type { UpdateInfo } from '@shared/api'
import { strings as s } from '../strings'

export function About({ onClose }: { onClose: () => void }): React.JSX.Element {
  const [version, setVersion] = useState('')
  const [busy, setBusy] = useState(false)
  const [info, setInfo] = useState<UpdateInfo | null>(null)
  useEffect(() => { void window.dropin.appVersion().then(setVersion) }, [])
  useEffect(() => { const k = (e: KeyboardEvent): void => { if (e.key === 'Escape') onClose() }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [onClose])
  const check = async (): Promise<void> => { setBusy(true); try { setInfo(await window.dropin.checkUpdate()) } finally { setBusy(false) } }
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={s.aboutTitle}>
      <div className="card">
        <h2>{s.aboutTitle}</h2>
        <p className="muted">{fill(s.aboutVersion, { version })}</p>
        <p>{s.aboutText}</p>
        <div className="row wrap">
          <button disabled={busy} onClick={check}>{busy ? s.checkingUpdates : s.checkUpdates}</button>
          {info && info.ok && !info.newer && <span className="badge ok" role="status">✔ {s.upToDate}</span>}
        </div>
        {info?.ok && info.newer && (
          <div className="note warn" role="status">
            <p>{fill(s.updateAvailable, { latest: info.latest ?? '', current: info.current })}</p>
            <button className="primary" onClick={() => void window.dropin.openLink(info.url)}>{s.updateDownload}</button>
          </div>
        )}
        {info && !info.ok && <p className="note err" role="alert">{s.updateFailed}</p>}
        <p className="muted">{s.aboutCredit}</p>
        <div className="row wrap">
          <button className="link" onClick={() => void window.dropin.openLink('https://github.com/zar-iffs/dropin-tv')}>{s.aboutSource}</button>
          <button className="link" onClick={() => void window.dropin.openLink('https://github.com/wingedpanther/cleanmytv')}>{s.aboutCreditLink}</button>
        </div>
        <div className="row space"><span /><button className="primary" autoFocus onClick={onClose}>{s.close}</button></div>
      </div>
    </div>
  )
}
