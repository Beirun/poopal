// The details view inside the list drawer, and going back to the list (US6 scenarios 5 and 6).
import type { ListItem, LocationDetails } from '@poopal/shared'
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { defineComponent, h } from 'vue'

// MapLibre needs WebGL, which the test environment lacks, so the small map is a stub that shows what it was given.
vi.mock('../../src/features/map/PinMap.vue', () => ({
  default: defineComponent({
    name: 'PinMapStub',
    props: { lat: { type: Number, required: true }, lng: { type: Number, required: true } },
    setup: (props) => () =>
      h('div', { 'data-testid': 'pin-map', 'data-lat': props.lat, 'data-lng': props.lng }),
  }),
}))
const { default: LocationsListDrawer } =
  await import('../../src/features/map/LocationsListDrawer.vue')

const mounted: ReturnType<typeof mount>[] = []
const find = (selector: string) =>
  Array.from(document.body.querySelectorAll(selector)).map((el) => new DOMWrapper(el))
const one = (selector: string) => document.body.querySelector<HTMLElement>(selector)

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const items: ListItem[] = [1, 2, 3].map((n) => ({
  id: id(n),
  addressText: `Toilet number ${n}`,
  status: 'approved',
  voteCount: 0,
  myVote: null,
  isOwn: false,
  lat: 14.6,
  lng: 121,
}))
const details = (over: Partial<LocationDetails> = {}): LocationDetails => ({
  id: id(2),
  lat: 14.61234,
  lng: 121.04321,
  addressText: 'Toilet number 2',
  hasBidet: true,
  floorNumber: 3,
  nearby: 'Next to the food court',
  otherDetails: 'Key at the desk',
  status: 'approved',
  photos: [{ id: 'p1', url: 'http://localhost:9000/p1.jpg' }],
  enteredHereCount: 4,
  viewerHasEntered: false,
  createdAt: '2026-12-24T00:00:00.000Z',
  ...over,
})

type Props = Partial<InstanceType<typeof LocationsListDrawer>['$props']>
async function open(props: Props = {}) {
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
      ...props,
    },
    attachTo: document.body,
  })
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
})

describe('the details (scenario 5)', () => {
  test('shows the small map with the pin, and every answer', async () => {
    await open({ selectedId: id(2), details: details() })
    const map = one('[data-testid="pin-map"]')!
    expect(map.getAttribute('data-lat')).toBe('14.61234')
    expect(map.getAttribute('data-lng')).toBe('121.04321')
    const text = one('[data-testid="list-details"]')!.textContent!
    expect(text).toContain('Toilet number 2')
    expect(text).toContain('Has a bidet')
    expect(text).toContain('Floor 3')
    expect(text).toContain('Next to the food court')
    expect(text).toContain('Key at the desk')
    expect(one('[data-testid="details-status"]')!.textContent).toBe('Approved')
    expect(one('img[alt="Photo of the toilet"]')!.getAttribute('src')).toBe(
      'http://localhost:9000/p1.jpg',
    )
  })

  test('says so when there is no bidet, and leaves out answers that were not given', async () => {
    await open({
      selectedId: id(2),
      details: details({
        hasBidet: false,
        floorNumber: null,
        nearby: null,
        otherDetails: null,
        photos: [],
      }),
    })
    const text = one('[data-testid="list-details"]')!.textContent!
    expect(text).toContain('No bidet')
    expect(text).not.toMatch(/Floor|Nearby|Other details/)
    expect(one('img')).toBeNull()
  })

  test.each([
    ['pending', 'Pending'],
    ['disapproved', 'Disapproved'],
  ] as const)('a %s location says %s', async (status, label) => {
    await open({ selectedId: id(2), details: details({ status }) })
    expect(one('[data-testid="details-status"]')!.textContent).toBe(label)
  })

  test('the list is out of sight while the details are shown', async () => {
    await open({ selectedId: id(2), details: details() })
    const list = one('[data-testid="list-view"]')!
    expect(
      list.hasAttribute('hidden') || list.getAttribute('style')?.includes('display: none'),
    ).toBe(true)
    expect(list.getAttribute('aria-hidden')).toBe('true')
  })

  test('while loading it shows the title the row had and no map yet', async () => {
    await open({ selectedId: id(2), details: null, detailsProblem: 'loading' })
    expect(one('[data-testid="list-details"]')!.textContent).toContain('Loading')
    expect(one('[data-testid="pin-map"]')).toBeNull()
  })

  test.each([
    ['gone', /no longer available/i],
    ['offline', /offline/i],
  ] as const)('a location that is %s says so', async (problem, message) => {
    await open({ selectedId: id(2), detailsProblem: problem })
    expect(one('[role="alert"]')!.textContent).toMatch(message)
  })
})

describe('going back (scenario 6)', () => {
  test('the back button asks to return, whatever the details are doing', async () => {
    const wrapper = await open({ selectedId: id(2), details: null, detailsProblem: 'loading' })
    one('button[aria-label="Back"]')!.click()
    expect(wrapper.emitted('back')).toHaveLength(1)
  })

  test('the list comes back at the scroll position it was left at', async () => {
    const wrapper = await open()
    const scroller = one('[data-testid="list-scroll"]')!
    scroller.scrollTop = 240
    await wrapper.setProps({ selectedId: id(2), details: details() })
    scroller.scrollTop = 0 // a browser may reset a hidden scroller
    await wrapper.setProps({ selectedId: null, details: null })
    await flushPromises()
    expect(one('[data-testid="list-scroll"]')!.scrollTop).toBe(240)
    expect(one('[data-testid="list-view"]')!.getAttribute('aria-hidden')).not.toBe('true')
  })

  test('the same rows are still there after coming back', async () => {
    const wrapper = await open()
    await wrapper.setProps({ selectedId: id(2), details: details() })
    await wrapper.setProps({ selectedId: null, details: null })
    expect(find('[data-testid="list-row"]')).toHaveLength(3)
  })

  test('closing the drawer from the details closes it, not just the details', async () => {
    const wrapper = await open({ selectedId: id(2), details: details() })
    document
      .querySelector('[data-slot="drawer-content"]')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(wrapper.emitted('update:open')?.[0]).toEqual([false])
  })
})
