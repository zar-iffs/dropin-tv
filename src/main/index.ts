// Window and wiring: the window can only ask for the things in DropInApi, and every argument is checked here.
import { app, BrowserWindow, clipboard, dialog, ipcMain, shell } from 'electron'
import { join } from 'node:path'
import { checkDebugOff } from './debugoff'
import { discover } from './discover'
import { installFeatured, listFeatured } from './featured'
import { inspect, installOne } from './install'
import { setSinks, sessionLog } from './log'
import { configurePaths, paths } from './paths'
import { pair } from './pair'
import { checkForUpdate } from './update'
import * as stops from './stop'
import * as T from './tv'
import type { InstallResult } from '@shared/api'

let win: BrowserWindow | null = null
const send = (channel: string, value: unknown): void => { if (win && !win.isDestroyed()) win.webContents.send(channel, value) }

const str = (v: unknown, max = 300): string => (typeof v === 'string' && v.length <= max ? v : '')
const paths_ = (v: unknown): string[] => (Array.isArray(v) ? v.filter((p): p is string => typeof p === 'string' && p.length < 1024).slice(0, 20) : [])
const num = (v: unknown): number => (typeof v === 'number' ? v : NaN)

/** Only these places may be opened in the browser. */
const LINKS = /^https:\/\/(github\.com\/zar-iffs\/(dropin-tv|tuckin-tv)|github\.com\/wingedpanther\/cleanmytv)(\/|$)/

/** One install job at a time: a second request while one runs waits instead of racing it on the TV. */
let busy: Promise<unknown> = Promise.resolve()
const alone = <R>(job: () => Promise<R>): Promise<R> => {
  const run = busy.then(job, job)
  busy = run.catch(() => {})
  return run
}

function wire(): void {
  ipcMain.handle('tv:status', () => T.getStatus())
  ipcMain.handle('tv:find', () => discover())
  ipcMain.handle('tv:connect', (_e, host) => T.connect(str(host, 100)))
  ipcMain.handle('tv:disconnect', () => { T.disconnect() })
  ipcMain.handle('tv:checkOff', () => checkDebugOff())
  ipcMain.handle('tv:pair', async (_e, host, pairPort, code, connectPort) => {
    const r = await pair(str(host, 100), num(pairPort), str(code, 6), num(connectPort))
    return r
  })
  ipcMain.handle('apps:pick', async () => {
    // For trying the app without a file dialog (development only): DROPIN_TEST_PICK=a.apk,b.apk
    if (!app.isPackaged && process.env['DROPIN_TEST_PICK']) return process.env['DROPIN_TEST_PICK'].split(',')
    const r = await dialog.showOpenDialog(win!, { title: 'Choose app files', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Android apps', extensions: ['apk'] }] })
    return r.canceled ? [] : r.filePaths
  })
  ipcMain.handle('apps:inspect', (_e, p) => alone(() => inspect(paths_(p))))
  ipcMain.handle('apps:install', (_e, p) => alone(async () => {
    let inspected: Awaited<ReturnType<typeof inspect>>
    try { inspected = await inspect(paths_(p)) } catch { return [{ file: '', ok: false, summary: 'Lost the TV. Wake it and try again.', warnings: [] }] }
    const { files, skipped } = inspected
    const out: InstallResult[] = skipped.map((s) => ({ file: s.file, ok: false, summary: s.reason, warnings: [] }))
    stops.begin('install')
    for (const f of files) {
      if (stops.stopped('install')) { out.push({ file: f.file, ok: false, summary: 'Stopped. Nothing was installed.', warnings: [] }); continue }
      out.push(await installOne(f, (pr) => send('ev:progress', { tool: 'install', ...pr }), () => stops.stopped('install')))
    }
    return out
  }))
  ipcMain.handle('apps:stop', () => { stops.stop('install') })
  ipcMain.handle('featured:list', () => listFeatured())
  ipcMain.handle('featured:install', (_e, id) => alone(() => installFeatured(str(id, 40), (pr) => send('ev:progress', { tool: 'install', ...pr }))))
  ipcMain.handle('app:version', () => app.getVersion())
  ipcMain.handle('app:update', () => checkForUpdate(app.getVersion()))
  ipcMain.handle('app:log', () => sessionLog())
  ipcMain.handle('app:copy', (_e, text) => { clipboard.writeText(str(text, 200_000)) })
  ipcMain.handle('app:link', async (_e, url) => { const u = str(url, 200); if (LINKS.test(u)) await shell.openExternal(u) })
}

function open(): void {
  win = new BrowserWindow({ width: 980, height: 720, minWidth: 760, minHeight: 560, backgroundColor: '#0F1419', title: 'DropIn TV', webPreferences: { preload: join(__dirname, '../preload/index.js'), contextIsolation: true, sandbox: true, nodeIntegration: false } })
  // The window never navigates away or opens new windows; links go to the browser through app:link only.
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  if (process.env['ELECTRON_RENDERER_URL']) void win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  else void win.loadFile(join(__dirname, '../renderer/index.html'))
}

void app.whenReady().then(() => {
  configurePaths(app.getPath('userData'))
  T.init(paths.adbKey, (s) => send('ev:status', s))
  setSinks((l) => send('ev:log', l), (p) => send('ev:progress', p))
  wire()
  open()
})
app.on('window-all-closed', () => { T.disconnect(); app.quit() })
