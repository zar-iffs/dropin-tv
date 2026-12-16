import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { DropInApi } from '@shared/api'

const call = <T>(channel: string, ...args: unknown[]): Promise<T> => ipcRenderer.invoke(channel, ...args) as Promise<T>
const listen = <T>(channel: string, cb: (v: T) => void): (() => void) => {
  const h = (_: unknown, v: T): void => cb(v)
  ipcRenderer.on(channel, h)
  return () => ipcRenderer.removeListener(channel, h)
}

const api: DropInApi = {
  status: () => call('tv:status'),
  findTvs: () => call('tv:find'),
  connect: (host) => call('tv:connect', host),
  disconnect: () => call('tv:disconnect'),
  checkDebugOff: () => call('tv:checkOff'),
  pair: (host, pairPort, code, connectPort) => call('tv:pair', host, pairPort, code, connectPort),
  pickApks: () => call('apps:pick'),
  pathOf: (file) => webUtils.getPathForFile(file),
  inspect: (paths) => call('apps:inspect', paths),
  install: (paths) => call('apps:install', paths),
  stopInstall: () => call('apps:stop'),
  listFeatured: () => call('featured:list'),
  installFeatured: (id) => call('featured:install', id),
  appVersion: () => call('app:version'),
  checkUpdate: () => call('app:update'),
  sessionLog: () => call('app:log'),
  copyText: (text) => call('app:copy', text),
  openLink: (url) => call('app:link', url),
  onStatus: (cb) => listen('ev:status', cb),
  onLog: (cb) => listen('ev:log', cb),
  onProgress: (cb) => listen('ev:progress', cb)
}
contextBridge.exposeInMainWorld('dropin', api)
