// Featured apps: a one-tap install of an app from its maker's GitHub release. Only pinned repos are used, the
// download may only come from GitHub's own hosts, and nothing is installed unless the file's SHA-256 is in the
// release's SHA256SUMS file and the APK is the expected app. Redirect handling adapted from cleanmytv's
// sideload.ts (MIT, Copyright (c) 2026 Vivek).
import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apkInfo } from './apk'
import { t, UiError } from './i18n'
import { inspect, installOne, lostTv } from './install'
import * as known from './known'
import { log } from './log'
import * as stops from './stop'
import * as T from './tv'
import type { FeaturedApp, InstallResult, Progress } from '@shared/api'

const TASK = 'featured'

export interface FeaturedDef {
  id: string
  name: string
  blurb: string
  repo: string
  package: string
  /** The release file that is the app. */
  asset: RegExp
  /** The release file that lists SHA-256 sums. */
  sums: string
  /** TV shell commands to run after a successful install. */
  after: string[]
  afterFailHelp: string
}

export const FEATURED: FeaturedDef[] = [
  {
    id: 'tuckin-tv', name: 'Tuck-In TV', blurb: 'Bedtime lock and a parent PIN for YouTube Shorts.',
    repo: 'zar-iffs/tuckin-tv', package: 'my.tuckin.tv', asset: /^TuckInTV-[\d.]+\.apk$/, sums: 'SHA256SUMS',
    after: ['cmd notification allow_listener my.tuckin.tv/my.tuckin.tv.MediaWatcher'],
    afterFailHelp: 'Turn it on by hand: Settings > Apps > Special app access > Notification access > Tuck-In TV.'
  }
]

/** GitHub sends release downloads on to one of these. */
const GITHUB_HOSTS = new Set(['github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com'])
const APK_MAX = 64 * 1024 * 1024
const SUMS_MAX = 64 * 1024

interface Release { tag: string; assets: { name: string; url: string }[] }

class Unreachable extends Error {}

