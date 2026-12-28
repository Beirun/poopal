// A regular user's upvote or downvote on a suggestion waiting for review (FR-052a to FR-052d).
// The vote is written under a lock on the location row, which an admin's decision also takes when it
// updates the row, so a vote and a decision never cross: whichever comes second sees the other.
import type { Role, VoteChoice, VoteResult } from '@poopal/shared'
import { sql } from 'drizzle-orm'
import type { Db } from '../db/client'
import { AppError } from '../lib/errors'
import { voteName } from './locations'
import { publishEvent } from './realtime'

type Target = { status: string; submitted_by: string | null }

/**
 * Sets, switches, or takes back the voter's vote and returns the new count. Throws `forbidden` for an
 * admin or the suggestion's own submitter, `not_found` for an unknown location, and `already_decided`
 * once the location is no longer pending. The new count is announced to every signed-in viewer.
 */
export async function castVote(
  db: Db,
  voter: { id: string; role: Role },
  id: string,
  choice: VoteChoice,
): Promise<VoteResult> {
  if (voter.role === 'admin') throw new AppError('forbidden', 'Admins decide instead of voting')
  return db.transaction(async (tx) => {
    const rows = (await tx.execute(sql`
      select status, submitted_by from toilet_location where id = ${id}::uuid for update
    `)) as unknown as Target[]
    const target = rows[0]
    if (!target) throw new AppError('not_found', 'That suggestion does not exist')
    if (target.submitted_by === voter.id)
      throw new AppError('forbidden', 'You cannot vote on your own suggestion')
    if (target.status !== 'pending')
      throw new AppError('already_decided', 'This one was already decided, so voting has ended')

    if (choice === 'none') {
      await tx.execute(sql`
        delete from location_vote where location_id = ${id}::uuid and user_id = ${voter.id}
      `)
    } else {
      const value = choice === 'up' ? 1 : -1
      await tx.execute(sql`
        insert into location_vote (location_id, user_id, value)
        values (${id}::uuid, ${voter.id}, ${value})
        on conflict (location_id, user_id) do update set value = excluded.value, updated_at = now()
      `)
    }

    const [count] = (await tx.execute(sql`
      select coalesce(sum(value), 0)::int as vote_count from location_vote where location_id = ${id}::uuid
    `)) as unknown as { vote_count: number }[]
    const voteCount = Number(count?.vote_count ?? 0)
    await publishEvent(tx, {
      type: 'location.voted',
      data: { id, voteCount },
      to: { signedIn: true },
    })
    return { id, voteCount, myVote: voteName(choice === 'up' ? 1 : choice === 'down' ? -1 : null) }
  })
}
