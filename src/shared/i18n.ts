// From wingedpanther/cleanmytv 0.15.3 (MIT, Copyright (c) 2026 Vivek), trimmed for DropIn TV.
// English only in v1. Messages are written as English text with {name} or {n|one|other} tokens; Malay can be
// added later by putting a translating lookup in front of fill().
export type Vars = Record<string, string | number>

const TOKEN = /\{(\w+)(?:\|([^{}]*))?\}/g

/** The text with {name} replaced from vars, and {n|one|other} replaced by the word that goes with n. */
export function fill(text: string, vars: Vars = {}): string {
  return text.replace(TOKEN, (whole, name: string, forms?: string) => {
    const value = vars[name]
    if (value === undefined) return whole
    if (forms === undefined) return String(value)
    const all = forms.split('|')
    return all[Math.min(Number(value) === 1 ? 0 : 1, all.length - 1)]
  })
}

export const t = fill
