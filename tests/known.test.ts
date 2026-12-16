import { beforeEach, describe, expect, it } from 'vitest'
import * as known from '../src/main/known'

describe('known official releases', () => {
  beforeEach(() => known.clear())
  it('finds a release by its SHA-256, ignoring case', () => {
    known.add('AB'.repeat(32), { appName: 'X', version: '1', source: 'github.com/a/b' })
    expect(known.match('ab'.repeat(32))?.appName).toBe('X')
    expect(known.match('cd'.repeat(32))).toBeNull()
  })
})