async function latestRelease(repo: string, fetchImpl: typeof fetch): Promise<Release> {
  let res: Response
  try {
    res = await fetchImpl(`https://api.github.com/repos/${repo}/releases/latest`, { headers: { accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(10000) })
  } catch {
    throw new Unreachable()
  }
  if (!res.ok) throw new Unreachable()
  const j = (await res.json()) as { tag_name?: unknown; assets?: unknown }
  const assets = Array.isArray(j.assets) ? (j.assets as { name?: unknown; browser_download_url?: unknown }[]) : []
  return {
    tag: String(j.tag_name ?? '').replace(/^v/, ''),
    assets: assets.filter((a) => typeof a.name === 'string' && typeof a.browser_download_url === 'string').map((a) => ({ name: a.name as string, url: a.browser_download_url as string }))
  }
}

/** A file from GitHub: redirects are followed by hand, and only to GitHub's own hosts. */
async function download(url: string, max: number, fetchImpl: typeof fetch): Promise<Buffer> {
  let u = new URL(url)
  for (let hop = 0; hop < 5; hop++) {
    if (u.protocol !== 'https:' || !GITHUB_HOSTS.has(u.hostname)) throw new UiError('The download went somewhere unexpected.')
    let res: Response
    try {
      res = await fetchImpl(u, { redirect: 'manual', signal: AbortSignal.timeout(120000) })
    } catch {
      throw new Unreachable()
    }
    const next = res.headers.get('location')
    if (res.status >= 300 && res.status < 400 && next) { u = new URL(next, u); continue }
    if (!res.ok) throw new Unreachable()
    if (Number(res.headers.get('content-length')) > max) throw new UiError('The download is bigger than expected.')
    const data = Buffer.from(await res.arrayBuffer())
    if (data.length > max) throw new UiError('The download is bigger than expected.')
    return data
  }
  throw new UiError('The download went somewhere unexpected.')
}

/** `<64 hex>  <name>` lines of a SHA256SUMS file, by file name. */
function parseSums(text: string): Map<string, string> {
  const out = new Map<string, string>()
  for (const line of text.split(/\r?\n/)) {
    const m = /^([0-9a-fA-F]{64})\s+\*?(\S+)$/.exec(line.trim())
    if (m) out.set(m[2], m[1].toLowerCase())
  }
  return out
}

const def = (id: string): FeaturedDef => {
  const d = FEATURED.find((f) => f.id === id)
  if (!d) throw new UiError("{id} isn't one of the featured apps.", { id })
  return d
}

async function onTv(pkg: string): Promise<string | null> {
  try {
    T.q(pkg)
    const out = await T.sh(TASK, `dumpsys package ${pkg} | grep -m1 versionName`, { quiet: true })
    return /versionName=(\S+)/.exec(out)?.[1] ?? null
  } catch {
    return null
  }
}

/** The featured apps with their newest release and what the TV has. A GitHub failure leaves `latest` null. */
export async function listFeatured(fetchImpl: typeof fetch = fetch): Promise<FeaturedApp[]> {
  return Promise.all(FEATURED.map(async (d) => {
    let latest: string | null = null
    try {
      const rel = await latestRelease(d.repo, fetchImpl)
      latest = rel.tag || null
      // So a file the person downloaded themselves is recognised as the official release when dropped in.
      const sumsAsset = rel.assets.find((a) => a.name === d.sums)
      if (sumsAsset) {
        const sums = parseSums((await download(sumsAsset.url, SUMS_MAX, fetchImpl)).toString('utf8'))
        for (const [file, hash] of sums) if (d.asset.test(file)) known.add(hash, { appName: d.name, version: /(\d+(?:\.\d+)*)\.apk$/.exec(file)?.[1] ?? rel.tag, source: `github.com/${d.repo}` })
      }
    } catch { /* offline: the card still shows */ }
    return { id: d.id, name: d.name, blurb: d.blurb, repo: d.repo, package: d.package, latest, installed: await onTv(d.package) }
  }))
}

export async function installFeatured(id: string, onProgress: (p: Progress) => void, fetchImpl: typeof fetch = fetch): Promise<InstallResult> {
  const d = def(id)
  const fail = (summary: string): InstallResult => ({ file: d.name, ok: false, summary, warnings: [] })
  const dir = mkdtempSync(join(tmpdir(), 'dropin-'))
  stops.begin('install')
  const halt = (): InstallResult | null => (stops.stopped('install') ? fail(t('Stopped. Nothing was installed.')) : null)
  try {
    const rel = await latestRelease(d.repo, fetchImpl)
    const apkAsset = rel.assets.find((a) => d.asset.test(a.name))
    const sumsAsset = rel.assets.find((a) => a.name === d.sums)
    if (!apkAsset) return fail(t("This release doesn't have the app file."))
    if (!sumsAsset) return fail(t("This release has no checksum file, so DropIn TV won't install it."))
    log(TASK, 'cmd', `download ${d.repo} ${rel.tag}`)
    const sums = parseSums((await download(sumsAsset.url, SUMS_MAX, fetchImpl)).toString('utf8'))
    const stoppedA = halt(); if (stoppedA) return stoppedA
    const data = await download(apkAsset.url, APK_MAX, fetchImpl)
    const stoppedB = halt(); if (stoppedB) return stoppedB
    const sha = createHash('sha256').update(data).digest('hex')
    if (sums.get(apkAsset.name) !== sha) return fail(t("The download doesn't match the official release. Nothing was installed."))
    if (apkInfo(data)?.package !== d.package) return fail(t("This isn't the {name} app. Nothing was installed.", { name: d.name }))
    for (const [file, hash] of sums) {
      if (d.asset.test(file)) known.add(hash, { appName: d.name, version: /(\d+(?:\.\d+)*)\.apk$/.exec(file)?.[1] ?? rel.tag, source: `github.com/${d.repo}` })
    }
    const path = join(dir, apkAsset.name)
    writeFileSync(path, data)
    const { files, skipped } = await inspect([path])
    if (!files.length) return fail(skipped[0]?.reason ?? t("This doesn't look like an Android app."))
    const r = await installOne(files[0], onProgress, () => stops.stopped('install'))
    if (!r.ok) return r
    for (const cmd of d.after) {
      try {
        const out = await T.sh(TASK, cmd)
        if (/error|unknown|exception|no shell command|not found|denied/i.test(out)) r.warnings.push(t(d.afterFailHelp))
      } catch {
        r.warnings.push(t(d.afterFailHelp))
      }
    }
    r.warnings = [...new Set(r.warnings)]
    return r
  } catch (e) {
    if (e instanceof Unreachable) return fail(t("Couldn't reach GitHub. Try again."))
    if (e instanceof UiError) return fail(e.message)
    if (lostTv(e)) return fail(t('Lost the TV. Wake it and try again.'))
    log(TASK, 'error', e instanceof Error ? e.message : String(e))
    return fail(t("Couldn't finish the download. Try again."))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
