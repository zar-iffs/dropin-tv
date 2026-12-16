// From wingedpanther/cleanmytv 0.15.3 (MIT, Copyright (c) 2026 Vivek), trimmed for DropIn TV.
import { describe, expect, it } from 'vitest'
import { apkInfo, manifestInfo } from '../src/main/apk'
import { manifest, zip } from './apk-fixture'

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
