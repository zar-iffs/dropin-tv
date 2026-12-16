// Official releases the app knows by SHA-256, so a dropped file can say "this matches the official release".
// Entries come from the checksum files of releases fetched from the pinned GitHub repos (featured.ts).
import type { KnownMatch } from '@shared/api'

const releases = new Map<string, KnownMatch>()

export function add(sha256: string, m: KnownMatch): void {
  releases.set(sha256.toLowerCase(), m)
}

export function match(sha256: string): KnownMatch | null {
  return releases.get(sha256.toLowerCase()) ?? null
}

export function clear(): void {
  releases.clear()
}
