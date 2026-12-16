// Window and wiring. Task 4 adds the IPC handlers; this is the shell that opens the window.
import { app, BrowserWindow } from 'electron'
import { join } from 'node:path'

function open(): void {
  const win = new BrowserWindow({ width: 980, height: 720, minWidth: 760, minHeight: 560, backgroundColor: '#0F1419', title: 'DropIn TV', webPreferences: { preload: join(__dirname, '../preload/index.js'), contextIsolation: true, sandbox: true } })
  if (process.env['ELECTRON_RENDERER_URL']) void win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  else void win.loadFile(join(__dirname, '../renderer/index.html'))
}

void app.whenReady().then(open)
app.on('window-all-closed', () => app.quit())
