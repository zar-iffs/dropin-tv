import { createHash } from 'node:crypto'
import { mkdtempSync } from 'node:fs'
import type { Server } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { FEATURED, installFeatured, listFeatured } from '../src/main/featured'
import * as stops from '../src/main/stop'
import * as known from '../src/main/known'
import * as T from '../src/main/tv'
import { makeApk } from './apk-fixture'
import { FakeTv, newTv, startFakeAdbd } from './fake-adbd'

const dir = mkdtempSync(join(tmpdir(), 'dropin-featured-'))
T.init(join(dir, 'adbkey'), () => {})

const API = 'https://api.github.com/repos/zar-iffs/tuckin-tv/releases/latest'
const BASE = 'https://github.com/zar-iffs/tuckin-tv/releases/download/v0.5.3/'
const APK_BYTES = makeApk('my.tuckin.tv', '0.5.3')
const SHA = createHash('sha256').update(APK_BYTES).digest('hex')
const CMD = 'cmd notification allow_listener my.tuckin.tv/my.tuckin.tv.MediaWatcher'

interface Reply { status?: number; headers?: Record<string, string>; body?: Buffer | string }

/** A fetch that answers from a table and never follows redirects (the code asks for redirect: 'manual'). */
function fakeFetch(table: Record<string, Reply | Error>): typeof fetch {
  return (async (input: string | URL | Request) => {
    const url = String(input instanceof Request ? input.url : input)
    const hit = table[url]
    if (!hit) return new Response('not found', { status: 404 })
    if (hit instanceof Error) throw hit
    const body = typeof hit.body === 'string' ? hit.body : hit.body ? new Uint8Array(hit.body) : null
    return new Response(body, { status: hit.status ?? 200, headers: hit.headers })
  }) as typeof fetch
}

function release(assets: string[] = ['TuckInTV-0.5.3.apk', 'SHA256SUMS'], tag = 'v0.5.3'): Reply {
  return { body: JSON.stringify({ tag_name: tag, assets: assets.map((name) => ({ name, browser_download_url: BASE + name })) }) }
}

const goodTable = (): Record<string, Reply> => ({
  [API]: release(),
  [BASE + 'SHA256SUMS']: { body: `${SHA}  TuckInTV-0.5.3.apk\n` },
  [BASE + 'TuckInTV-0.5.3.apk']: { body: APK_BYTES }
})

let tv: FakeTv
let server: Server
let port: number
beforeEach(async () => {
  tv = newTv()
  ;({ server, port } = await startFakeAdbd(tv))
  known.clear()
  expect((await T.connect(`127.0.0.1:${port}`)).state).toBe('connected')
})
afterEach(() => { T.disconnect(); server.close() })

const installed = (): boolean => tv.commands.some((c) => c.startsWith('pm install'))

describe('the featured list', () => {
  it('says which version is the latest release and what the TV has', async () => {
    tv.packages.set('my.tuckin.tv', 'enabled')
    tv.versions = new Map([['my.tuckin.tv', '0.5.2']])
    const list = await listFeatured(fakeFetch(goodTable()))
    expect(list).toEqual([{ id: 'tuckin-tv', name: 'Tuck-In TV', blurb: 'Bedtime lock and a parent PIN for YouTube Shorts.', repo: 'zar-iffs/tuckin-tv', package: 'my.tuckin.tv', latest: '0.5.3', installed: '0.5.2' }])
  })

  it('still lists the app when GitHub cannot be reached', async () => {
    const list = await listFeatured(fakeFetch({ [API]: new Error('offline') }))
    expect(list[0]).toMatchObject({ id: 'tuckin-tv', latest: null, installed: null })
  })

  it('has only the pinned repo', () => {
    expect(FEATURED.map((f) => f.repo)).toEqual(['zar-iffs/tuckin-tv'])
  })
})

describe('review fixes', () => {
  it('recognises the official release from the list alone, before any install', async () => {
    await listFeatured(fakeFetch(goodTable()))
    expect(known.match(SHA)?.appName).toBe('Tuck-In TV')
  })

  it('turns an unexpected failure into one plain sentence, never an exception', async () => {
    const t = goodTable()
    t[API] = { body: 'not json at all' }
    const r = await installFeatured('tuckin-tv', () => {}, fakeFetch(t))
    expect(r).toMatchObject({ ok: false, summary: "Couldn't finish the download. Try again." })
  })

  it('does not install when Stop was pressed during the download', async () => {
    const f = fakeFetch(goodTable())
    const slow: typeof fetch = (async (u: string | URL | Request, i?: RequestInit) => {
      if (String(u).endsWith('.apk')) stops.stop('install')
      return f(u, i)
    }) as typeof fetch
    const r = await installFeatured('tuckin-tv', () => {}, slow)
    expect(r).toMatchObject({ ok: false, summary: 'Stopped. Nothing was installed.' })
    expect(installed()).toBe(false)
  })

  it('refuses a download whose declared size is over the cap', async () => {
    const t = goodTable()
    t[BASE + 'TuckInTV-0.5.3.apk'] = { body: APK_BYTES, headers: { 'content-length': String(65 * 1024 * 1024) } }
    const r = await installFeatured('tuckin-tv', () => {}, fakeFetch(t))
    expect(r.ok).toBe(false)
    expect(r.summary).toBe('The download is bigger than expected.')
  })
})

