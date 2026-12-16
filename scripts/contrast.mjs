// Checks the theme's text colours against the card and page backgrounds (WCAG ratio, 7:1 for text).
import { readFileSync } from 'node:fs'
const css = readFileSync('src/renderer/src/theme.css', 'utf8')
const get = (n) => new RegExp(`--${n}:\\s*(#[0-9A-Fa-f]{6})`).exec(css)?.[1]
const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] }
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
const pairs = [['text', 'bg'], ['text', 'card'], ['text', 'card2'], ['muted', 'bg'], ['muted', 'card'], ['muted', 'card2'], ['ink', 'amber'], ['amber', 'bg'], ['amber', 'card'], ['ok', 'card'], ['ok', 'card2'], ['warn', 'card'], ['warn', 'card2'], ['err', 'card'], ['err', 'card2']]
let bad = 0
for (const [f, b] of pairs) { const r = ratio(get(f), get(b)); const pass = r >= 7; if (!pass) bad++; console.log(`${pass ? 'ok  ' : 'FAIL'} ${f} on ${b}: ${r.toFixed(2)}`) }
process.exit(bad ? 1 : 0)
