// The form for a new toilet, and the photo picker inside it (US5 scenarios 4, 5, 8, and 10; FR-032, FR-033, FR-043).
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import AddLocationForm from '../../src/features/map/AddLocationForm.vue'
import type { PreparedPhoto } from '../../src/lib/photos'

const mounted: ReturnType<typeof mount>[] = []
const find = (selector: string) =>
  Array.from(document.body.querySelectorAll(selector)).map((el) => new DOMWrapper(el))
const one = (selector: string) => document.body.querySelector<HTMLElement>(selector)!

const pin = { lat: 14.5995, lng: 120.9842 }

const goodPhoto = (n: number): PreparedPhoto => ({
  blob: new Blob([String(n)], { type: 'image/jpeg' }),
  contentType: 'image/jpeg',
  sizeBytes: 100 + n,
})

function open(
  props: {
    submitting?: boolean
    error?: string
    prepare?: (f: File) => Promise<PreparedPhoto>
    upload?: (p: PreparedPhoto, report: (f: number) => void) => Promise<{ photoId: string }>
  } = {},
) {
  // Spies, so the tests can check how often the form asked for each step.
  const prepare = vi.fn(props.prepare ?? (async () => goodPhoto(1)))
  const upload = vi.fn(
    props.upload ??
      (async (_photo: PreparedPhoto, report: (f: number) => void) => {
        report(1)
        return { photoId: crypto.randomUUID() }
      }),
  )
  const wrapper = mount(AddLocationForm, {
    props: {
      open: true,
      pin,
      submitting: props.submitting ?? false,
      error: props.error ?? '',
      prepare,
      upload,
    },
    attachTo: document.body,
  })
  mounted.push(wrapper)
  return { wrapper, prepare, upload }
}

const settle = async () => {
  await flushPromises()
  await new Promise((r) => setTimeout(r, 40))
  await flushPromises()
}
const addButton = () => find('button').find((b) => b.text() === 'Add Location')!
const fileInput = () => one('input[type="file"]') as HTMLInputElement
const pick = async (files: File[]) => {
  Object.defineProperty(fileInput(), 'files', { value: files, configurable: true })
  fileInput().dispatchEvent(new Event('change', { bubbles: true }))
  await settle()
}
const img = (type = 'image/jpeg', size = 1000) =>
  new File([new Uint8Array(size)], 'p.jpg', { type })

beforeEach(() => setActivePinia(createPinia()))
afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
})

describe('the layout (scenario 4)', () => {
  test('covers the whole screen, with the fields in the order the spec lists them', async () => {
    open()
    await settle()
    const content = one('[data-slot="drawer-content"]')
    expect(content.className).toMatch(/h-dvh|inset-0/)
    const labels = find('label').map((l) => l.text())
    expect(labels).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/bidet/i),
        expect.stringMatching(/floor/i),
        expect.stringMatching(/nearby/i),
        expect.stringMatching(/other details/i),
        expect.stringMatching(/photos/i),
      ]),
    )
    const order = ['bidet', 'floor', 'nearby', 'other', 'photo'].map((word) =>
      labels.findIndex((l) => l.toLowerCase().includes(word)),
    )
    expect(order).toEqual([...order].sort((a, b) => a - b))
  })

  test('has a full-width Add Location button at the bottom, and no X button (FR-004c)', async () => {
    open()
    await settle()
    expect(addButton().classes()).toContain('w-full')
    expect(find('button[aria-label="Close"]')).toHaveLength(0)
    const footer = addButton().element.closest('footer')
    expect(footer).not.toBeNull()
  })

  test('shows where the pin is, so the user knows what they are adding', async () => {
    open()
    await settle()
    expect(document.body.textContent).toMatch(/14\.5995/)
  })
})

describe('only the pin is required (scenario 5; FR-033)', () => {
  test('Add Location sends the pin alone when every field is left empty', async () => {
    const { wrapper } = open()
    await settle()
    await addButton().trigger('click')
    await settle()
    const sent = wrapper.emitted('submit') as [Record<string, unknown>][]
    expect(sent).toHaveLength(1)
    expect(sent[0]![0]).toMatchObject({ lat: pin.lat, lng: pin.lng, hasBidet: false, photoIds: [] })
    expect(sent[0]![0].floorNumber ?? null).toBeNull()
    expect(sent[0]![0].nearby ?? null).toBeNull()
  })

  test('the button is enabled from the start', async () => {
    open()
    await settle()
    expect((addButton().element as HTMLButtonElement).disabled).toBe(false)
  })
})