describe('installing Tuck-In TV from its release', () => {
  it('downloads, checks the checksum, installs, then turns on notification access', async () => {
    const r = await installFeatured('tuckin-tv', () => {}, fakeFetch(goodTable()))
    expect(r).toMatchObject({ ok: true, summary: 'Installed Tuck-In TV 0.5.3.', warnings: [] })
    expect(tv.commands).toContain(CMD)
  })

  it('remembers every checksum in the release so a dropped copy is recognised', async () => {
    await installFeatured('tuckin-tv', () => {}, fakeFetch(goodTable()))
    expect(known.match(SHA)).toEqual({ appName: 'Tuck-In TV', version: '0.5.3', source: 'github.com/zar-iffs/tuckin-tv' })
  })

  it('refuses a download that goes to a host outside GitHub', async () => {
    const t = goodTable()
    t[BASE + 'TuckInTV-0.5.3.apk'] = { status: 302, headers: { location: 'https://example.com/TuckInTV-0.5.3.apk' } }
    const r = await installFeatured('tuckin-tv', () => {}, fakeFetch(t))
    expect(r).toMatchObject({ ok: false, summary: 'The download went somewhere unexpected.' })
    expect(installed()).toBe(false)
  })

  it('follows GitHub to its own file host', async () => {
    const t = goodTable()
    t[BASE + 'TuckInTV-0.5.3.apk'] = { status: 302, headers: { location: 'https://release-assets.githubusercontent.com/x/TuckInTV-0.5.3.apk' } }
    t['https://release-assets.githubusercontent.com/x/TuckInTV-0.5.3.apk'] = { body: APK_BYTES }
    expect((await installFeatured('tuckin-tv', () => {}, fakeFetch(t))).ok).toBe(true)
  })

  it('installs nothing when the file does not match the checksum file', async () => {
    const t = goodTable()
    t[BASE + 'SHA256SUMS'] = { body: `${'0'.repeat(64)}  TuckInTV-0.5.3.apk\n` }
    const r = await installFeatured('tuckin-tv', () => {}, fakeFetch(t))
    expect(r).toMatchObject({ ok: false, summary: "The download doesn't match the official release. Nothing was installed." })
    expect(installed()).toBe(false)
    expect(known.match(SHA)).toBeNull()
  })

  it('refuses a release with no checksum file', async () => {
    const t = goodTable()
    t[API] = release(['TuckInTV-0.5.3.apk'])
    const r = await installFeatured('tuckin-tv', () => {}, fakeFetch(t))
    expect(r).toMatchObject({ ok: false, summary: "This release has no checksum file, so DropIn TV won't install it." })
    expect(installed()).toBe(false)
  })

  it('refuses a file that is a different app, even with a matching checksum', async () => {
    const other = makeApk('com.other.app', '1.0')
    const t = goodTable()
    t[BASE + 'TuckInTV-0.5.3.apk'] = { body: other }
    t[BASE + 'SHA256SUMS'] = { body: `${createHash('sha256').update(other).digest('hex')}  TuckInTV-0.5.3.apk\n` }
    const r = await installFeatured('tuckin-tv', () => {}, fakeFetch(t))
    expect(r.ok).toBe(false)
    expect(r.summary).toBe("This isn't the Tuck-In TV app. Nothing was installed.")
    expect(installed()).toBe(false)
  })

  it('says GitHub could not be reached, and installs nothing', async () => {
    const r = await installFeatured('tuckin-tv', () => {}, fakeFetch({ [API]: new Error('offline') }))
    expect(r).toMatchObject({ ok: false, summary: "Couldn't reach GitHub. Try again." })
    expect(installed()).toBe(false)
  })

  it('stays successful but tells the user what to do by hand when notification access cannot be turned on', async () => {
    tv.sdk = '26'
    const r = await installFeatured('tuckin-tv', () => {}, fakeFetch(goodTable()))
    expect(r.ok).toBe(true)
    expect(r.summary).toBe('Installed Tuck-In TV 0.5.3.')
    expect(r.warnings).toEqual(['Turn it on by hand: Settings > Apps > Special app access > Notification access > Tuck-In TV.'])
  })

  it('does not turn on notification access when the install failed', async () => {
    tv.installResult = 'Failure [INSTALL_FAILED_VERSION_DOWNGRADE]'
    const r = await installFeatured('tuckin-tv', () => {}, fakeFetch(goodTable()))
    expect(r.ok).toBe(false)
    expect(tv.commands).not.toContain(CMD)
  })

  it('knows only its own apps', async () => {
    await expect(installFeatured('nope', () => {}, fakeFetch({}))).rejects.toThrow(/isn't one of the featured apps/)
  })
})
