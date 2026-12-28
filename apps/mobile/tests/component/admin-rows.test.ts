// What each kind of person sees on a list row (US7 scenarios 1 to 3).
import type { ListItem } from '@poopal/shared'
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, test } from 'vitest'
import LocationsListDrawer from '../../src/features/map/LocationsListDrawer.vue'

const mounted: ReturnType<typeof mount>[] = []
const find = (selector: string) =>
  Array.from(document.body.querySelectorAll(selector)).map((el) => new DOMWrapper(el))
const one = (selector: string) => document.body.querySelector<HTMLElement>(selector)

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const votes = { voteCount: 2, myVote: null, isOwn: false }
const items: ListItem[] = [
  { id: id(1), addressText: 'Waiting one', status: 'pending', lat: 1, lng: 1, ...votes },
  { id: id(2), addressText: 'Already approved', status: 'approved', lat: 1, lng: 1, ...votes },
  {
    id: id(3),
    addressText: 'Already disapproved',
    status: 'disapproved',
    lat: 1,
    lng: 1,
    ...votes,
  },
  { id: id(4), addressText: 'Waiting two', status: 'pending', lat: 1, lng: 1, ...votes },
]

async function open(props: Record<string, unknown> = {}) {
  const wrapper = mount(LocationsListDrawer, {
    props: {
      open: true,
      items,
      status: 'ready',
      hasMore: false,
      moreFailed: false,
      selectedId: null,
      details: null,
      detailsProblem: null,
      isAdmin: true,
      ...props,
    },
    attachTo: document.body,
    global: { stubs: { PinMap: { template: '<div />' } } },
  })
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

const row = (n: number) => document.body.querySelector<HTMLElement>(`[data-id="${id(n)}"]`)!
const approve = (n: number) => row(n).querySelector<HTMLElement>('[data-testid="approve-button"]')
const disapprove = (n: number) =>
  row(n).querySelector<HTMLElement>('[data-testid="disapprove-button"]')

afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
})

describe('an admin (scenarios 1 and 2)', () => {
  test('a pending row has a check and an X, named for the location, in place of a status label', async () => {
    await open()
    for (const n of [1, 4]) {
      expect(approve(n)!.getAttribute('aria-label')).toBe(
        `Approve ${n === 1 ? 'Waiting one' : 'Waiting two'}`,
      )
      expect(disapprove(n)!.getAttribute('aria-label')).toBe(
        `Disapprove ${n === 1 ? 'Waiting one' : 'Waiting two'}`,
      )
      expect(row(n).querySelector('[data-testid="row-status"]')).toBeNull()
    }
  })

  test('a decided row has only its status label', async () => {
    await open()
    for (const [n, label] of [
      [2, 'Approved'],
      [3, 'Disapproved'],
    ] as const) {
      expect(approve(n)).toBeNull()
      expect(disapprove(n)).toBeNull()
      expect(row(n).querySelector('[data-testid="row-status"]')!.textContent).toBe(label)
    }
  })

  test('each row reads icon, then text, then the buttons or the label', async () => {
    await open()
    const order = (n: number) =>
      Array.from(
        row(n).querySelectorAll(
          'svg, [data-testid="row-text"], [data-testid="row-status"], [data-testid$="-button"]',
        ),
      ).map((el) => el.getAttribute('data-testid') ?? 'icon')
    expect(order(1)).toEqual([
      'icon',
      'row-text',
      'approve-button',
      'icon',
      'disapprove-button',
      'icon',
    ])
    expect(order(2)).toEqual(['icon', 'row-text', 'row-status'])
  })

  test('long text still gets an ellipsis, and the buttons keep their size', async () => {
    await open({
      items: [{ ...items[0]!, addressText: 'A very long place name '.repeat(20) }],
    })
    expect(one('[data-testid="row-text"]')!.className).toContain('truncate')
    expect(approve(1)!.className).toContain('shrink-0')
    expect(disapprove(1)!.className).toContain('shrink-0')
  })

  test('the buttons are big enough to tap', async () => {
    await open()
    expect(approve(1)!.className).toMatch(/touch-target|size-11|size-12/)
  })

  test('tapping check or X asks for a review of that row and opens no details', async () => {
    const wrapper = await open()
    approve(1)!.click()
    disapprove(4)!.click()
    expect(wrapper.emitted('review')).toEqual([
      [id(1), 'approve'],
      [id(4), 'disapprove'],
    ])
    expect(wrapper.emitted('select')).toBeUndefined()
  })

  test('tapping the row itself still opens the details', async () => {
    const wrapper = await open()
    row(1).querySelector<HTMLElement>('[data-testid="row-open"]')!.click()
    expect(wrapper.emitted('select')?.[0]).toEqual([id(1)])
    expect(wrapper.emitted('review')).toBeUndefined()
  })

  test('buttons are off while a decision for that row is being sent', async () => {
    await open({ deciding: id(1) })
    expect((approve(1) as HTMLButtonElement).disabled).toBe(true)
    expect((disapprove(1) as HTMLButtonElement).disabled).toBe(true)
    expect((approve(4) as HTMLButtonElement).disabled).toBe(false)
  })
})

describe('everyone else (scenario 3)', () => {
  test.each([false, undefined])('never sees a check or an X (isAdmin = %s)', async (isAdmin) => {
    await open({ isAdmin })
    expect(find('[data-testid="approve-button"]')).toHaveLength(0)
    expect(find('[data-testid="disapprove-button"]')).toHaveLength(0)
    // A person's own pending suggestion shows a label instead.
    expect(row(1).querySelector('[data-testid="row-status"]')!.textContent).toBe('Pending')
  })
})

describe('votes in an admin’s list (FR-052c)', () => {
  test('every row shows its vote count, and no vote buttons', async () => {
    await open()
    expect(find('[data-testid="vote-count"]').map((c) => c.text())).toEqual(['2', '2', '2', '2'])
    expect(find('[data-testid="upvote"]')).toHaveLength(0)
    expect(find('[data-testid="downvote"]')).toHaveLength(0)
  })

  test('the count sits beside the check and X on a pending row', async () => {
    await open()
    expect(row(1).querySelector('[data-testid="vote-count"]')).not.toBeNull()
    expect(approve(1)).not.toBeNull()
  })
})
