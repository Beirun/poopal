// The locations list drawer (US6 scenarios 1, 3, 4, and 8).
import type { ListItem } from '@poopal/shared'
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, test } from 'vitest'
import LocationsListDrawer from '../../src/features/map/LocationsListDrawer.vue'

const mounted: ReturnType<typeof mount>[] = []
const find = (selector: string) =>
  Array.from(document.body.querySelectorAll(selector)).map((el) => new DOMWrapper(el))
const one = (selector: string) => document.body.querySelector<HTMLElement>(selector)

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const row = (n: number, over: Partial<ListItem> = {}): ListItem => ({
  id: id(n),
  addressText: `Toilet number ${n}`,
  status: 'pending',
  lat: 14.6,
  lng: 121,
  voteCount: 0,
  myVote: null,
  isOwn: false,
  ...over,
})

type Props = Partial<InstanceType<typeof LocationsListDrawer>['$props']>
async function open(props: Props = {}) {
  const wrapper = mount(LocationsListDrawer, {
    props: {
      open: true,
      items: [row(1), row(2), row(3)],
      status: 'ready',
      hasMore: false,
      moreFailed: false,
      selectedId: null,
      details: null,
      detailsProblem: null,
      ...props,
    },
    attachTo: document.body,
    global: { stubs: { PinMap: { template: '<div data-testid="pin-map" />' } } },
  })
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
})

describe('opening (scenario 1)', () => {
  test('covers the whole screen and says what it is', async () => {
    await open()
    const content = one('[data-slot="drawer-content"]')!
    expect(content.className).toContain('h-dvh')
    expect(content.className).toContain('rounded-none')
    expect(one('[data-slot="drawer-title"]')!.textContent?.trim()).toBe('User Suggested Locations')
  })

  test('is not there while closed', async () => {
    await open({ open: false })
    expect(one('[data-slot="drawer-content"]')).toBeNull()
  })

  test('has no X button, and Escape asks to close (FR-004c)', async () => {
    const wrapper = await open()
    expect(one('button[aria-label="Close"]')).toBeNull()
    document
      .querySelector('[data-slot="drawer-content"]')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(wrapper.emitted('update:open')?.[0]).toEqual([false])
  })
})

describe('rows (scenario 3)', () => {
  test('each row has a toilet icon, then the text, and no status label (FR-050)', async () => {
    await open()
    const rows = find('[data-testid="list-row"]')
    expect(rows).toHaveLength(3)
    const first = rows[0]!.element as HTMLElement
    const kids = Array.from(
      first
        .querySelector('[data-testid="row-open"]')!
        .querySelectorAll('svg, [data-testid="row-text"]'),
    )
    expect(kids.map((k) => k.getAttribute('data-testid') ?? k.tagName.toLowerCase())).toEqual([
      'svg',
      'row-text',
    ])
    expect(first.querySelector('[data-testid="row-text"]')!.textContent).toBe('Toilet number 1')
    expect(find('[data-testid="row-status"]')).toHaveLength(0)
  })

  test('the row is named by its location for a screen reader', async () => {
    await open()
    expect(find('[data-testid="row-open"]')[1]!.attributes('aria-label')).toBe('Toilet number 2')
  })

  test('a tap on a row asks for that location', async () => {
    const wrapper = await open()
    ;(find('[data-testid="row-open"]')[1]!.element as HTMLElement).click()
    expect(wrapper.emitted('select')?.[0]).toEqual([id(2)])
  })
})

describe('long text (scenario 4)', () => {
  const long = 'A very long place name '.repeat(20).trim()

  test('the text is cut off on one line and the vote buttons stay whole', async () => {
    await open({ items: [row(1, { addressText: long })], signedIn: true })
    const text = one('[data-testid="row-text"]')!
    const down = one('[data-testid="downvote"]')!
    expect(text.className).toContain('truncate')
    expect(text.className).toContain('min-w-0')
    expect(text.className).not.toMatch(/whitespace-(normal|pre-wrap)|line-clamp/)
    expect(down.className).toContain('shrink-0')
    expect(text.textContent).toBe(long)
  })

  test('the row lets its text shrink instead of growing', async () => {
    await open({ items: [row(1, { addressText: long })] })
    const rowEl = one('[data-testid="list-row"]')!
    expect(rowEl.className).toContain('w-full')
    expect(rowEl.className).toContain('overflow-hidden')
  })
})

