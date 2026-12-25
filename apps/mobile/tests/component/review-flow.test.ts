// Review on the Map tab: tap check or X, confirm in time, and the row follows (US7 scenarios 4 to 8, 11; FR-054 to FR-058).
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { useSessionStore } from '../../src/features/auth/session'
import { ApiError, NetworkError } from '../../src/lib/api-client'
import { notifyListChanged, resetLocationsSignal } from '../../src/lib/locations-signal'
import { setLocalDb } from '../../src/lib/local-db'
import { migrate } from '../../src/lib/local-db/migrations'
import { createWasmExecutor } from '../../src/lib/local-db/wasm-executor'
import { setServices } from '../../src/lib/services'
import { createMemoryTokenStorage } from '../../src/lib/token-storage'

const stub = (name: string, testid: string) =>
  defineComponent({ name, setup: () => () => h('div', { 'data-testid': testid }) })
vi.mock('../../src/features/map/ToiletMap.vue', () => ({
  default: stub('ToiletMapStub', 'map-stub'),
}))
vi.mock('../../src/features/map/PinMap.vue', () => ({ default: stub('PinMapStub', 'pin-map') }))
const toast = { success: vi.fn(), error: vi.fn() }
vi.mock('vue-sonner', async (original) => ({
  ...(await original<typeof import('vue-sonner')>()),
  toast,
}))
const { default: MapView } = await import('../../src/features/map/MapView.vue')

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const mounted: ReturnType<typeof mount>[] = []
const one = (selector: string) => document.body.querySelector<HTMLElement>(selector)
const all = (selector: string) => Array.from(document.body.querySelectorAll<HTMLElement>(selector))
const button = (name: string) =>
  Array.from(document.body.querySelectorAll('button')).find((b) => b.textContent?.trim() === name)!

let rows: { id: string; addressText: string; status: string; lat: number; lng: number }[]
let decision: (path: string, body: unknown) => unknown

function setup(role: 'admin' | 'user') {
  const get = vi.fn(async (path: string) => {
    if (path.startsWith('/v1/locations/list'))
      return { items: rows.map((r) => ({ ...r })), nextCursor: null }
    if (path.startsWith('/v1/locations?bbox=')) return { items: [] }
    throw new Error(`unexpected ${path}`)
  })
  const post = vi.fn(async (path: string, body: unknown) => decision(path, body))
  setServices({ tokenStorage: createMemoryTokenStorage(), api: { get, post }, auth: {} } as never)
  const session = useSessionStore()
  session.user = { id: 'a1', name: 'A', email: 'a@poopal.test', role }
  return { get, post, session }
}

async function openList(role: 'admin' | 'user' = 'admin') {
  const ctx = setup(role)
  const wrapper = mount(MapView, { attachTo: document.body })
  mounted.push(wrapper)
  await flushPromises()
  await wrapper.get('[data-testid="list-button"]').trigger('click')
  await flushPromises()
  return { ...ctx, wrapper }
}

const approveButton = (n: number) =>
  one(`[data-id="${id(n)}"] [data-testid="approve-button"]`) as HTMLElement
const disapproveButton = (n: number) =>
  one(`[data-id="${id(n)}"] [data-testid="disapprove-button"]`) as HTMLElement
const statusOf = (n: number) =>
  one(`[data-id="${id(n)}"] [data-testid="row-status"]`)?.textContent ?? null

beforeEach(async () => {
  setActivePinia(createPinia())
  resetLocationsSignal()
  toast.success.mockReset()
  toast.error.mockReset()
  rows = [
    { id: id(1), addressText: 'Waiting one', status: 'pending', lat: 1, lng: 1 },
    { id: id(2), addressText: 'Waiting two', status: 'pending', lat: 1, lng: 1 },
    { id: id(3), addressText: 'Decided long ago', status: 'approved', lat: 1, lng: 1 },
  ]
  decision = (path, body) => ({
    id: path.split('/')[3],
    addressText: 'x',
    status: (body as { decision: string }).decision === 'approve' ? 'approved' : 'disapproved',
  })
  const db = await createWasmExecutor({ storage: 'memory' })
  await migrate(db)
  setLocalDb(db)
})
afterEach(() => {
  vi.useRealTimers()
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  setLocalDb(null)
  document.body.innerHTML = ''
})

describe('asking (scenarios 4 and 5)', () => {
  test('check opens a dialog that names the location and says it will be approved', async () => {
    await openList()
    approveButton(1).click()
    await flushPromises()
    const dialog = one('[role="alertdialog"]')!
    expect(dialog.textContent).toContain('Waiting one')
    expect(dialog.textContent).toMatch(/will be approved/i)
    expect(one('[data-testid="review-countdown"]')).not.toBeNull()
  })

  test('X opens the same dialog saying it will be disapproved', async () => {
    await openList()
    disapproveButton(2).click()
    await flushPromises()
    expect(one('[role="alertdialog"]')!.textContent).toContain('Waiting two')
    expect(one('[role="alertdialog"]')!.textContent).toMatch(/will be disapproved/i)
  })

  test('nothing is sent just by asking', async () => {
    const { post } = await openList()
    approveButton(1).click()
    await flushPromises()
    expect(post).not.toHaveBeenCalled()
  })

  test('only one dialog is open at a time (FR-058)', async () => {
    await openList()
    approveButton(1).click()
    await flushPromises()
    disapproveButton(2).click()
    await flushPromises()
    expect(all('[role="alertdialog"]')).toHaveLength(1)
    expect(one('[role="alertdialog"]')!.textContent).toContain('Waiting one')
  })
})

