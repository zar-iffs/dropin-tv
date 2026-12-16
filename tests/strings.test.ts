import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { strings } from '../src/renderer/src/strings'

const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p] })
const tsx = walk('src/renderer/src').filter((f) => f.endsWith('.tsx'))

describe('the words in the window', () => {
  it('never show developer words', () => {
    for (const [k, v] of Object.entries(strings)) expect(v, k).not.toMatch(/\b(adb|pm|shell|5555|sha-?256 sum|logcat)\b/i)
  })
  it('have every key the screens use', () => {
    const used = new Set<string>()
    for (const f of tsx) for (const m of readFileSync(f, 'utf8').matchAll(/\bs\.([A-Za-z0-9_]+)/g)) used.add(m[1])
    expect(used.size).toBeGreaterThan(0)
    for (const k of used) expect(strings, k).toHaveProperty(k)
  })
  it('have no key that no screen uses', () => {
    const src = tsx.map((f) => readFileSync(f, 'utf8')).join('\n')
    for (const k of Object.keys(strings)) expect(src, k).toMatch(new RegExp(`\\bs\\.${k}\\b`))
  })
})
