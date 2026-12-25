// Toasts appear at the top of the screen unless a caller asks for somewhere else.
import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { describe, expect, test } from 'vitest'
import { defineComponent, h } from 'vue'
import App from '../../src/App.vue'
import { Toaster } from '../../src/components/ui/sonner'
import { createAppRouter } from '../../src/router'
import { createMemoryHistory } from 'vue-router'

const position = (wrapper: ReturnType<typeof mount>) =>
  wrapper.find('[data-sonner-toaster]').attributes('data-y-position')

describe('Toaster', () => {
  test('puts toasts at the top by default', () => {
    const wrapper = mount(Toaster)
    expect(position(wrapper)).toBe('top')
  })

  test('is centred at the top, and a caller can still choose another place', () => {
    expect(mount(Toaster).find('[data-sonner-toaster]').attributes('data-x-position')).toBe(
      'center',
    )
    expect(position(mount(Toaster, { props: { position: 'bottom-right' } }))).toBe('bottom')
  })

  test('the app uses it without overriding the position, so every toast follows the default', async () => {
    const router = createAppRouter(createMemoryHistory())
    router.push('/dashboard')
    await router.isReady()
    const wrapper = mount(App, {
      global: {
        plugins: [router, createPinia()],
        stubs: { RouterView: defineComponent({ render: () => h('div') }) },
      },
    })
    expect(position(wrapper)).toBe('top')
    const source = (await import('../../src/App.vue?raw')).default as string
    expect(source).not.toMatch(/<Toaster[^>]*position=/)
  })
})

describe('a real toast', () => {
  test('lands in the top area of the toaster, centred, when the app shows one', async () => {
    const { toast } = await import('vue-sonner')
    const wrapper = mount(Toaster, { attachTo: document.body })
    toast.success('Location submitted for approval')
    await new Promise((resolve) => setTimeout(resolve, 100))
    const toaster = document.body.querySelector('[data-sonner-toaster]')!
    expect(toaster.getAttribute('data-y-position')).toBe('top')
    expect(toaster.getAttribute('data-x-position')).toBe('center')
    expect(toaster.textContent).toContain('Location submitted for approval')
    wrapper.unmount()
  })
})
