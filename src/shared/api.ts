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

// ---- DropIn TV's own types ----------------------------------------------------------------------

/** A file that matches a release the app knows is official. */
export interface KnownMatch {
  appName: string
  version: string
  /** Where the release lives, e.g. "github.com/zar-iffs/tuckin-tv". */
  source: string
}

/** An .apk the user picked, read and checked, not yet installed. */
export interface AppFile {
  path: string
  /** The app's launcher picture as a data: URL, or null when it can't be read. */
  icon: string | null
  file: string
  size: number
  package: string
  versionName: string | null
  /** Lower-case hex SHA-256 of the file. */
  sha256: string
  /** The version already on the TV, or null when the TV doesn't have the app. */
  installed: string | null
  known: KnownMatch | null
}

/** A picked file that can't be installed, with the reason in plain words. */
export interface Skipped {
  file: string
  reason: string
}

export interface InstallResult {
  file: string
  ok: boolean
  /** One line for the user. */
  summary: string
  /** Plain-words things to know or do. Never a raw Android error code. */
  warnings: string[]
  /** Android's own answer, for the Details drawer only. */
  details?: string
}

/** Bytes of one upload, in chunks. */
export interface Progress {
  file: string
  sent: number
  total: number
}

/** An app the Install screen offers as a one-tap download from its maker's GitHub releases. */
export interface FeaturedApp {
  id: string
  name: string
  blurb: string
  repo: string
  package: string
  /** The newest release's version, or null when GitHub couldn't be reached. */
  latest: string | null
  /** The version on the TV, or null. */
  installed: string | null
}

/** The answer to "is there a newer DropIn TV?". */
export interface UpdateInfo { ok: boolean; current: string; latest: string | null; newer: boolean; url: string }

/** What the window can ask the app to do. Everything else stays in the main process. */
export interface DropInApi {
  // The TV
  status(): Promise<ConnStatus>
  findTvs(): Promise<FoundTv[]>
  connect(host: string): Promise<ConnStatus>
  disconnect(): Promise<void>
  /** Lets go of the TV, then says whether its debugging port still answers. */
  checkDebugOff(): Promise<{ off: boolean; summary: string }>
  pair(host: string, pairPort: number, code: string, connectPort: number): Promise<ApplyResult>
  // Apps
  /** Opens the system file picker; returns the chosen paths. */
  pickApks(): Promise<string[]>
  /** The real path of a file dropped on the window. */
  pathOf(file: File): string
  inspect(paths: string[]): Promise<{ files: AppFile[]; skipped: Skipped[] }>
  /** Installs the given files one after another; each is read and checked again first. */
  install(paths: string[]): Promise<InstallResult[]>
  stopInstall(): Promise<void>
  listFeatured(): Promise<FeaturedApp[]>
  installFeatured(id: string): Promise<InstallResult>
  // About and updates
  appVersion(): Promise<string>
  checkUpdate(): Promise<UpdateInfo>
  // Details drawer and reports
  sessionLog(): Promise<string>
  copyText(text: string): Promise<void>
  openLink(url: string): Promise<void>
  // Events from the app; each returns a function that stops listening.
  onStatus(cb: (s: ConnStatus) => void): () => void
  onLog(cb: (l: LogLine) => void): () => void
  onProgress(cb: (p: DownloadProgress | (Progress & { tool: 'install' })) => void): () => void
}

declare global {
  interface Window { dropin: DropInApi }
}
