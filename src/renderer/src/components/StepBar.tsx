import { strings as s } from '../strings'

export type Step = 'connect' | 'install' | 'finish'
const ORDER: { id: Step; label: string }[] = [
  { id: 'connect', label: s.stepConnect },
  { id: 'install', label: s.stepInstall },
  { id: 'finish', label: s.stepFinish }
]

export function StepBar({ step }: { step: Step }): React.JSX.Element {
  const at = ORDER.findIndex((o) => o.id === step)
  return (
    <ol className="steps" aria-label="Steps">
      {ORDER.map((o, i) => (
        <li key={o.id} className={i === at ? 'now' : i < at ? 'done' : ''} aria-current={i === at ? 'step' : undefined}>
          <span className="n">{i < at ? '✓' : i + 1}</span>{o.label}
        </li>
      ))}
    </ol>
  )
}
