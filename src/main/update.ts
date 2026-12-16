// "Is there a newer DropIn TV?": one look at this project's latest GitHub release. It never downloads or
// installs anything itself; the person is sent to the releases page.
import type { UpdateInfo } from '@shared/api'

const API = 'https://api.github.com/repos/zar-iffs/dropin-tv/releases/latest'
export const RELEASES_URL = 'https://github.com/zar-iffs/dropin-tv/releases'

const parts = (v: string): number[] | null => (/^\d+(\.\d+)*$/.test(v) ? v.split('.').map(Number) : null)

/** True when `a` is a higher version than `b`, comparing number by number. */
export function isNewer(a: string, b: string): boolean {
  const x = parts(a); const y = parts(b)
  if (!x || !y) return false
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0)
    if (d) return d > 0
  }
  return false
}

export async function checkForUpdate(current: string, fetchImpl: typeof fetch = fetch): Promise<UpdateInfo> {
  try {
    const res = await fetchImpl(API, { headers: { accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(10000) })
    if (!res.ok) throw new Error(String(res.status))
    const latest = String(((await res.json()) as { tag_name?: unknown }).tag_name ?? '').replace(/^v/, '')
    if (!parts(latest)) throw new Error('no version')
    return { ok: true, current, latest, newer: isNewer(latest, current), url: RELEASES_URL }
  } catch {
    return { ok: false, current, latest: null, newer: false, url: RELEASES_URL }
  }
}
