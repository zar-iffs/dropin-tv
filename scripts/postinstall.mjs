// Some npm versions skip Electron's own download step; run it if the program is missing. Never fails the install.
import { existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
if (existsSync('node_modules/electron/install.js') && !existsSync('node_modules/electron/dist')) {
  spawnSync(process.execPath, ['node_modules/electron/install.js'], { stdio: 'inherit' })
}
