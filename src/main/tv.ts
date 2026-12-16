// From wingedpanther/cleanmytv 0.15.3 (MIT, Copyright (c) 2026 Vivek), trimmed for DropIn TV.
// The connected TV: one AdbClient, plus the helpers the upstream scripts built on top of tools/tv.py
// (probe, --batch, b64push.py for large files, base64 pulls).
import { createHash } from 'node:crypto'
import { networkInterfaces } from 'node:os'
import { AdbClient, AdbError } from './adb/client'
import { loadKeys } from './adb/keys'
import { diagnose, errnoOf, isPairingPort, type Failure } from './doctor'
import { englishOf, t, UiError } from './i18n'
import { log } from './log'
import { inEnglish } from './english'
import type { ConnStatus, Probe } from '@shared/api'

let client: AdbClient | null = null
let status: ConnStatus = { state: 'idle' }
let keyPath = ''
let statusListener: (s: ConnStatus) => void = () => {}

export function init(appKeyPath: string, onStatus: (s: ConnStatus) => void): void {
  keyPath = appKeyPath
  statusListener = onStatus
}

function setStatus(s: ConnStatus): ConnStatus {
  status = s
  statusListener(s)
  return s
}

export function getStatus(): ConnStatus {
  return status
}

/** Lets a caller that knows more (reconnect) replace the status the window shows. */
export function report(s: ConnStatus): ConnStatus {
  return setStatus(s)
}

/**
 * Counts connects and disconnects. A connect that finishes after a newer one started, or after a disconnect,
 * closes its own socket and changes nothing: it used to take over from the newer one (D3).
 */
let attempt = 0

/** The connect in progress: Disconnect (or Stop waiting) ends it at once, even while the TV asks for Allow. */
let pending: AbortController | null = null

export async function connect(host: string): Promise<ConnStatus> {
  host = host.trim()
  disconnect()
  const mine = ++attempt
  const stale = (): boolean => mine !== attempt
  setStatus({ state: 'connecting', host })
  try {
    // "ip" or "ip:port"; the record and messages use the IP, as upstream's TV_HOST does.
    const m = /^([A-Za-z0-9.-]+)(?::(\d{1,5}))?$/.exec(host)
    if (!m || (m[2] && (Number(m[2]) < 1 || Number(m[2]) > 65535))) {
      return setStatus({ state: 'error', host, error: t('That is not an address. Type the IP the TV shows under Settings → Network, like 192.168.1.50.') })
    }
    const abort = new AbortController()
    pending = abort
    const c = await AdbClient.connect({
      host: m[1],
      port: m[2] ? Number(m[2]) : 5555,
      keys: loadKeys(keyPath),
      onAuthPrompt: () => { if (!stale()) setStatus({ state: 'waiting-auth', host }) },
      signal: abort.signal
    }).finally(() => { if (pending === abort) pending = null })
    if (stale()) { c.close(); return getStatus() }
    c.onClose = (err) => {
      if (client === c) {
        client = null
        setStatus({ state: 'error', host, error: t('Lost the TV: {error}', { error: err.message }) })
      }
    }
    client = c
    const probe = await readProbe(c, m[1])
    if (stale()) return getStatus()
    return setStatus({ state: 'connected', host, probe })
  } catch (e) {
    if (stale()) return getStatus()
    const err = e as AdbError
    const m = /^([A-Za-z0-9.-]+)(?::(\d{1,5}))?$/.exec(host)
    const f: Failure | null = m ? { code: err.code, errno: errnoOf(englishOf(err)), host: m[1], port: m[2] ? Number(m[2]) : 5555 } : null
    const hints = f ? diagnose(f, networkInterfaces(), process.platform) : []
    if (f && hints.length) log('connect', 'info', `setup doctor: ${inEnglish(() => diagnose(f, networkInterfaces(), process.platform)).join(' | ')}`)
    const refused = err.code === 'refused'
    return setStatus({
      state: 'error', host, error: [friendly(err), ...hints].join('\n\n'), needsPairing: err.code === 'tls',
      refused, offerPairing: refused || (!!f && isPairingPort(f))
    })
  }
}

function friendly(err: AdbError): string {
  switch (err.code) {
    case 'refused':
      return t('The TV is there but network debugging is off. Turn on USB debugging (and Network or ADB debugging if you see it) in Developer options. If your TV only has Wireless debugging (most Google TVs and Chromecasts), pair it with a code instead.')
    case 'timeout':
    case 'unreachable':
      return t('{error} Check the IP address, that the TV is on, and that this computer is on the same network.', { error: err.message })
    case 'tls':
      return t('This TV only offers Wireless debugging, which needs a one-time pairing code.')
    case 'auth':
      return err.message
    default:
      return err.message || String(err)
  }
}

export function disconnect(): void {
  attempt++
  pending?.abort()
  pending = null
  if (client) {
    const c = client
    client = null
    c.close()
  }
  if (status.state !== 'idle') setStatus({ state: 'idle', host: status.host })
}

export function tv(): AdbClient {
  if (!client || client.closed) throw new UiError('Not connected to a TV. Connect in Setup first.')
  return client
}

/** The TV's IP address, without a port. */
export function host(): string {
  if (!status.host) throw new UiError('Not connected to a TV.')
  return status.host.replace(/:\d+$/, '')
}

