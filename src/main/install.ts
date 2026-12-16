// Install .apk files the user dropped: read what each one is, upload it to the TV, install it with pm, and say
// in plain words why Android refused it when it did. Adapted from cleanmytv's sideload.ts (MIT, Copyright (c)
// 2026 Vivek).
import { createHash } from 'node:crypto'
import { readFileSync, statSync } from 'node:fs'
import { basename, extname } from 'node:path'
import { AdbError } from './adb/client'
import { apkIcon, apkInfo } from './apk'
import { t, UiError } from './i18n'
import * as known from './known'
import { log } from './log'
import * as T from './tv'
import type { AppFile, InstallResult, Progress, Skipped } from '@shared/api'

const TASK = 'install'
const TMP = '/data/local/tmp/dropin.apk'
const MAX_BYTES = 1024 * 1024 * 1024

/** The TV dropped off during an upload: its leftover file is removed the next time we talk to it. */
let leftover = false
/** An upload is under way: its file is not a leftover, and inspecting must not delete it. */
let uploading = false

async function removeLeftover(): Promise<void> {
  if (!leftover || uploading) return
  try {
    await T.tv().shell(`rm -f ${TMP} ${TMP}.b64`)
    leftover = false
  } catch {
    // still not reachable: try again next time
  }
}

async function installedVersion(pkg: string): Promise<string | null> {
  T.q(pkg)
  const out = await T.sh(TASK, `dumpsys package ${pkg} | grep -m1 versionName`, { quiet: true })
  return /versionName=(\S+)/.exec(out)?.[1] ?? null
}

/** Why a picked file can't be installed, or null when it can be read. */
function refusal(path: string): string | null {
  const ext = extname(path).toLowerCase()
  if (ext === '.apks' || ext === '.xapk' || ext === '.apkm') return t('This is an app bundle ({ext}). DropIn TV installs single .apk files.', { ext })
  if (ext !== '.apk') return t("This isn't an app file (.apk).")
  const st = statSync(path)
  if (!st.isFile()) return t("This isn't an app file (.apk).")
  if (st.size > MAX_BYTES) return t('This file is over 1 GB.')
  return null
}

/** Reads each file and says what it is, whether the TV has it, and whether it is a known official release. */
export async function inspect(paths: string[]): Promise<{ files: AppFile[]; skipped: Skipped[] }> {
  await removeLeftover()
  const files: AppFile[] = []
  const skipped: Skipped[] = []
  for (const path of paths) {
    const file = basename(path)
    try {
      const why = refusal(path)
      if (why) { skipped.push({ file, reason: why }); continue }
      const data = readFileSync(path)
      const info = apkInfo(data)
      if (!info || !T.PACKAGE_RE.test(info.package)) { skipped.push({ file, reason: t("This doesn't look like an Android app.") }); continue }
      const sha256 = createHash('sha256').update(data).digest('hex')
      files.push({
        path, file, size: data.length, icon: apkIcon(data), package: info.package, versionName: info.versionName ?? null, sha256,
        installed: await installedVersion(info.package), known: known.match(sha256)
      })
    } catch (e) {
      if (e instanceof AdbError || lostTv(e)) throw e
      skipped.push({ file, reason: t("This file couldn't be read.") })
    }
  }
  return { files, skipped }
}

/** Why Android refused an install, by its error code; a function so a later translation can slot in. */
const reasons = (): [RegExp, string][] => [
  [/UPDATE_INCOMPATIBLE|INCONSISTENT_CERTIFICATES/, t('The TV has this app already, signed by someone else. Uninstall it on the TV first (Settings → Apps), then install this one.')],
  [/VERSION_DOWNGRADE/, t('The TV has a newer version of this app. Uninstall it on the TV first if you really want the older one.')],
  [/NO_MATCHING_ABIS/, t('This version is built for a different processor. Look for an armeabi-v7a or arm64-v8a download of the app.')],
  [/OLDER_SDK/, t('This app needs a newer Android version than the TV has.')],
  [/INSUFFICIENT_STORAGE|not enough space/, t("The TV is out of space. Uninstall an app you don't use on the TV, then try again.")],
  [/INVALID_APK|PARSE_FAILED/, t("Android can't read this file. It may be damaged or only part of an app; download it again from the maker's page.")],
  [/MISSING_SPLIT/, t('This app needs extra parts that come in a bundle (.apks or .xapk). DropIn TV installs single .apk files.')],
  [/USER_RESTRICTED|VERIFICATION_FAILURE/, t('The TV blocked the install. Allow installs from unknown sources in its Settings, then try again.')]
]

export const lostTv = (e: unknown): boolean =>
  (e instanceof AdbError && (e.code === 'closed' || e.code === 'timeout')) || (e instanceof UiError && /^Not connected to a TV/.test(e.english))

/** Uploads one inspected file and installs it. Never throws for a failed install: the answer says what happened. */
export async function installOne(f: AppFile, onProgress: (p: Progress) => void, stop: () => boolean): Promise<InstallResult> {
  const name = `${f.known?.appName ?? f.package}${f.versionName ? ` ${f.versionName}` : ''}`
  const fail = (summary: string, warnings: string[] = [], details?: string): InstallResult => ({ file: f.file, ok: false, summary, warnings, ...(details ? { details } : {}) })
  try {
    await removeLeftover()
    const data = readFileSync(f.path)
    const free = await T.freeKb(TASK)
    const need = Math.ceil((data.length * 2.4) / 1024)
    if (free < need) {
      return fail(t("The TV needs about {need} MB free to install this, and has {free} MB. Uninstall an app you don't use on the TV, then try again.", { need: Math.ceil(need / 1024), free: Math.floor(free / 1024) }))
    }
    log(TASK, 'cmd', `install ${f.file} (${name})`)
    leftover = true
    uploading = true
    try { await T.pushB64(TASK, data, TMP, (i, n) => onProgress({ file: f.file, sent: i, total: n }), stop) } finally { uploading = false }
    const out = await T.sh(TASK, `pm install -r ${TMP}`, { timeoutMs: 300000 })
    await T.tv().shell(`rm -f ${TMP} ${TMP}.b64`).catch(() => {})
    leftover = false
    if (/Success/.test(out)) return { file: f.file, ok: true, summary: t('Installed {name}.', { name }), warnings: [] }
    const why = reasons().find(([re]) => re.test(out))?.[1]
    return fail(t("The TV didn't install {name}.", { name }), [why ?? t("Android didn't say why in words we recognise. The Details panel at the bottom has its exact answer.")], out.trim())
  } catch (e) {
    if (lostTv(e)) return fail(t('Lost the TV. Wake it and try again.'))
    if (e instanceof UiError && /^Stopped\./.test(e.english)) { leftover = false; return fail(t('Stopped. Nothing was installed.')) }
    const raw = e instanceof Error ? e.message : String(e)
    log(TASK, 'error', raw)
    return fail(t("The TV didn't install {name}.", { name }), [t("Something went wrong while sending the file. Wake the TV, check the network and try again. The Details panel at the bottom has more.")], raw)
  }
}
