// From wingedpanther/cleanmytv 0.15.3 (MIT, Copyright (c) 2026 Vivek), trimmed for DropIn TV.
// Messages the window shows. English only in v1; the log keeps the same English.
import { fill, type Vars } from '@shared/i18n'

export { t } from '@shared/i18n'

/** An error for the window. */
export class UiError extends Error {
  readonly english: string
  constructor(english: string, vars?: Vars) {
    super(fill(english, vars))
    this.english = this.message
  }
}

/** What the log should say about an error. */
export const englishOf = (e: unknown): string => (e instanceof UiError ? e.english : e instanceof Error ? e.message : String(e))
