// From wingedpanther/cleanmytv 0.15.3 (MIT, Copyright (c) 2026 Vivek), trimmed for DropIn TV.
// Long jobs the owner can stop (D11): the job looks at its flag between steps, so a stop lands at the next
// chunk or check instead of after minutes.
const asked = new Set<string>()

export const STOPPABLE = ['install'] as const
export type StoppableJob = (typeof STOPPABLE)[number]

export function begin(job: StoppableJob): void { asked.delete(job) }
export function stop(job: string): void { if ((STOPPABLE as readonly string[]).includes(job)) asked.add(job) }
export function stopped(job: StoppableJob): boolean { return asked.has(job) }
