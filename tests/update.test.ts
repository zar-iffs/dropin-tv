import { describe, expect, it } from 'vitest'
import { checkForUpdate, isNewer } from '../src/main/update'

const API = 'https://api.github.com/repos/zar-iffs/dropin-tv/releases/latest'
const answer = (tag: string | Error): typeof fetch => (async (u: string | URL | Request) => {
  expect(String(u)).toBe(API)
  if (tag instanceof Error) throw tag
  return new Response(JSON.stringify({ tag_name: tag }), { status: 200 })
}) as typeof fetch

describe('comparing versions', () => {
  it('compares number by number, not as text', () => {
    expect(isNewer('0.1.10', '0.1.9')).toBe(true)
    expect(isNewer('0.2.0', '0.1.99')).toBe(true)
    expect(isNewer('0.1.4', '0.1.4')).toBe(false)
    expect(isNewer('0.1.3', '0.1.4')).toBe(false)
    expect(isNewer('1.0', '0.9.9')).toBe(true)
    expect(isNewer('nonsense', '0.1.0')).toBe(false)
  })
})

describe('checking for an update', () => {
  it('says a newer release exists, with where to get it', async () => {
    expect(await checkForUpdate('0.1.4', answer('v0.1.9'))).toEqual({ ok: true, current: '0.1.4', latest: '0.1.9', newer: true, url: 'https://github.com/zar-iffs/dropin-tv/releases' })
  })
  it('says you are up to date', async () => {
    expect(await checkForUpdate('0.1.9', answer('v0.1.9'))).toMatchObject({ ok: true, newer: false, latest: '0.1.9' })
  })
  it('says it could not check, without throwing', async () => {
    expect(await checkForUpdate('0.1.4', answer(new Error('offline')))).toMatchObject({ ok: false, newer: false, latest: null })
  })
})
