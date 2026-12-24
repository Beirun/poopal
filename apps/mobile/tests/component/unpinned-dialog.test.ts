// The question after saving an Unpinned Location entry (US2 scenarios 8 to 11, 14, and 16; FR-021 to FR-023).
import { DOMWrapper, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import UnpinnedDialog from '../../src/features/logging/UnpinnedDialog.vue'
import { followUpAfterUnpinned } from '../../src/features/logging/follow-up'
import { useSessionStore } from '../../src/features/auth/session'
import { useAddFlowRequest } from '../../src/stores/add-flow-request'
import { createAppRouter } from '../../src/router'

const mounted: ReturnType<typeof mount>[] = []
const shown = () =>
  vi.waitFor(() =>
    expect(document.body.querySelector('[role="alertdialog"] button')).not.toBeNull(),
  )
const find = (selector: string) =>
  Array.from(document.body.querySelectorAll(selector)).map((element) => new DOMWrapper(element))

beforeEach(() => setActivePinia(createPinia()))
afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
})

describe('UnpinnedDialog', () => {
  const open = () => {
    const wrapper = mount(UnpinnedDialog, { props: { open: true }, attachTo: document.body })
    mounted.push(wrapper)
    return wrapper
  }
  const button = (_wrapper: unknown, label: string) =>
    find('button').find((b) => b.text() === label)!

  test('asks whether to add and pin a location, with Add and No Thanks (scenario 8)', async () => {
    const wrapper = open()
    await shown()
    expect(document.body.textContent).toMatch(/add and pin a location/i)
    expect(button(wrapper, 'Add')).toBeDefined()
    expect(button(wrapper, 'No Thanks')).toBeDefined()
  })

  test('Add says so, and No Thanks closes the dialog without anything else (scenarios 9 and 10)', async () => {
    const wrapper = open()
    await shown()
    await button(wrapper, 'Add').trigger('click')
    expect(wrapper.emitted('add')).toHaveLength(1)
    await button(wrapper, 'No Thanks').trigger('click')
    expect(wrapper.emitted('dismiss')).toHaveLength(1)
    expect(wrapper.emitted('add')).toHaveLength(1)
  })
})

describe('followUpAfterUnpinned (Add)', () => {
  async function setup(state: {
    user?: { role: 'user' | 'admin' } | null
    pending?: number
    limit?: number | null
  }) {
    const router = createAppRouter(createMemoryHistory())
    router.push('/dashboard')
    await router.isReady()
    const session = useSessionStore()
    if (state.user)
      session.user = { id: 'u', name: 'U', email: 'u@poopal.test', role: state.user.role }
    session.suggestions = {
      pending: state.pending ?? 0,
      limit: state.limit === undefined ? 5 : state.limit,
    }
    return { router, request: useAddFlowRequest() }
  }

  test('a signed-in user is taken to the Map tab and the add flow is requested (scenario 9)', async () => {
    const { router, request } = await setup({ user: { role: 'user' } })
    await followUpAfterUnpinned(router, useSessionStore(), request)
    expect(router.currentRoute.value.path).toBe('/map')
    expect(request.requested).toBe(true)
  })

  test('a signed-out user is asked to sign in, and no flow starts (scenario 11)', async () => {
    const { router, request } = await setup({ user: null })
    await followUpAfterUnpinned(router, useSessionStore(), request)
    expect(router.currentRoute.value.path).toBe('/sign-in')
    expect(router.currentRoute.value.query.redirect).toBe('/map')
    expect(request.requested).toBe(false)
  })

  test('a user at the suggestion limit sees the Map tab, but the flow does not start (scenario 16)', async () => {
    const { router, request } = await setup({ user: { role: 'user' }, pending: 5 })
    await followUpAfterUnpinned(router, useSessionStore(), request)
    expect(router.currentRoute.value.path).toBe('/map')
    expect(request.requested).toBe(false)
    expect(request.limitBlocked).toBe(true)
  })

  test('an admin is never limited', async () => {
    const { router, request } = await setup({ user: { role: 'admin' }, pending: 9, limit: null })
    await followUpAfterUnpinned(router, useSessionStore(), request)
    expect(request.requested).toBe(true)
    expect(request.limitBlocked).toBe(false)
  })
})

describe('the add flow request', () => {
  test('is read once, then cleared, so going back to the map later does not start the flow again', () => {
    const request = useAddFlowRequest()
    request.request()
    expect(request.consume()).toBe(true)
    expect(request.consume()).toBe(false)
    request.block()
    expect(request.consumeBlocked()).toBe(true)
    expect(request.consumeBlocked()).toBe(false)
  })
})
