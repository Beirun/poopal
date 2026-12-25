// What happens between tapping check or X and the decision being applied (US7; FR-054 to FR-058).
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { ApiError, NetworkError } from '../../src/lib/api-client'
import { setServices } from '../../src/lib/services'
import { reviewMessage, useReview } from '../../src/features/map/review'

const A = { id: '00000000-0000-4000-8000-00000000000a', addressText: 'City Mall' }
const B = { id: '00000000-0000-4000-8000-00000000000b', addressText: 'Plaza' }
const details = (status: string) => ({ ...A, status })

function setup(post: (path: string, body: unknown) => unknown) {
  const spy = vi.fn(async (path: string, body: unknown) => post(path, body))
  setServices({ api: { post: spy } } as never)
  return spy
}

beforeEach(() => setServices(null))

describe('asking', () => {
  test('starts with nothing open', () => {
    const review = useReview()
    expect(review.target.value).toBeNull()
  })

  test('opens for one location and action', () => {
    const review = useReview()
    expect(review.ask(A, 'approve')).toBe(true)
    expect(review.target.value).toEqual({ id: A.id, name: 'City Mall', action: 'approve' })
  })

  test('only one is open at a time: asking again changes nothing (FR-058)', () => {
    const review = useReview()
    review.ask(A, 'approve')
    expect(review.ask(B, 'disapprove')).toBe(false)
    expect(review.target.value?.id).toBe(A.id)
    expect(review.target.value?.action).toBe('approve')
  })

  test('cancel closes it and sends nothing', () => {
    const post = setup(() => details('approved'))
    const review = useReview()
    review.ask(A, 'approve')
    review.cancel()
    expect(review.target.value).toBeNull()
    expect(post).not.toHaveBeenCalled()
    expect(review.ask(B, 'approve')).toBe(true)
  })
})

describe('proceeding', () => {
  test('sends the confirmed decision to the server and reports it', async () => {
    const post = setup(() => details('approved'))
    const review = useReview()
    review.ask(A, 'approve')
    const result = await review.proceed()
    expect(post).toHaveBeenCalledWith(`/v1/locations/${A.id}/decision`, { decision: 'approve' })
    expect(result).toEqual({ kind: 'decided', details: details('approved') })
    expect(review.target.value).toBeNull()
    expect(review.deciding.value).toBe(false)
  })

  test('a disapproval sends disapprove', async () => {
    const post = setup(() => details('disapproved'))
    const review = useReview()
    review.ask(A, 'disapprove')
    await review.proceed()
    expect(post).toHaveBeenCalledWith(expect.any(String), { decision: 'disapprove' })
  })

  test('nothing is sent when nothing is open', async () => {
    const post = setup(() => details('approved'))
    expect(await useReview().proceed()).toBeNull()
    expect(post).not.toHaveBeenCalled()
  })

  test('a second tap while it is being sent does not send it twice', async () => {
    let finish: (v: unknown) => void = () => {}
    const post = setup(() => new Promise((resolve) => (finish = resolve)))
    const review = useReview()
    review.ask(A, 'approve')
    const first = review.proceed()
    expect(review.deciding.value).toBe(true)
    expect(await review.proceed()).toBeNull()
    finish(details('approved'))
    await first
    expect(post).toHaveBeenCalledTimes(1)
  })

  test('cancel is ignored while the decision is being sent', async () => {
    let finish: (v: unknown) => void = () => {}
    setup(() => new Promise((resolve) => (finish = resolve)))
    const review = useReview()
    review.ask(A, 'approve')
    const sending = review.proceed()
    review.cancel()
    expect(review.target.value).not.toBeNull()
    finish(details('approved'))
    await sending
    expect(review.target.value).toBeNull()
  })

  test.each([
    [new ApiError('already_decided', 409, 'x'), 'already_decided'],
    [new ApiError('not_found', 404, 'x'), 'gone'],
    [new ApiError('forbidden', 403, 'x'), 'forbidden'],
    [new ApiError('unauthenticated', 401, 'x'), 'forbidden'],
    [new NetworkError(), 'offline'],
    [new Error('boom'), 'offline'],
  ])('%s is reported as %s, and the dialog closes', async (error, kind) => {
    setup(() => {
      throw error
    })
    const review = useReview()
    review.ask(A, 'approve')
    expect(await review.proceed()).toEqual({ kind })
    expect(review.target.value).toBeNull()
    expect(review.deciding.value).toBe(false)
  })

  test('another one can be asked about afterwards', async () => {
    setup(() => details('approved'))
    const review = useReview()
    review.ask(A, 'approve')
    await review.proceed()
    expect(review.ask(B, 'approve')).toBe(true)
  })
})

describe('force closing (signing out)', () => {
  test('closes even while open, and leaves nothing pending', () => {
    const review = useReview()
    review.ask(A, 'approve')
    review.close()
    expect(review.target.value).toBeNull()
  })
})

describe('what the user is told', () => {
  test('already decided and offline have their own words, and a success has none', () => {
    expect(reviewMessage({ kind: 'already_decided' })).toMatch(/already decided/i)
    expect(reviewMessage({ kind: 'offline' })).toMatch(/offline|connection/i)
    expect(reviewMessage({ kind: 'gone' })).toMatch(/no longer/i)
    expect(reviewMessage({ kind: 'forbidden' })).toMatch(/admin/i)
    expect(reviewMessage({ kind: 'decided', details: {} as never })).toBeNull()
  })
})
