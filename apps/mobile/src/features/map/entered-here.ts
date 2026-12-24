import { hasEnteredHere } from '@/lib/local-db/entered-here'

export interface EnteredHereView {
  count: number
  active: boolean
  text: string
}

/**
 * What the details drawer shows for "N have entered here". The number always comes from the server and
 * ignores entries still waiting to be sent, so a waiting entry can make the icon active before the number
 * changes. The icon is a display only (FR-035).
 */
export function enteredHereView(input: {
  serverCount: number
  serverSays: boolean | undefined
  localEntry: boolean
  isAdmin: boolean
}): EnteredHereView {
  const { serverCount: count } = input
  return {
    count,
    active: hasEnteredHere(input),
    text: `${count} ${count === 1 ? 'has' : 'have'} entered here`,
  }
}