describe('the fields (data-model.md toilet_location.floor_number, nearby, other_details)', () => {
  async function fill() {
    const { wrapper } = open()
    await settle()
    return wrapper
  }

  test('sends what was filled in, as the right kinds of value', async () => {
    const wrapper = await fill()
    one('input[name="hasBidet"], button[role="checkbox"][data-testid="has-bidet"]').click()
    const set = async (name: string, value: string) => {
      const el = one(`[name="${name}"]`) as HTMLInputElement
      el.value = value
      el.dispatchEvent(new Event('input', { bubbles: true }))
      await nextTick()
    }
    await set('floorNumber', '-2')
    await set('nearby', 'Beside the lift')
    await set('otherDetails', 'Open late')
    await addButton().trigger('click')
    await settle()
    const sent = (wrapper.emitted('submit') as [Record<string, unknown>][])[0]![0]
    expect(sent).toMatchObject({
      hasBidet: true,
      floorNumber: -2,
      nearby: 'Beside the lift',
      otherDetails: 'Open late',
    })
  })

  test.each([
    ['floorNumber', '201', /floor/i],
    ['floorNumber', '-11', /floor/i],
    ['floorNumber', '1.5', /whole number/i],
    ['nearby', 'x'.repeat(201), /200/],
    ['otherDetails', 'x'.repeat(1001), /1,?000/],
  ])('refuses %s of %s and explains why, without sending', async (name, value, message) => {
    const wrapper = await fill()
    const el = one(`[name="${name}"]`) as HTMLInputElement
    el.value = value
    el.dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()
    await addButton().trigger('click')
    await settle()
    expect(wrapper.emitted('submit')).toBeUndefined()
    const alerts = find('[role="alert"]')
      .map((a) => a.text())
      .join(' ')
    expect(alerts).toMatch(message)
  })

  test('accepts the edges of the range', async () => {
    const wrapper = await fill()
    for (const [name, value] of [
      ['floorNumber', '200'],
      ['nearby', 'x'.repeat(200)],
      ['otherDetails', 'x'.repeat(1000)],
    ] as const) {
      const el = one(`[name="${name}"]`) as HTMLInputElement
      el.value = value
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }
    await nextTick()
    await addButton().trigger('click')
    await settle()
    expect(wrapper.emitted('submit')).toHaveLength(1)
  })

  test('empty optional fields become nothing at all, not empty text', async () => {
    const wrapper = await fill()
    const el = one('[name="nearby"]') as HTMLInputElement
    el.value = '   '
    el.dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()
    await addButton().trigger('click')
    await settle()
    expect(
      (wrapper.emitted('submit') as [Record<string, unknown>][])[0]![0].nearby ?? null,
    ).toBeNull()
  })
})

