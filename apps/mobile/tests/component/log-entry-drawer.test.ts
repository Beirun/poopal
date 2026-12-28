// The Log new entry drawer (US2 scenarios 1, 3, 4, 5, and 13; FR-014 to FR-020).
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import LogEntryDrawer from '../../src/features/logging/LogEntryDrawer.vue'
import { setServices } from '../../src/lib/services'
import { createMemoryTokenStorage } from '../../src/lib/token-storage'

const toilets = [
  {
    id: '00000000-0000-4000-8000-000000000001',
    lat: 14.6,
    lng: 121,
    addressText:
      'Plaza Lawton Public Restroom, Ermita, Manila, and a very long address that must be cut off',
    distanceMeters: 120,
  },
  {
    id: '00000000-0000-4000-8000-000000000002',
    lat: 14.6,
    lng: 121,
    addressText: 'City Mall',
    distanceMeters: 1830,
  },
]

function services(items = toilets) {
  const get = vi.fn(async (_path: string) => ({ items }))
  setServices({ tokenStorage: createMemoryTokenStorage(), api: { get }, auth: {} } as never)
  return { get }
}

const mounted: ReturnType<typeof mount>[] = []

/** The drawer renders into the page body, outside the component's own element. */
const find = (selector: string) =>
  Array.from(document.body.querySelectorAll(selector)).map((element) => new DOMWrapper(element))

async function open(props: Record<string, unknown> = {}) {
  const wrapper = mount(LogEntryDrawer, {
    props: { open: true, ...props },
    attachTo: document.body,
  })
  mounted.push(wrapper)
  await flushPromises()
  await new Promise((resolve) => setTimeout(resolve, 50))
  await flushPromises()
  return wrapper
}

const rows = (_wrapper?: unknown) => find('[role="radio"]')
const save = (_wrapper?: unknown) => find('button').find((b) => b.text() === 'Save entry')!

beforeEach(() => {
  setActivePinia(createPinia())
  window.history.replaceState({}, '', '/?pos=14.5995,120.9842')
})
afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
})

describe('the drawer', () => {
  test('covers the whole screen, asks where you are, and has no X button but a full-width Save entry button (scenario 1, FR-004c)', async () => {
    services()
    const wrapper = await open()
    const content = find('[data-slot="drawer-content"]')[0]!
    expect(content.classes().join(' ')).toMatch(/h-dvh|inset-0/)
    expect(document.body.textContent).toMatch(/where/i)
    expect(find('button[aria-label="Close"]')).toHaveLength(0)
    expect(save(wrapper).classes()).toContain('w-full')
  })

  test('lists Home, then Unpinned Location, then the nearest toilets (FR-015)', async () => {
    const { get } = services()
    const wrapper = await open()
    expect(rows(wrapper).map((row) => row.attributes('aria-label'))).toEqual([
      'Home',
      'Unpinned Location',
      toilets[0]!.addressText,
      'City Mall',
    ])
    expect(get).toHaveBeenCalledTimes(1)
    expect(String(get.mock.calls[0]?.[0])).toContain('lat=14.5995')
    expect(String(get.mock.calls[0]?.[0])).toContain('lng=120.9842')
  })

  test('a toilet row has an icon, the name cut off with an ellipsis, and its distance (scenario 3)', async () => {
    services()
    const wrapper = await open()
    const toilet = rows(wrapper)[2]!
    expect(toilet.find('svg').exists()).toBe(true)
    expect(toilet.find('.truncate').exists()).toBe(true)
    expect(toilet.text()).toContain('120 m')
    expect(rows(wrapper)[3]!.text()).toContain('1.8 km')
  })

  test('explains why only two places are listed when the toilets cannot be found', async () => {
    window.history.replaceState({}, '', '/')
    setServices({
      tokenStorage: createMemoryTokenStorage(),
      api: { get: vi.fn(async () => ({ items: [] })) },
      auth: {},
    } as never)
    Object.defineProperty(navigator, 'geolocation', { value: undefined, configurable: true })
    const wrapper = await open()
    expect(rows(wrapper)).toHaveLength(2)
    expect(document.body.textContent).toMatch(/location/i)
  })
})

describe('choosing a place', () => {
  test('Save entry is disabled until a place is chosen (scenario 4)', async () => {
    services()
    const wrapper = await open()
    expect(save(wrapper).attributes('disabled')).toBeDefined()
    await rows(wrapper)[0]!.trigger('click')
    expect(save(wrapper).attributes('disabled')).toBeUndefined()
  })

  test('only one place is selected at a time, and tapping another moves the selection (scenario 5)', async () => {
    services()
    const wrapper = await open()
    await rows(wrapper)[0]!.trigger('click')
    await rows(wrapper)[2]!.trigger('click')
    expect(rows(wrapper).map((row) => row.attributes('aria-checked'))).toEqual([
      'false',
      'false',
      'true',
      'false',
    ])
  })

  test('nothing is chosen when the drawer opens (FR-018)', async () => {
    services()
    const wrapper = await open()
    expect(rows(wrapper).every((row) => row.attributes('aria-checked') === 'false')).toBe(true)
  })
})

describe('saving and closing', () => {
  test('Save entry sends the chosen place, once, however many times it is tapped (FR-020)', async () => {
    services()
    const wrapper = await open()
    await rows(wrapper)[2]!.trigger('click')
    await save(wrapper).trigger('click')
    await save(wrapper).trigger('click')
    await save(wrapper).trigger('click')
    expect(wrapper.emitted('save')).toHaveLength(1)
    expect((wrapper.emitted('save') as unknown[][])[0]![0]).toMatchObject({
      kind: 'location',
      locationId: toilets[0]!.id,
      label: toilets[0]!.addressText,
    })
  })

  test('Home is sent with no location (FR-017)', async () => {
    services()
    const wrapper = await open()
    await rows(wrapper)[0]!.trigger('click')
    await save(wrapper).trigger('click')
    const [place] = (wrapper.emitted('save') as unknown[][])[0]!
    expect(place).toMatchObject({ kind: 'home' })
    expect(place).not.toHaveProperty('locationId')
  })

  test('closing without saving creates nothing (scenario 13)', async () => {
    services()
    const wrapper = await open()
    await rows(wrapper)[0]!.trigger('click')
    document
      .querySelector('[data-slot="drawer-content"]')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await flushPromises()
    expect(wrapper.emitted('save')).toBeUndefined()
    expect((wrapper.emitted('update:open') as unknown[][] | undefined)?.at(-1)).toEqual([false])
  })

  test('forgets the choice the next time it opens', async () => {
    services()
    const wrapper = await open()
    await rows(wrapper)[0]!.trigger('click')
    await wrapper.setProps({ open: false })
    await wrapper.setProps({ open: true })
    await flushPromises()
    expect(rows(wrapper).every((row) => row.attributes('aria-checked') === 'false')).toBe(true)
    expect(save(wrapper).attributes('disabled')).toBeDefined()
  })
})
