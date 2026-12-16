// From wingedpanther/cleanmytv 0.15.3 (MIT, Copyright (c) 2026 Vivek), trimmed for DropIn TV.
// The log stays in English; with one language this just runs the builder.
export function inEnglish<T>(fn: () => T): T {
  return fn()
}
