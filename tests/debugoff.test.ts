import { afterEach, describe, expect, it } from 'vitest'
import { checkDebugOff } from '../src/main/debugoff'
import * as T from '../src/main/tv'

afterEach(() => T.disconnect())

describe('checking that debugging is off', () => {
  it('asks to connect first when no TV is known', async () => {
    expect((await checkDebugOff(async () => 'open')).off).toBe(false)
  })
  it('says on, off, or unknown from what the port does', async () => {
    T.report({ state: 'connected', host: '192.168.1.5:5555' })
    expect(await checkDebugOff(async () => 'open')).toMatchObject({ off: false, summary: expect.stringMatching(/still on/) })
    T.report({ state: 'connected', host: '192.168.1.5' })
    expect(await checkDebugOff(async (h, p) => (h === '192.168.1.5' && p === 5555 ? 'refused' : 'open'))).toEqual({ off: true, summary: 'Debugging is off.' })
    T.report({ state: 'connected', host: '192.168.1.5' })
    expect(await checkDebugOff(async () => 'silent')).toMatchObject({ off: false, summary: expect.stringMatching(/can't be checked/) })
  })
})
