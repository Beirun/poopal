// The Privacy Policy and the Terms and Conditions pages (US9 scenario 26; FR-076a).
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import PolicyView from '../../src/features/settings/PolicyView.vue'
import { POLICIES } from '../../src/features/settings/policies'
import { createAppRouter } from '../../src/router'

const mounted: ReturnType<typeof mount>[] = []
const one = (selector: string) => document.body.querySelector<HTMLElement>(selector)

async function open(path: string, from = '/settings') {
  const router = createAppRouter(createMemoryHistory())
  await router.push(from)
  await router.push(path)
  const wrapper = mount(PolicyView, { global: { plugins: [router] }, attachTo: document.body })
  mounted.push(wrapper)
  await flushPromises()
  return { wrapper, router }
}

beforeEach(() => setActivePinia(createPinia()))
afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
})

describe.each([
  ['/settings/privacy', 'Privacy Policy', 'privacy'],
  ['/settings/terms', 'Terms and Conditions', 'terms'],
] as const)('%s', (path, title, key) => {
  test(`shows the ${title} with its date and its sections`, async () => {
    await open(path)
    expect(one('h1')!.textContent?.trim()).toBe(title)
    expect(one('[data-testid="policy-updated"]')!.textContent).toContain(POLICIES[key].updated)
    const headings = Array.from(document.body.querySelectorAll('h2')).map((h) =>
      h.textContent?.trim(),
    )
    expect(headings).toEqual(POLICIES[key].sections.map((s) => s.heading))
    expect(headings.length).toBeGreaterThan(3)
  })

  test('is marked as a draft until it is reviewed', async () => {
    await open(path)
    expect(one('[data-testid="policy-draft"]')!.textContent).toMatch(/draft/i)
  })

  test('the back button returns to where the page was opened from', async () => {
    const { router } = await open(path, '/sign-up')
    one('button[aria-label="Back"]')!.click()
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(router.currentRoute.value.path).toBe('/sign-up')
  })
})

describe('what the policies say', () => {
  test('the privacy policy covers what is stored on the device and on the server, votes, photos, and deletion', () => {
    const text = POLICIES.privacy.sections
      .map((s) => `${s.heading} ${s.paragraphs.join(' ')}`)
      .join(' ')
      .toLowerCase()
    for (const word of ['device', 'account', 'photo', 'vote', 'birthdate', 'delete', 'location'])
      expect(text).toContain(word)
  })

  test('the terms cover suggestions, review by admins, votes, and the 60-day rule', () => {
    const text = POLICIES.terms.sections
      .map((s) => `${s.heading} ${s.paragraphs.join(' ')}`)
      .join(' ')
      .toLowerCase()
    for (const word of ['suggest', 'admin', 'vote', '60 days', '13']) expect(text).toContain(word)
  })
})
