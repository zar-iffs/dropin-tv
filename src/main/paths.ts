import { join } from 'node:path'

let dataDir = join(process.cwd(), '.dropin-data')

/** The app's own writable folder: the TV key and the downloaded platform-tools. */
export function configurePaths(data: string): void {
  dataDir = data
}

export const paths = {
  get data(): string { return dataDir },
  get adbKey(): string { return join(dataDir, 'adbkey') },
  get tools(): string { return join(dataDir, 'tools') }
}
