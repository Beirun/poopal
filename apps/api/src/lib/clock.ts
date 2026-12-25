// Time goes through a clock so tests control it (constitution, Principle III).
export interface Clock {
  now(): Date
}

export const systemClock: Clock = { now: () => new Date() }

export interface FixedClock extends Clock {
  advance(ms: number): void
  set(date: Date): void
}

export function fixedClock(start: Date): FixedClock {
  let current = start.getTime()
  return {
    now: () => new Date(current),
    advance: (ms) => {
      current += ms
    },
    set: (date) => {
      current = date.getTime()
    },
  }
}