describe('photos (scenario 8)', () => {
  test('choosing pictures shows a preview of each, ready to upload', async () => {
    const { upload } = open()
    await settle()
    await pick([img(), img('image/png')])
    expect(find('[data-testid="photo-preview"]')).toHaveLength(2)
    expect(upload).toHaveBeenCalledTimes(2)
  })

  test('each preview can be removed before submitting', async () => {
    open()
    await settle()
    await pick([img(), img()])
    await find('[data-testid="photo-remove"]')[0]!.trigger('click')
    await settle()
    expect(find('[data-testid="photo-preview"]')).toHaveLength(1)
  })

  test('submitting sends the ids of the photos that are left, in order', async () => {
    const ids = [
      '11111111-1111-4111-8111-111111111111',
      '22222222-2222-4222-8222-222222222222',
      '33333333-3333-4333-8333-333333333333',
    ]
    let n = 0
    const { wrapper } = open({ upload: async () => ({ photoId: ids[n++]! }) })
    await settle()
    await pick([img(), img(), img()])
    await find('[data-testid="photo-remove"]')[1]!.trigger('click')
    await settle()
    await addButton().trigger('click')
    await settle()
    expect((wrapper.emitted('submit') as [Record<string, unknown>][])[0]![0].photoIds).toEqual([
      ids[0],
      ids[2],
    ])
  })

  test('at most 5 photos: a sixth is refused with a message, and the others stay', async () => {
    open()
    await settle()
    await pick(Array.from({ length: 5 }, () => img()))
    expect(find('[data-testid="photo-preview"]')).toHaveLength(5)
    await pick([img()])
    expect(find('[data-testid="photo-preview"]')).toHaveLength(5)
    expect(
      find('[role="alert"]')
        .map((a) => a.text())
        .join(' '),
    ).toMatch(/up to 5|at most 5|5 photos/i)
  })

  test('choosing more than fit at once takes the first ones and says so', async () => {
    open()
    await settle()
    await pick(Array.from({ length: 7 }, () => img()))
    expect(find('[data-testid="photo-preview"]')).toHaveLength(5)
    expect(
      find('[role="alert"]')
        .map((a) => a.text())
        .join(' '),
    ).toMatch(/5/)
  })

  test.each([
    ['a file that is not a picture the app takes', img('application/pdf'), /jpeg|png|webp/i],
    ['an empty file', img('image/jpeg', 0), /empty/i],
  ])('refuses %s with a message, and adds nothing', async (_label, file, message) => {
    const { upload } = open()
    await settle()
    await pick([file])
    expect(find('[data-testid="photo-preview"]')).toHaveLength(0)
    expect(upload).not.toHaveBeenCalled()
    expect(
      find('[role="alert"]')
        .map((a) => a.text())
        .join(' '),
    ).toMatch(message)
  })

  test('a picture that cannot be prepared is reported, and the others still go on', async () => {
    let n = 0
    open({
      prepare: async () => {
        if (n++ === 0) throw new Error('That picture is too large to upload. Pick a smaller one.')
        return goodPhoto(2)
      },
    })
    await settle()
    await pick([img(), img()])
    expect(find('[data-testid="photo-preview"]')).toHaveLength(1)
    expect(
      find('[role="alert"]')
        .map((a) => a.text())
        .join(' '),
    ).toMatch(/too large/i)
  })

  test('a failed upload shows on that picture, with a way to try again', async () => {
    let fail = true
    const { upload } = open({
      upload: async (_p, report) => {
        if (fail)
          throw new Error('Could not upload the picture. Check your connection and try again.')
        report(1)
        return { photoId: crypto.randomUUID() }
      },
    })
    await settle()
    await pick([img()])
    const preview = one('[data-testid="photo-preview"]')
    expect(preview.getAttribute('data-status')).toBe('failed')
    fail = false
    await find('[data-testid="photo-retry"]')[0]!.trigger('click')
    await settle()
    expect(one('[data-testid="photo-preview"]').getAttribute('data-status')).toBe('done')
    expect(upload).toHaveBeenCalledTimes(2)
  })

  test('shows progress while a picture uploads, and Add Location waits for it', async () => {
    let finish!: () => void
    const { wrapper } = open({
      upload: (_p, report) =>
        new Promise((resolve) => {
          report(0.4)
          finish = () => resolve({ photoId: crypto.randomUUID() })
        }),
    })
    await settle()
    await pick([img()])
    const preview = one('[data-testid="photo-preview"]')
    expect(preview.getAttribute('data-status')).toBe('uploading')
    expect(preview.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('40')
    expect((addButton().element as HTMLButtonElement).disabled).toBe(true)
    await addButton().trigger('click')
    expect(wrapper.emitted('submit')).toBeUndefined()
    finish()
    await settle()
    expect((addButton().element as HTMLButtonElement).disabled).toBe(false)
  })

  test('a picture that failed holds the submit back until it is removed or retried', async () => {
    const { wrapper } = open({
      upload: async () =>
        Promise.reject(
          new Error('Could not upload the picture. Check your connection and try again.'),
        ),
    })
    await settle()
    await pick([img()])
    await addButton().trigger('click')
    await settle()
    expect(wrapper.emitted('submit')).toBeUndefined()
    await find('[data-testid="photo-remove"]')[0]!.trigger('click')
    await settle()
    await addButton().trigger('click')
    await settle()
    expect(wrapper.emitted('submit')).toHaveLength(1)
  })
})

describe('sending, and when it fails (scenario 10)', () => {
  test('while it is being sent the button says so and cannot be used again', async () => {
    open({ submitting: true })
    await settle()
    expect(
      (addButton()?.element ??
        find('button').find((b) => /adding|saving/i.test(b.text()))!.element) as HTMLButtonElement,
    ).toBeDefined()
    const button = find('button').find((b) => /add location|adding/i.test(b.text()))!
    expect((button.element as HTMLButtonElement).disabled).toBe(true)
    expect(button.text()).toMatch(/adding/i)
  })

  test('shows the error and keeps everything the user entered', async () => {
    const { wrapper } = open({
      error: 'Could not add the location. Check your connection and try again.',
    })
    await settle()
    expect(
      find('[role="alert"]')
        .map((a) => a.text())
        .join(' '),
    ).toMatch(/could not add the location/i)
    const nearby = one('[name="nearby"]') as HTMLInputElement
    nearby.value = 'Beside the lift'
    nearby.dispatchEvent(new Event('input', { bubbles: true }))
    await wrapper.setProps({ error: 'Another problem.' })
    await settle()
    expect((one('[name="nearby"]') as HTMLInputElement).value).toBe('Beside the lift')
  })

  test('closing asks the screen to close, and does not send anything', async () => {
    const { wrapper } = open()
    await settle()
    // There is no X (FR-004c). Escape, like a swipe or the back button, closes the drawer.
    document
      .querySelector('[data-slot="drawer-content"]')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await settle()
    expect(wrapper.emitted('update:open')?.at(-1)).toEqual([false])
    expect(wrapper.emitted('submit')).toBeUndefined()
  })
})

describe('starting fresh', () => {
  test('a form that was closed and opened again for a new pin is empty', async () => {
    const { wrapper } = open()
    await settle()
    const nearby = one('[name="nearby"]') as HTMLInputElement
    nearby.value = 'Old note'
    nearby.dispatchEvent(new Event('input', { bubbles: true }))
    await wrapper.setProps({ open: false })
    await settle()
    await wrapper.setProps({ open: true, pin: { lat: 1, lng: 2 }, resetKey: 2 })
    await settle()
    expect((one('[name="nearby"]') as HTMLInputElement).value).toBe('')
  })
})
