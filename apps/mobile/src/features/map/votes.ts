import type { ListItem, MyVote, VoteChoice } from '@poopal/shared'

const weight = (vote: MyVote) => (vote === 'up' ? 1 : vote === 'down' ? -1 : 0)

/** What a tap on a vote button sends: the vote, or `none` when it is the vote already chosen (FR-052a). */
export const nextVote = (current: MyVote, tapped: 'up' | 'down'): VoteChoice =>
  current === tapped ? 'none' : tapped

/** The row as it looks right after the tap, before the server answers. */
export function withVote(item: ListItem, choice: VoteChoice): ListItem {
  const myVote: MyVote = choice === 'none' ? null : choice
  return { ...item, myVote, voteCount: item.voteCount - weight(item.myVote) + weight(myVote) }
}

/**
 * Whether this viewer may vote on the row: signed in, not an admin, not their own suggestion, and only
 * while it waits for review (FR-052b, FR-052c).
 */
export const canVote = (item: ListItem, viewer: { signedIn: boolean; admin: boolean }) =>
  viewer.signedIn && !viewer.admin && !item.isOwn && item.status === 'pending'
