import { systemClock, type Clock } from './clock'

let current: Clock = systemClock

/** The app-wide clock. Tests replace it with a fixed one. */
export const clock = (): Clock => current

export const setClock = (next: Clock | null) => {
  current = next ?? systemClock
}
