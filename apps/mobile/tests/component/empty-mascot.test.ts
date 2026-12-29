// The empty-state drawing that sits on empty lists, traced from poopal-empty-state.png (FR-004d).
import { mount } from '@vue/test-utils'
import { describe, expect, test } from 'vitest'
import { defineComponent, h } from 'vue'
import EmptyMascot from '../../src/components/EmptyMascot.vue'

const lines = (wrapper: ReturnType<typeof mount>) => wrapper.get('defs > g')

describe('EmptyMascot', () => {
  test('is a scalable SVG traced from the drawing', () => {
    const svg = mount(EmptyMascot).get('svg')
    expect(svg.attributes('viewBox')).toBe('0 0 1170 808')
    expect(svg.attributes('width')).toBeUndefined()
    expect(svg.attributes('height')).toBeUndefined()
    expect(lines(mount(EmptyMascot)).findAll('path').length).toBeGreaterThan(5)
  })

  test('its lines take the current text color, with no color of their own', () => {
    const wrapper = mount(EmptyMascot)
    expect(wrapper.get('svg').attributes('fill')).toBe('currentColor')
    const colors = lines(wrapper)
      .findAll('path')
      .map((p) => p.attributes('fill'))
      .filter((fill) => fill !== undefined)
    expect(colors).toEqual([])
  })

  test('has an unsure face: one brow raised, the other tilted, and a wavy mouth, drawn in the same color', () => {
    const face = mount(EmptyMascot).get('[data-part="face"]')
    expect(face.findAll('path')).toHaveLength(3)
    expect(face.attributes('fill')).toBe('none')
    expect(face.attributes('stroke')).toBe('currentColor')
  })

  test('in light mode it draws the lines, and hides that in dark mode', () => {
    const wrapper = mount(EmptyMascot)
    const light = wrapper.get('[data-part="light"]')
    expect(light.classes()).toContain('dark:hidden')
    expect(light.attributes('href')).toBe(`#${lines(wrapper).attributes('id')}`)
  })

  test('in dark mode the mascot is a filled shape with its lines cut out, not the lines inverted', () => {
    const wrapper = mount(EmptyMascot)
    const dark = wrapper.get('[data-part="dark"]')
    expect(dark.classes()).toEqual(expect.arrayContaining(['hidden', 'dark:inline']))
    // A filled rectangle shows only through the mask: the silhouette in white, with the lines in black.
    const fill = dark.get('rect')
    expect(fill.attributes('fill')).toBe('currentColor')
    const cutId = fill.attributes('mask')!.slice(5, -1)
    const cut = wrapper.get(`mask#${cutId}`)
    expect(cut.get('path').attributes('fill')).toBe('#fff')
    expect(cut.get('use').attributes('fill')).toBe('#000')
    // The grass, the question mark, and the motion lines outside the mascot stay as lines.
    const outside = dark.get('use')
    const outId = outside.attributes('mask')!.slice(5, -1)
    expect(wrapper.find(`mask#${outId}`).exists()).toBe(true)
  })

  test('two drawings on one screen do not share ids', () => {
    const screen = mount(
      defineComponent({ render: () => h('div', [h(EmptyMascot), h(EmptyMascot)]) }),
    )
    const [a, b] = screen
      .findAll('svg')
      .map((svg) => svg.findAll('[id]').map((el) => el.attributes('id')))
    expect(a).toHaveLength(3)
    expect(a!.filter((id) => b!.includes(id))).toEqual([])
  })

  test('is decoration only, since the message next to it says the same', () => {
    const svg = mount(EmptyMascot).get('svg')
    expect(svg.attributes('aria-hidden')).toBe('true')
    expect(svg.attributes('role')).toBeUndefined()
  })

  test('takes a size and a color from its classes', () => {
    const svg = mount(EmptyMascot, { attrs: { class: 'h-28 text-muted-foreground' } }).get('svg')
    expect(svg.classes()).toEqual(expect.arrayContaining(['h-28', 'text-muted-foreground']))
  })
})