async function readProbe(c: AdbClient, h: string): Promise<Probe> {
  const keys = ['ro.product.model', 'ro.product.device', 'ro.product.name', 'ro.product.manufacturer',
    'ro.build.version.release', 'ro.build.version.sdk', 'ro.build.display.id', 'ro.adb.secure', 'ro.serialno']
  // One shell call, one line per property, so a slow TV answers in one round trip.
  const out = await c.shell(keys.map((k) => `getprop ${k}`).join('; '))
  const v = out.split('\n').map((l) => l.trim())
  const id = tvId(v[8] ?? '')
  return {
    host: h,
    model: v[0] ?? '',
    device: v[1] ?? '',
    product: v[2] ?? '',
    manufacturer: v[3] ?? '',
    release: v[4] ?? '',
    sdk: Number(v[5]) || 0,
    build: v[6] ?? '',
    adbSecure: v[7] ?? '',
    ...(id ? { id } : {})
  }
}

/**
 * Tells two TVs of the same model apart, for the TV list and the restore records. A hash, so the serial
 * itself is never saved. Boxes that all report the same placeholder serial get none.
 */
export function tvId(serial: string): string | undefined {
  const s = serial.trim()
  if (s.length < 6 || /^(unknown|0123456789abcdef)$/i.test(s) || /^(.)\1+$/.test(s)) return undefined
  return createHash('sha256').update('dropin-tv:' + s).digest('hex').slice(0, 12)
}

/** One shell command, logged under `task`. */
export async function sh(task: string, command: string, opts: { quiet?: boolean; timeoutMs?: number } = {}): Promise<string> {
  if (!opts.quiet) log(task, 'cmd', command)
  const out = await tv().shell(command, opts.timeoutMs)
  if (!opts.quiet && out.trim()) log(task, 'info', out.trimEnd())
  return out
}

/** One command per call on the same connection, as tools/tv.py --batch. */
export async function batch(task: string, commands: string[]): Promise<string[]> {
  const outs: string[] = []
  for (const c of commands) outs.push(await sh(task, c))
  return outs
}

/**
 * Upload a file as base64 chunks through plain shell commands, then check the MD5 on the TV
 * (upstream tools/b64push.py: large ADB sync pushes hang on some TVs).
 */
export async function pushB64(task: string, data: Buffer, remote: string, onChunk?: (i: number, n: number) => void, stop?: () => boolean): Promise<void> {
  const c = tv()
  const want = createHash('md5').update(data).digest('hex')
  // base64 of the chunk plus the echo must fit one payload; a multiple of 3 keeps '=' padding out of
  // the middle of the stream, which base64 -d would corrupt.
  let chunk = Math.min(48 * 1024, Math.floor((c.maxData * 3) / 4) - 64 - remote.length)
  chunk -= chunk % 3
  if (chunk < 3) throw new UiError('this TV accepts commands too short ({n} bytes) to upload files.', { n: c.maxData })
  const tmp = remote + '.b64'
  q(remote); q(tmp)
  await c.shell(`rm -f ${remote} ${tmp}`)
  const n = Math.max(1, Math.ceil(data.length / chunk))
  log(task, 'cmd', `upload ${remote} (${Math.round(data.length / 1024)} KB, ${n} chunks)`)
  for (let i = 0; i < n; i++) {
    if (stop?.()) {
      await c.shell(`rm -f ${tmp}`).catch(() => '')
      throw new UiError('Stopped. Nothing was installed.')
    }
    const part = data.subarray(i * chunk, (i + 1) * chunk).toString('base64')
    const out = await c.shell(`echo '${part}' >> ${tmp} && echo ok${i}`, 60000)
    if (!out.includes(`ok${i}`)) throw new UiError('upload chunk {i} of {n} failed: {output}', { i: i + 1, n, output: out.trim() })
    onChunk?.(i + 1, n)
  }
  const out = await c.shell(`base64 -d ${tmp} > ${remote} && rm ${tmp} && md5sum ${remote}`, 120000)
  const got = out.trim().split(/\s+/)[0] ?? ''
  if (got !== want) throw new UiError('upload of {file} is damaged (md5 {got}, expected {want}).', { file: remote, got: got || 'missing', want })
  log(task, 'ok', `uploaded ${remote}, checksum matches`)
}

/** Size and free space of /data in KB, or null when df can't tell. */
export async function storage(task: string): Promise<{ freeKb: number; totalKb: number } | null> {
  const out = await sh(task, 'df -k /data', { quiet: true })
  const line = out.trim().split('\n').reverse().find((l) => /\s\/data\s*$/.test(l) || /^\S+\s+\d+\s+\d+\s+\d+/.test(l))
  const [totalKb, , freeKb] = (line?.trim().split(/\s+/) ?? []).slice(1, 4).map(Number)
  return Number.isFinite(freeKb) && Number.isFinite(totalKb) ? { freeKb, totalKb } : null
}

/** Free space on /data in KB. Infinity when df can't tell, so whatever runs next gives its own answer. */
export async function freeKb(task: string): Promise<number> {
  return (await storage(task))?.freeKb ?? Infinity
}

/** Asks Android to clear every app's cache. Apps rebuild them as they need; nothing else is lost. */
export async function trimCaches(task: string): Promise<void> {
  await sh(task, 'pm trim-caches 4096G')
}

/** Read a file from the TV, binary-safe: base64 on the TV, decoded here. Null when it is missing. */
export async function pullB64(remote: string): Promise<Buffer | null> {
  q(remote)
  const out = await tv().shell(`[ -f ${remote} ] && base64 ${remote} || echo __missing__`, 120000)
  if (out.includes('__missing__')) return null
  return Buffer.from(out.replace(/\s+/g, ''), 'base64')
}

/** Paths and names that go into a TV shell command: refuse anything with shell syntax. */
export function q(value: string): string {
  // A leading '-' would turn a name into an option of pm, rm or base64.
  if (!/^[A-Za-z0-9_./@:][A-Za-z0-9_./@:-]*$/.test(value)) throw new UiError('refusing unsafe name for a TV command: {name}', { name: value })
  return value
}

export const PACKAGE_RE = /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)+$/
