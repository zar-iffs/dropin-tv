// From wingedpanther/cleanmytv 0.15.3 (MIT, Copyright (c) 2026 Vivek), trimmed for DropIn TV.
import { describe, expect, it } from 'vitest'
import { apkIcon, apkInfo, manifestInfo } from '../src/main/apk'
import { makeApk, manifest, zip } from './apk-fixture'

describe('reading an APK', () => {
  it('finds the package and version in the manifest', () => {
    expect(manifestInfo(manifest('org.videolan.vlc', '3.6.4', 13060406))).toEqual({ package: 'org.videolan.vlc', versionName: '3.6.4', versionCode: 13060406 })
  })

  it('reads them out of the zip', () => {
    expect(apkInfo(zip('AndroidManifest.xml', manifest('com.example.tv', '1.0', 7)))).toEqual({ package: 'com.example.tv', versionName: '1.0', versionCode: 7 })
  })

  it('says null for anything that is not an APK', () => {
    expect(apkInfo(Buffer.from('not a zip at all'))).toBeNull()
    expect(apkInfo(zip('readme.txt', Buffer.from('hi')))).toBeNull()
  })
})

describe('the app picture', () => {
  const pic = (n: number, tag: string): Buffer => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.from(tag.padEnd(n, '.'))])
  const decode = (url: string | null): string => (url ? Buffer.from(url.split(',')[1], 'base64').toString('latin1') : '')

  it('prefers a plain launcher picture at a sensible size over bigger and smaller ones', () => {
    const apk = makeApk('com.x', '1', 1, {
      'res/mipmap-mdpi-v4/ic_launcher.png': pic(300, 'mdpi'),
      'res/mipmap-xxhdpi-v4/ic_launcher.png': pic(900, 'xxhdpi'),
      'res/mipmap-xxxhdpi-v4/ic_launcher.png': pic(1500, 'xxxhdpi'),
      'res/mipmap-xxhdpi-v4/ic_launcher_round.png': pic(900, 'round')
    })
    const url = apkIcon(apk)
    expect(url).toMatch(/^data:image\/png;base64,/)
    expect(decode(url)).toContain('xxhdpi')
    expect(decode(url)).not.toContain('xxxhdpi')
  })

  it('reads webp too, and skips foreground/background layers', () => {
    const apk = makeApk('com.x', '1', 1, { 'res/mipmap-xhdpi/ic_launcher_foreground.png': pic(500, 'fg'), 'res/mipmap-xhdpi/ic_launcher.webp': pic(500, 'webp') })
    expect(apkIcon(apk)).toMatch(/^data:image\/webp;base64,/)
    expect(apkIcon(makeApk('com.x', '1', 1, { 'res/mipmap-xhdpi/ic_launcher_foreground.png': pic(500, 'fg') }))).toBeNull()
  })

  it('gives null when there is no ordinary picture, or it is too big', () => {
    expect(apkIcon(makeApk('com.x', '1'))).toBeNull()
    expect(apkIcon(makeApk('com.x', '1', 1, { 'res/a1.png': pic(500, 'obfuscated') }))).toBeNull()
    expect(apkIcon(makeApk('com.x', '1', 1, { 'res/mipmap-xxhdpi/ic_launcher.png': pic(200 * 1024, 'huge') }))).toBeNull()
  })

  it('still works on a plain APK with several files (manifest unaffected)', () => {
    expect(apkInfo(makeApk('com.x', '2.0', 7, { 'res/mipmap-xhdpi/ic_launcher.png': pic(500, 'p') }))).toMatchObject({ package: 'com.x', versionName: '2.0', versionCode: 7 })
  })
})
