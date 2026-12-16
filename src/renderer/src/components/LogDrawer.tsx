import { useEffect, useRef, useState } from 'react'
import { strings as s } from '../strings'

export function LogDrawer(): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [lines, setLines] = useState<string[]>([])
  const end = useRef<HTMLPreElement>(null)
  useEffect(() => window.dropin.onLog((l) => setLines((a) => [...a.slice(-400), `${l.level === 'cmd' ? '$ ' : ''}${l.text}`])), [])
  useEffect(() => { if (open && end.current) end.current.scrollTop = end.current.scrollHeight }, [open, lines])
  return (
    <div className="drawer">
      <div className="bar2">
        <button className="link" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? s.detailsClose : s.detailsOpen}</button>
        {open && <button className="link" onClick={async () => window.dropin.copyText(await window.dropin.sessionLog())}>{s.detailsCopy}</button>}
      </div>
      {open && <pre ref={end}>{lines.length ? lines.join('\n') : s.detailsEmpty}</pre>}
    </div>
  )
}
