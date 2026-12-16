// "Is debugging off?": after the app lets go of the TV, the port it used either still answers or doesn't.
import { knock, type Knock } from './scan'
import * as T from './tv'

export interface DebugCheck {
  off: boolean
  /** One line for the user. */
  summary: string
}

export async function checkDebugOff(knockAt: (host: string, port: number, ms: number) => Promise<Knock> = knock): Promise<DebugCheck> {
  const typed = T.getStatus().host
  if (!typed) return { off: false, summary: "Not sure: connect to the TV first, then check." }
  const host = typed.replace(/:\d+$/, '')
  const port = Number(/:(\d+)$/.exec(typed)?.[1] ?? 5555)
  T.disconnect()
  const open = await knockAt(host, port, 2500)
  if (open === 'open') return { off: false, summary: 'Debugging is still on. Switch it off in the TV settings.' }
  if (open === 'refused') return { off: true, summary: 'Debugging is off.' }
  return { off: false, summary: "The TV didn't answer, so it can't be checked. Wake it up and try again." }
}
