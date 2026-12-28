// @vitest-environment node
// The vote rules the list follows on the device (FR-052a, FR-052b).
import type { ListItem } from '@poopal/shared'
import { describe, expect, test } from 'vitest'
import { canVote, nextVote, withVote } from '../../src/features/map/votes'

const item = (over: Partial<ListItem> = {}): ListItem => ({
  id: '00000000-0000-4000-8000-000000000001',
  addressText: 'Toilet',
  status: 'pending',
  lat: 14.6,
  lng: 121,
  voteCount: 0,
  myVote: null,
  isOwn: false,
  ...over,
})

describe('what a tap sends (scenario 11)', () => {
  test('a tap with no vote yet sets that vote', () => {
    expect(nextVote(null, 'up')).toBe('up')
    expect(nextVote(null, 'down')).toBe('down')
  })

  test('tapping the chosen button again takes the vote back', () => {
    expect(nextVote('up', 'up')).toBe('none')
    expect(nextVote('down', 'down')).toBe('none')
  })

  test('tapping the other button switches the vote', () => {
    expect(nextVote('up', 'down')).toBe('down')
    expect(nextVote('down', 'up')).toBe('up')
  })
})

describe('the row right after a tap, before the server answers (FR-052a)', () => {
  test('an upvote adds one and a downvote takes one away', () => {
    expect(withVote(item({ voteCount: 2 }), 'up')).toMatchObject({ voteCount: 3, myVote: 'up' })
    expect(withVote(item({ voteCount: 2 }), 'down')).toMatchObject({
      voteCount: 1,
      myVote: 'down',
    })
  })

  test('taking a vote back undoes it', () => {
    expect(withVote(item({ voteCount: 3, myVote: 'up' }), 'none')).toMatchObject({
      voteCount: 2,
      myVote: null,
    })
    expect(withVote(item({ voteCount: -1, myVote: 'down' }), 'none')).toMatchObject({
      voteCount: 0,
      myVote: null,
    })
  })

  test('switching moves the count by two', () => {
    expect(withVote(item({ voteCount: 1, myVote: 'up' }), 'down')).toMatchObject({
      voteCount: -1,
      myVote: 'down',
    })
  })

  test('sending the vote the row already has changes nothing', () => {
    expect(withVote(item({ voteCount: 4, myVote: 'up' }), 'up')).toMatchObject({
      voteCount: 4,
      myVote: 'up',
    })
  })
})

describe('who can vote on a row (FR-052b, FR-052c)', () => {
  const regular = { signedIn: true, admin: false }

  test('a signed-in regular user can vote on someone else’s pending suggestion', () => {
    expect(canVote(item(), regular)).toBe(true)
  })

  test('on their own suggestion too, like anyone (Update 10)', () => {
    expect(canVote(item({ isOwn: true }), regular)).toBe(true)
  })

  test('not on one that was decided', () => {
    expect(canVote(item({ status: 'approved' }), regular)).toBe(false)
    expect(canVote(item({ status: 'disapproved' }), regular)).toBe(false)
  })

  test('never as an admin or signed out', () => {
    expect(canVote(item(), { signedIn: true, admin: true })).toBe(false)
    expect(canVote(item(), { signedIn: false, admin: false })).toBe(false)
  })
})
