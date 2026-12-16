import { mkdtempSync, truncateSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import type { Server } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { inspect, installOne } from '../src/main/install'
import * as known from '../src/main/known'
import * as T from '../src/main/tv'
import { makeApk } from './apk-fixture'
import { FakeTv, newTv, startFakeAdbd } from './fake-adbd'

const dir = mkdtempSync(join(tmpdir(), 'dropin-install-'))
T.init(join(dir, 'adbkey'), () => {})

let tv: FakeTv
let server: Server
let port: number

async function connect(): Promise<void> {
  const s = await T.connect(`127.0.0.1:${port}`)
  expect(s.state).toBe('connected')
}

function apk(name: string, pkg: string, version: string): string {
  const p = join(dir, name)
  writeFileSync(p, makeApk(pkg, version))
  return p
}

beforeEach(async () => {
  tv = newTv()
  ;({ server, port } = await startFakeAdbd(tv))
  known.clear()
  await connect()
})
afterEach(() => { T.disconnect(); server.close() })

describe('looking at dropped files', () => {
  it('reads package, version and SHA-256, and says the TV does not have the app', async () => {
    const p = apk('a.apk', 'com.example.app', '1.2.3')
    const { files, skipped } = await inspect([p])
    expect(skipped).toEqual([])
    expect(files).toHaveLength(1)
    const f = files[0]
    expect(f).toMatchObject({ file: 'a.apk', package: 'com.example.app', versionName: '1.2.3', installed: null, known: null })
    expect(f.sha256).toMatch(/^[0-9a-f]{64}$/)
    expect(f.sha256).toBe(createHash('sha256').update(makeApk('com.example.app', '1.2.3')).digest('hex'))
  })

  it('shows the version the TV already has', async () => {
    tv.packages.set('com.example.app', 'enabled')
    tv.versions = new Map([['com.example.app', '1.0.9']])
    const { files } = await inspect([apk('a.apk', 'com.example.app', '1.2.3')])
    expect(files[0].installed).toBe('1.0.9')
  })

  it('recognises a file whose SHA-256 is a known official release', async () => {
    const p = apk('t.apk', 'my.tuckin.tv', '0.5.3')
    const sha = createHash('sha256').update(makeApk('my.tuckin.tv', '0.5.3')).digest('hex')
    known.add(sha, { appName: 'Tuck-In TV', version: '0.5.3', source: 'github.com/zar-iffs/tuckin-tv' })
    const { files } = await inspect([p])
    expect(files[0].known).toEqual({ appName: 'Tuck-In TV', version: '0.5.3', source: 'github.com/zar-iffs/tuckin-tv' })
  })

  it('lists files it cannot install with the reason, and still reads the good ones (bundle, wrong type, too big, not an app)', async () => {
    const good = apk('good.apk', 'com.example.good', '1.0')
    const bundle = join(dir, 'x.xapk'); writeFileSync(bundle, 'zip')
    const text = join(dir, 'notes.txt'); writeFileSync(text, 'hello')
    const big = join(dir, 'big.apk'); writeFileSync(big, ''); truncateSync(big, Math.round(1.1 * 1024 ** 3))
    const junk = join(dir, 'junk.apk'); writeFileSync(junk, 'this is not a zip')
    const { files, skipped } = await inspect([bundle, text, good, big, junk])
    expect(files.map((f) => f.file)).toEqual(['good.apk'])
    expect(skipped).toEqual([
      { file: 'x.xapk', reason: 'This is an app bundle (.xapk). DropIn TV installs single .apk files.' },
      { file: 'notes.txt', reason: "This isn't an app file (.apk)." },
      { file: 'big.apk', reason: 'This file is over 1 GB.' },
      { file: 'junk.apk', reason: "This doesn't look like an Android app." }
    ])
  })
})

describe('installing', () => {
  async function one(p: string) {
    const { files } = await inspect([p])
    return installOne(files[0], () => {}, () => false)
  }

  it('says what was installed and cleans up the upload', async () => {
    const seen: number[] = []
    const { files } = await inspect([apk('a.apk', 'com.example.app', '1.2.3')])
    const r = await installOne(files[0], (p) => seen.push(p.sent), () => false)
    expect(r).toMatchObject({ file: 'a.apk', ok: true, summary: 'Installed com.example.app 1.2.3.', warnings: [] })
    expect(seen.length).toBeGreaterThan(0)
    expect([...tv.files.keys()].filter((k) => k.includes('dropin'))).toEqual([])
  })

  it('names a known release by its app name', async () => {
    const p = apk('t.apk', 'my.tuckin.tv', '0.5.3')
    known.add(createHash('sha256').update(makeApk('my.tuckin.tv', '0.5.3')).digest('hex'), { appName: 'Tuck-In TV', version: '0.5.3', source: 'github.com/zar-iffs/tuckin-tv' })
    expect((await one(p)).summary).toBe('Installed Tuck-In TV 0.5.3.')
  })

  it('explains an app already on the TV signed by someone else, with no raw error code', async () => {
    tv.installResult = 'Failure [INSTALL_FAILED_UPDATE_INCOMPATIBLE: Package com.example.app signatures do not match]'
    const r = await one(apk('a.apk', 'com.example.app', '1.2.3'))
    expect(r.ok).toBe(false)
    expect(r.summary).toBe("The TV didn't install com.example.app 1.2.3.")
    expect(r.warnings[0]).toMatch(/^The TV has this app already, signed by someone else\./)
    expect(r.warnings.join(' ')).not.toMatch(/INSTALL_FAILED/)
    expect(r.details).toMatch(/INSTALL_FAILED_UPDATE_INCOMPATIBLE/)
  })

  it('points to Details for an error it does not recognise', async () => {
    tv.installResult = 'Failure [INSTALL_FAILED_SOMETHING_NEW]'
    const r = await one(apk('a.apk', 'com.example.app', '1.2.3'))
    expect(r.ok).toBe(false)
    expect(r.warnings[0]).toMatch(/Details/)
    expect(r.warnings.join(' ')).not.toMatch(/INSTALL_FAILED/)
    expect(r.details).toMatch(/INSTALL_FAILED_SOMETHING_NEW/)
  })

  it('refuses before uploading when the TV is short of space', async () => {
    tv.freeKb = 0
    const r = await one(apk('a.apk', 'com.example.app', '1.2.3'))
    expect(r.ok).toBe(false)
    expect(r.summary).toMatch(/^The TV needs about \d+ MB free to install this, and has \d+ MB\./)
    expect([...tv.files.keys()].filter((k) => k.includes('dropin'))).toEqual([])
  })

  it('stops between chunks when asked and installs nothing', async () => {
    const { files } = await inspect([apk('a.apk', 'com.example.app', '1.2.3')])
    const r = await installOne(files[0], () => {}, () => true)
    expect(r).toMatchObject({ ok: false, summary: 'Stopped. Nothing was installed.' })
    expect([...tv.files.keys()].filter((k) => k.includes('dropin'))).toEqual([])
  })

  it('reports a lost TV in plain words and removes the leftover file once the TV is back', async () => {
    const p = apk('a.apk', 'com.example.app', '1.2.3')
    const { files } = await inspect([p])
    tv.dropOn = /md5sum/
    const r = await installOne(files[0], () => {}, () => false)
    expect(r).toMatchObject({ ok: false, summary: 'Lost the TV. Wake it and try again.' })
    expect([...tv.files.keys()].some((k) => k.includes('dropin.apk'))).toBe(true)
    await connect()
    await inspect([p])
    expect([...tv.files.keys()].filter((k) => k.includes('dropin'))).toEqual([])
  })
})

describe('the picture on inspect', () => {
  it('carries the app picture, or null', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dropin-icon-'))
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(400, 1)])
    writeFileSync(join(dir, 'with.apk'), makeApk('com.with.icon', '1.0', 1, { 'res/mipmap-xxhdpi/ic_launcher.png': png }))
    writeFileSync(join(dir, 'without.apk'), makeApk('com.no.icon', '1.0'))
    const r = await inspect([join(dir, 'with.apk'), join(dir, 'without.apk')])
    expect(r.files.map((f) => f.icon === null)).toEqual([false, true])
    expect(r.files[0].icon).toMatch(/^data:image\/png;base64,/)
  })
})