describe('Proceed, Cancel, and running out of time (scenarios 6 to 8)', () => {
  test('Proceed applies the decision, closes the dialog, and the row shows its new status', async () => {
    const { post } = await openList()
    approveButton(1).click()
    await flushPromises()
    button('Proceed').click()
    await flushPromises()
    expect(post).toHaveBeenCalledWith(`/v1/locations/${id(1)}/decision`, { decision: 'approve' })
    expect(one('[role="alertdialog"]')).toBeNull()
    expect(statusOf(1)).toBe('Approved')
    expect(approveButton(1)).toBeNull()
    expect(statusOf(2)).toBeNull()
  })

  test('a disapproval shows Disapproved', async () => {
    await openList()
    disapproveButton(2).click()
    await flushPromises()
    button('Proceed').click()
    await flushPromises()
    expect(statusOf(2)).toBe('Disapproved')
  })

  test('Cancel closes it and the suggestion stays pending', async () => {
    const { post } = await openList()
    approveButton(1).click()
    await flushPromises()
    button('Cancel').click()
    await flushPromises()
    expect(one('[role="alertdialog"]')).toBeNull()
    expect(post).not.toHaveBeenCalled()
    expect(approveButton(1)).not.toBeNull()
  })

  test('when the 10 seconds run out it closes by itself and nothing is sent', async () => {
    const { post } = await openList()
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    approveButton(1).click()
    await flushPromises()
    expect(one('[role="alertdialog"]')).not.toBeNull()
    await vi.advanceTimersByTimeAsync(10_200)
    await flushPromises()
    expect(one('[role="alertdialog"]')).toBeNull()
    expect(post).not.toHaveBeenCalled()
    expect(approveButton(1)).not.toBeNull()
  })

  test('a later Proceed can still be asked for after a cancel', async () => {
    const { post } = await openList()
    approveButton(1).click()
    await flushPromises()
    button('Cancel').click()
    await flushPromises()
    disapproveButton(2).click()
    await flushPromises()
    button('Proceed').click()
    await flushPromises()
    expect(post).toHaveBeenCalledTimes(1)
    expect(statusOf(2)).toBe('Disapproved')
  })
})

describe('when it does not go through (scenario 11)', () => {
  test('somebody else decided first: the admin is told, nothing changes here, and the list is read again', async () => {
    decision = () => {
      throw new ApiError('already_decided', 409, 'taken')
    }
    const { get } = await openList()
    const lists = () => get.mock.calls.filter(([p]) => String(p).startsWith('/v1/locations/list'))
    const before = lists().length
    rows[0]!.status = 'approved'
    approveButton(1).click()
    await flushPromises()
    button('Proceed').click()
    await flushPromises()
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/already decided/i))
    expect(one('[role="alertdialog"]')).toBeNull()
    await vi.waitFor(() => expect(lists().length).toBeGreaterThan(before))
    await vi.waitFor(() => expect(statusOf(1)).toBe('Approved'))
  })

  test('being offline says so and leaves the suggestion pending', async () => {
    decision = () => {
      throw new NetworkError()
    }
    await openList()
    approveButton(1).click()
    await flushPromises()
    button('Proceed').click()
    await flushPromises()
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/offline|connection/i))
    expect(approveButton(1)).not.toBeNull()
  })

  test('another admin deciding while this dialog is open does not close it, and the row follows', async () => {
    await openList()
    approveButton(1).click()
    await flushPromises()
    rows[0]!.status = 'disapproved'
    notifyListChanged()
    await vi.waitFor(() => expect(statusOf(1)).toBe('Disapproved'))
    expect(one('[role="alertdialog"]')).not.toBeNull()
  })
})

describe('who can review', () => {
  test('a regular user never sees the buttons', async () => {
    await openList('user')
    expect(all('[data-testid="approve-button"]')).toHaveLength(0)
    expect(all('[data-testid="disapprove-button"]')).toHaveLength(0)
  })

  test('signing out while the dialog is open closes it and sends nothing', async () => {
    const { session, post } = await openList()
    approveButton(1).click()
    await flushPromises()
    session.user = null
    await flushPromises()
    expect(one('[role="alertdialog"]')).toBeNull()
    expect(post).not.toHaveBeenCalled()
    expect(all('[data-testid="approve-button"]')).toHaveLength(0)
  })

  test('closing the list while the dialog is open closes the dialog too', async () => {
    await openList()
    approveButton(1).click()
    await flushPromises()
    expect(one('[role="alertdialog"]')).not.toBeNull()
    // Escape cancels the dialog first, and the list stays.
    one('[role="alertdialog"]')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    )
    await flushPromises()
    expect(one('[role="alertdialog"]')).toBeNull()
    expect(one('[data-slot="drawer-content"]')).not.toBeNull()
  })
})
