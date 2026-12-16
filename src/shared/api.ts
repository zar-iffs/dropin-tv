// Types shared by the main process and the window. Connection types come from wingedpanther/cleanmytv 0.15.3
// (MIT, Copyright (c) 2026 Vivek); the install types are DropIn TV's own.

export interface Probe {
  host: string
  model: string
  device: string
  product: string
  manufacturer: string
  /** Android version, e.g. "11". */
  release: string
  sdk: number
  build: string
  /** "0" means port 5555 accepts any device on the network without the Allow prompt. */
  adbSecure: string
  /** A short hash of the TV's serial number, to tell two TVs of the same model apart. Never the serial itself. */
  id?: string
}

export type ConnState = 'idle' | 'connecting' | 'waiting-auth' | 'connected' | 'error'

export interface ConnStatus {
  state: ConnState
  host?: string
  /** Plain-language reason when state is error. */
  error?: string
  /** The port answered but asked for TLS: Wireless debugging needs a one-time pairing. */
  needsPairing?: boolean
  /** The TV refused the port: network debugging is off. */
  refused?: boolean
  /** Pairing with a code may help: debugging refused, or the port typed in is a pairing port. */
  offerPairing?: boolean
  probe?: Probe
}

export interface ScanHit {
  host: string
}

/** A TV that advertised itself on the network. Finding one never logs in to it. */
export interface FoundTv {
  host: string
  /** The TV's own name, when it advertises one. */
  name: string
  /** Port 5555 is open: no pairing needed. */
  ready: boolean
  /** Wireless debugging's connect port, when it is on. */
  connectPort?: number
  /** Only while the TV's pairing screen is open. */
  pairPort?: number
}

export interface ApplyResult {
  ok: boolean
  /** One line for the user. */
  summary: string
  /** Things that were skipped or need the user's attention. */
  warnings: string[]
}

export interface DownloadProgress {
  /** 'platform-tools' for Google's adb download, 'install' while an app goes up to the TV, 'featured' for a download from GitHub. */
  tool: 'platform-tools' | 'install' | 'featured'
  received: number
  total: number
  phase: 'download' | 'extract' | 'install' | 'done' | 'error'
  message?: string
}

export interface LogLine {
  /** Which job wrote it: 'connect', 'install', 'featured', 'pair', 'system'. */
  task: string
  level: 'info' | 'cmd' | 'warn' | 'error' | 'ok'
  text: string
  time: number
}