describe('what is shown before and instead of rows (scenario 8)', () => {
  test('an empty list says so, and shows no rows', async () => {
    await open({ items: [] })
    expect(one('[data-testid="list-empty"]')!.textContent).toMatch(/no suggestions are waiting/i)
    expect(one('[data-testid="list-empty"] [data-testid="empty-mascot"]')).not.toBeNull()
    expect(find('[data-testid="list-row"]')).toHaveLength(0)
  })

  test('the empty message is not shown while loading or when offline', async () => {
    await open({ items: [], status: 'loading' })
    expect(one('[data-testid="list-empty"]')).toBeNull()
    expect(one('[data-testid="list-loading"]')).not.toBeNull()
  })

  test('offline offers a way to try again', async () => {
    const wrapper = await open({ items: [], status: 'offline' })
    expect(one('[role="alert"]')!.textContent).toMatch(/offline/i)
    expect(one('[data-testid="list-empty"]')).toBeNull()
    one('[data-testid="list-retry"]')!.click()
    expect(wrapper.emitted('retry')).toHaveLength(1)
  })

  test('rows that are already loaded stay while a refresh runs', async () => {
    await open({ status: 'loading' })
    expect(find('[data-testid="list-row"]')).toHaveLength(3)
  })
})

describe('paging', () => {
  test('a Show more button appears only when there is more, and asks for it', async () => {
    const wrapper = await open({ hasMore: true })
    one('[data-testid="list-more"]')!.click()
    expect(wrapper.emitted('loadMore')).toHaveLength(1)
  })

  test('there is no button on the last page', async () => {
    await open({ hasMore: false })
    expect(one('[data-testid="list-more"]')).toBeNull()
  })

  test('a failed page says so and the button reads Try again', async () => {
    await open({ hasMore: true, moreFailed: true })
    expect(one('[data-testid="list-more"]')!.textContent).toMatch(/try again/i)
  })
})

describe('votes for a signed-in regular user (scenarios 10 to 13; FR-050, FR-052a)', () => {
  const voting = {
    signedIn: true,
    items: [
      row(1, { voteCount: 3 }),
      row(2, { voteCount: -1, myVote: 'down' }),
      row(3, { isOwn: true, voteCount: 1, myVote: 'up' }),
    ],
  }
  const inRow = (n: number, testId: string) =>
    one(`[data-id="${id(n)}"] [data-testid="${testId}"]`) as HTMLButtonElement | null

  test('a row has the icon, the text, then the count with an upvote and a downvote button', async () => {
    await open(voting)
    const first = one(`[data-id="${id(1)}"]`)!
    const order = Array.from(
      first.querySelectorAll(
        '[data-testid="row-text"], [data-testid="vote-count"], [data-testid="upvote"], [data-testid="downvote"]',
      ),
    ).map((el) => el.getAttribute('data-testid'))
    expect(order).toEqual(['row-text', 'vote-count', 'upvote', 'downvote'])
    expect(inRow(1, 'vote-count')!.textContent).toBe('3')
  })

  test('tapping upvote with no vote yet asks for an upvote', async () => {
    const wrapper = await open(voting)
    inRow(1, 'upvote')!.click()
    expect(wrapper.emitted('vote')?.[0]).toEqual([id(1), 'up'])
  })

  test('the chosen button shows as pressed, and tapping it again takes the vote back', async () => {
    const wrapper = await open(voting)
    expect(inRow(2, 'downvote')!.getAttribute('aria-pressed')).toBe('true')
    expect(inRow(2, 'upvote')!.getAttribute('aria-pressed')).toBe('false')
    inRow(2, 'downvote')!.click()
    expect(wrapper.emitted('vote')?.[0]).toEqual([id(2), 'none'])
    inRow(2, 'upvote')!.click()
    expect(wrapper.emitted('vote')?.[1]).toEqual([id(2), 'up'])
  })

  test('the user’s own suggestion shows their upvote chosen, and its buttons work like any other (scenario 12)', async () => {
    const wrapper = await open(voting)
    expect(inRow(3, 'upvote')!.disabled).toBe(false)
    expect(inRow(3, 'downvote')!.disabled).toBe(false)
    expect(inRow(3, 'upvote')!.getAttribute('aria-pressed')).toBe('true')
    inRow(3, 'downvote')!.click()
    expect(wrapper.emitted('vote')?.[0]).toEqual([id(3), 'down'])
  })

  test('the buttons are named for the location, for screen readers', async () => {
    await open(voting)
    expect(inRow(1, 'upvote')!.getAttribute('aria-label')).toBe('Upvote Toilet number 1')
    expect(inRow(1, 'downvote')!.getAttribute('aria-label')).toBe('Downvote Toilet number 1')
  })

  test('a vote that could not be saved shows a banner inside the drawer', async () => {
    const wrapper = await open({ ...voting, voteError: true })
    const banner = one('[data-testid="vote-error"]')
    expect(banner?.textContent).toMatch(/couldn.t save your vote/i)
    ;(banner!.querySelector('button[aria-label="Close"]') as HTMLElement).click()
    expect(wrapper.emitted('dismissVoteError')).toHaveLength(1)
  })
})

