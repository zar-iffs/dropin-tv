import { useEffect } from 'react'
import { strings as s } from '../strings'

export function Guide({ onClose }: { onClose: () => void }): React.JSX.Element {
  useEffect(() => { const k = (e: KeyboardEvent): void => { if (e.key === 'Escape') onClose() }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [onClose])
  const items = [[s.guide1Title, s.guide1Text], [s.guide2Title, s.guide2Text], [s.guide3Title, s.guide3Text], [s.guide4Title, s.guide4Text]]
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={s.guideTitle}>
      <div className="card">
        <h2>{s.guideTitle}</h2>
        <div className="guide">
          {items.map(([title, text], i) => (
            <div className="g" key={title}><span className="n">{i + 1}</span><h3>{title}</h3><p className="muted">{text}</p></div>
          ))}
        </div>
        <div className="row space"><span /><button className="primary" autoFocus onClick={onClose}>{s.close}</button></div>
      </div>
    </div>
  )
}
