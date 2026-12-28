// The data behind the locations list: pages, details, and keeping both current (US6 scenarios 1, 5, 6, 7, and 8).
import type { ListItem, LocationDetails } from '@poopal/shared'
import { effectScope, nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { ApiError, NetworkError } from '../../src/lib/api-client'
import {
  notifyListChanged,
  notifyLocationsChanged,
  notifyVoteCount,
  resetLocationsSignal,
} from '../../src/lib/locations-signal'
import { setServices } from '../../src/lib/services'
import { useLocationsList } from '../../src/features/map/use-list'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const item = (
  n: number,
  status: ListItem['status'] = 'approved',
  over: Partial<ListItem> = {},
): ListItem => ({
  id: id(n),
  addressText: `Toilet ${n}`,
  status,
  lat: 14.6,
  lng: 121,
  voteCount: 0,
  myVote: null,
  isOwn: false,
  ...over,
})
const details = (n: number, status: LocationDetails['status'] = 'approved'): LocationDetails => ({
  id: id(n),
  lat: 14.6,
  lng: 121,
  addressText: `Toilet ${n}`,
  hasBidet: true,
  floorNumber: 1,
  nearby: null,
  otherDetails: null,
  status,
  photos: [],
  enteredHereCount: 0,
  viewerHasEntered: false,
  createdAt: '2026-12-24T00:00:00.000Z',
})

type Page = { items: ListItem[]; nextCursor: string | null }
const scopes: ReturnType<typeof effectScope>[] = []

/** The list on a fake server. `pages` are handed out in order; the last one repeats. */
function setup(
  pages: Page[],
  options: {
    detail?: (n: string) => unknown
    failList?: () => boolean
    put?: (path: string, body: unknown) => Promise<unknown>
  } = {},
) {
  let served = 0
  const get = vi.fn(async (path: string) => {
    if (path.startsWith('/v1/locations/list')) {
      if (options.failList?.()) throw new NetworkError()
      return pages[Math.min(served++, pages.length - 1)]
    }
    const last = path.split('/').pop()!
    if (options.detail) return options.detail(last)
    return details(Number(last.slice(-12)))
  })
  const put = vi.fn(options.put ?? (async () => ({})))
  setServices({ api: { get, put } } as never)
  const scope = effectScope()
  scopes.push(scope)
  const list = scope.run(() => useLocationsList())!
  return { list, get, put }
}

beforeEach(() => resetLocationsSignal())
afterEach(() => {
  for (const scope of scopes.splice(0)) scope.stop()
  setServices(null)
})

describe('opening the list (scenarios 1 and 8)', () => {
  test('starts empty and idle, and asks for nothing until it is opened', () => {
    const { list, get } = setup([{ items: [item(1)], nextCursor: null }])
    expect(list.status.value).toBe('idle')
    expect(list.items.value).toEqual([])
    expect(get).not.toHaveBeenCalled()
  })

  test('opening loads the first page, newest first as the server sends it', async () => {
    const { list, get } = setup([{ items: [item(2), item(1)], nextCursor: null }])
    const opened = list.open()
    expect(list.status.value).toBe('loading')
    await opened
    expect(list.status.value).toBe('ready')
    expect(list.items.value.map((i) => i.id)).toEqual([id(2), id(1)])
    expect(list.hasMore.value).toBe(false)
    expect(get).toHaveBeenCalledWith('/v1/locations/list?limit=50')
  })

  test('nothing to show is a ready list with no rows', async () => {
    const { list } = setup([{ items: [], nextCursor: null }])
    await list.open()
    expect(list.status.value).toBe('ready')
    expect(list.items.value).toEqual([])
  })

  test('being offline leaves a state the user can retry from', async () => {
    let fail = true
    const { list } = setup([{ items: [item(1)], nextCursor: null }], { failList: () => fail })
    await list.open()
    expect(list.status.value).toBe('offline')
    fail = false
    await list.open()
    expect(list.status.value).toBe('ready')
    expect(list.items.value).toHaveLength(1)
  })

  test('opening again starts from the first page, with no leftover rows', async () => {
    const { list } = setup([
      { items: [item(2), item(1)], nextCursor: 'c1' },
      { items: [item(9)], nextCursor: null },
    ])
    await list.open()
    await list.open()
    expect(list.items.value.map((i) => i.id)).toEqual([id(9)])
  })
})

describe('paging', () => {
  test('load more appends the next page with the cursor the server gave', async () => {
    const { list, get } = setup([
      { items: [item(3), item(2)], nextCursor: 'abc def' },
      { items: [item(1)], nextCursor: null },
    ])
    await list.open()
    expect(list.hasMore.value).toBe(true)
    await list.loadMore()
    expect(list.items.value.map((i) => i.id)).toEqual([id(3), id(2), id(1)])
    expect(list.hasMore.value).toBe(false)
    expect(get).toHaveBeenLastCalledWith('/v1/locations/list?limit=50&cursor=abc%20def')
  })

  test('a second load more while one is running does not ask twice', async () => {
    const { list, get } = setup([
      { items: [item(2)], nextCursor: 'c1' },
      { items: [item(1)], nextCursor: null },
    ])
    await list.open()
    const first = list.loadMore()
    const second = list.loadMore()
    await Promise.all([first, second])
    expect(get).toHaveBeenCalledTimes(2)
    expect(list.items.value).toHaveLength(2)
  })

  test('load more with no cursor does nothing', async () => {
    const { list, get } = setup([{ items: [item(1)], nextCursor: null }])
    await list.open()
    await list.loadMore()
    expect(get).toHaveBeenCalledTimes(1)
  })

  test('a failed load more keeps the rows and leaves the button to try again', async () => {
    let fail = false
    const { list } = setup(
      [
        { items: [item(2)], nextCursor: 'c1' },
        { items: [item(1)], nextCursor: null },
      ],
      { failList: () => fail },
    )
    await list.open()
    fail = true
    await list.loadMore()
    expect(list.items.value).toHaveLength(1)
    expect(list.hasMore.value).toBe(true)
    expect(list.status.value).toBe('ready')
    expect(list.moreFailed.value).toBe(true)
    fail = false
    await list.loadMore()
    expect(list.items.value).toHaveLength(2)
    expect(list.moreFailed.value).toBe(false)
  })
})

describe('details and back (scenarios 5 and 6)', () => {
  test('selecting a row loads that location and back clears it', async () => {
    const { list, get } = setup([{ items: [item(1)], nextCursor: null }])
    await list.open()
    const selecting = list.select(id(1))
    expect(list.selectedId.value).toBe(id(1))
    expect(list.detailsProblem.value).toBe('loading')
    await selecting
    expect(list.details.value?.id).toBe(id(1))
    expect(list.detailsProblem.value).toBeNull()
    expect(get).toHaveBeenCalledWith(`/v1/locations/${id(1)}`)
    list.back()
    expect(list.selectedId.value).toBeNull()
    expect(list.details.value).toBeNull()
    expect(list.items.value).toHaveLength(1)
  })

  test('a location that is gone says so, and one that cannot load says offline', async () => {
    const { list } = setup([{ items: [item(1)], nextCursor: null }], {
      detail: (n) => {
        if (n.endsWith('1')) throw new ApiError('not_found', 404, 'gone')
        throw new NetworkError()
      },
    })
    await list.open()
    await list.select(id(1))
    expect(list.detailsProblem.value).toBe('gone')
    await list.select(id(2))
    expect(list.detailsProblem.value).toBe('offline')
  })

  test('an answer for a row the user already left is ignored', async () => {
    let release: (value: unknown) => void = () => {}
    const { list } = setup([{ items: [item(1)], nextCursor: null }], {
      detail: () => new Promise((resolve) => (release = resolve)),
    })
    await list.open()
    const selecting = list.select(id(1))
    list.back()
    release(details(1))
    await selecting
    expect(list.details.value).toBeNull()
    expect(list.selectedId.value).toBeNull()
  })

  test('closing the list clears everything but remembers nothing stale', async () => {
    const { list } = setup([{ items: [item(1)], nextCursor: null }])
    await list.open()
    await list.select(id(1))
    list.close()
    expect(list.selectedId.value).toBeNull()
    expect(list.details.value).toBeNull()
  })
})

describe('staying current while open (scenario 7; T121)', () => {
  test('a status change reaches the open list', async () => {
    const { list, get } = setup([
      { items: [item(1, 'pending')], nextCursor: null },
      { items: [item(1, 'approved')], nextCursor: null },
    ])
    await list.open()
    expect(list.items.value[0]!.status).toBe('pending')
    notifyLocationsChanged()
    await vi.waitFor(() => expect(list.items.value[0]!.status).toBe('approved'))
    expect(get).toHaveBeenCalledTimes(2)
  })

  test('a new suggestion reaches it too', async () => {
    const { list } = setup([
      { items: [item(1)], nextCursor: null },
      { items: [item(2, 'pending'), item(1)], nextCursor: null },
    ])
    await list.open()
    notifyListChanged()
    await vi.waitFor(() => expect(list.items.value).toHaveLength(2))
  })

  test('a refresh keeps the rows on screen until the new ones arrive', async () => {
    let release: (value: Page) => void = () => {}
    let calls = 0
    const get = vi.fn(async (path: string) => {
      if (!path.startsWith('/v1/locations/list')) return details(1)
      calls += 1
      if (calls === 1) return { items: [item(1)], nextCursor: null }
      return new Promise<Page>((resolve) => (release = resolve))
    })
    setServices({ api: { get } } as never)
    const scope = effectScope()
    scopes.push(scope)
    const list = scope.run(() => useLocationsList())!
    await list.open()
    notifyListChanged()
    await nextTick()
    expect(list.items.value).toHaveLength(1)
    expect(list.status.value).toBe('ready')
    release({ items: [item(2), item(1)], nextCursor: null })
    await vi.waitFor(() => expect(list.items.value).toHaveLength(2))
  })

  test('a refresh keeps as many rows as the user had paged in', async () => {
    const many = Array.from({ length: 60 }, (_, n) => item(n + 1))
    const { list, get } = setup([
      { items: many.slice(0, 50), nextCursor: 'c1' },
      { items: many.slice(50), nextCursor: null },
      { items: many, nextCursor: null },
    ])
    await list.open()
    await list.loadMore()
    expect(list.items.value).toHaveLength(60)
    notifyListChanged()
    await vi.waitFor(() => expect(get).toHaveBeenCalledTimes(3))
    expect(get).toHaveBeenLastCalledWith('/v1/locations/list?limit=60')
  })

  test('the open details follow a status change too', async () => {
    let status: LocationDetails['status'] = 'pending'
    const { list } = setup(
      [
        { items: [item(1, 'pending')], nextCursor: null },
        { items: [item(1, 'approved')], nextCursor: null },
      ],
      { detail: (n) => details(Number(n.slice(-12)), status) },
    )
    await list.open()
    await list.select(id(1))
    status = 'approved'
    notifyLocationsChanged()
    await vi.waitFor(() => expect(list.details.value?.status).toBe('approved'))
  })

  test('a closed list ignores events, so it asks for nothing in the background', async () => {
    const { list, get } = setup([{ items: [item(1)], nextCursor: null }])
    await list.open()
    list.close()
    notifyLocationsChanged()
    notifyListChanged()
    await nextTick()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(get).toHaveBeenCalledTimes(1)
  })

  test('a failed refresh leaves the rows alone instead of replacing them with an error', async () => {
    let fail = false
    const { list } = setup([{ items: [item(1)], nextCursor: null }], { failList: () => fail })
    await list.open()
    fail = true
    notifyListChanged()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(list.items.value).toHaveLength(1)
    expect(list.status.value).toBe('ready')
  })
})

describe('voting (scenarios 10, 11, and 14; FR-052a)', () => {
  const pendingRow = (over: Partial<ListItem> = {}) => item(1, 'pending', over)

  test('a vote shows on the row at once, then takes the server’s count', async () => {
    let answer!: (value: unknown) => void
    const { list, put } = setup([{ items: [pendingRow({ voteCount: 2 })], nextCursor: null }], {
      put: () => new Promise((resolve) => (answer = resolve)),
    })
    await list.open()
    const sent = list.vote(id(1), 'up')
    expect(list.items.value[0]).toMatchObject({ voteCount: 3, myVote: 'up' })
    expect(put).toHaveBeenCalledWith(`/v1/locations/${id(1)}/vote`, { vote: 'up' })
    answer({ id: id(1), voteCount: 5, myVote: 'up' })
    await sent
    expect(list.items.value[0]).toMatchObject({ voteCount: 5, myVote: 'up' })
    expect(list.voteError.value).toBe(false)
  })

  test('tapping the chosen button again sends none and takes the vote off the row', async () => {
    const { list, put } = setup(
      [{ items: [pendingRow({ voteCount: 1, myVote: 'up' })], nextCursor: null }],
      { put: async () => ({ id: id(1), voteCount: 0, myVote: null }) },
    )
    await list.open()
    await list.vote(id(1), 'none')
    expect(put).toHaveBeenCalledWith(`/v1/locations/${id(1)}/vote`, { vote: 'none' })
    expect(list.items.value[0]).toMatchObject({ voteCount: 0, myVote: null })
  })

  test('a vote that cannot be sent goes back to what it was, and says so', async () => {
    const { list } = setup([{ items: [pendingRow({ voteCount: 2 })], nextCursor: null }], {
      put: async () => {
        throw new NetworkError()
      },
    })
    await list.open()
    await list.vote(id(1), 'down')
    expect(list.items.value[0]).toMatchObject({ voteCount: 2, myVote: null })
    expect(list.voteError.value).toBe(true)
    list.dismissVoteError()
    expect(list.voteError.value).toBe(false)
  })

  test('a vote on a suggestion that was just decided is undone, and the list is read again', async () => {
    const { list, get } = setup(
      [
        { items: [pendingRow({ voteCount: 2 })], nextCursor: null },
        { items: [item(1, 'approved', { voteCount: 2 })], nextCursor: null },
      ],
      {
        put: async () => {
          throw new ApiError('already_decided', 409, 'Decided')
        },
      },
    )
    await list.open()
    await list.vote(id(1), 'up')
    await vi.waitFor(() => expect(list.items.value[0]?.status).toBe('approved'))
    expect(list.items.value[0]).toMatchObject({ voteCount: 2, myVote: null })
    expect(get).toHaveBeenCalledTimes(2)
  })

  test('another person’s vote changes the count and leaves this user’s own vote alone', async () => {
    const { list } = setup([
      { items: [pendingRow({ voteCount: 1, myVote: 'up' }), item(2)], nextCursor: null },
    ])
    await list.open()
    notifyVoteCount(id(1), 4)
    await nextTick()
    expect(list.items.value[0]).toMatchObject({ voteCount: 4, myVote: 'up' })
    expect(list.items.value[1]).toMatchObject({ voteCount: 0 })
  })

  test('a vote on a row that is not in the list sends nothing', async () => {
    const { list, put } = setup([{ items: [pendingRow()], nextCursor: null }])
    await list.open()
    await list.vote(id(9), 'up')
    expect(put).not.toHaveBeenCalled()
  })
})