describe('votes for a signed-out visitor (scenario 9; FR-050)', () => {
  const inRow = (n: number, testId: string) =>
    one(`[data-id="${id(n)}"] [data-testid="${testId}"]`) as HTMLButtonElement | null
  const tooltip = () => one('[data-testid="vote-tooltip"]')

  test('the counts show with both arrows grayed out, and there is no sign-in note', async () => {
    await open({ items: [row(1, { voteCount: 4 })] })
    expect(find('[data-testid="vote-count"]').map((c) => c.text())).toEqual(['4'])
    for (const testId of ['upvote', 'downvote']) {
      expect(inRow(1, testId)!.getAttribute('aria-disabled'), testId).toBe('true')
      expect(inRow(1, testId)!.className, testId).toMatch(/opacity-/)
    }
    expect(one('[data-testid="sign-in-to-vote"]')).toBeNull()
    expect(document.body.textContent).not.toMatch(/sign in to vote on these/i)
  })

  test('tapping an arrow says Sign in to vote and sends nothing', async () => {
    const wrapper = await open({ items: [row(1)] })
    expect(tooltip()).toBeNull()
    inRow(1, 'upvote')!.click()
    await flushPromises()
    // Reka repeats the text in a hidden copy for screen readers, so the text is read as contained.
    expect(tooltip()!.textContent).toContain('Sign in to vote')
    // It is the shadcn-vue tooltip, like the add button's.
    expect(tooltip()!.getAttribute('data-slot')).toBe('tooltip-content')
    expect(wrapper.emitted('vote')).toBeUndefined()
  })

  test('the tooltip closes on a tap anywhere else', async () => {
    await open({ items: [row(1)] })
    inRow(1, 'downvote')!.click()
    await flushPromises()
    expect(tooltip()).not.toBeNull()
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await flushPromises()
    expect(tooltip()).toBeNull()
  })

  test('a signed-in user gets working arrows and no tooltip', async () => {
    const wrapper = await open({ items: [row(1)], signedIn: true })
    expect(inRow(1, 'upvote')!.getAttribute('aria-disabled')).not.toBe('true')
    inRow(1, 'upvote')!.click()
    await flushPromises()
    expect(tooltip()).toBeNull()
    expect(wrapper.emitted('vote')?.[0]).toEqual([id(1), 'up'])
  })

  test('an admin still gets no arrows', async () => {
    await open({ items: [row(1)], signedIn: true, isAdmin: true })
    expect(find('[data-testid="upvote"]')).toHaveLength(0)
  })
})
