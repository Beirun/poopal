// The outline mascot that sits on empty lists (FR-004d).
import { mount } from '@vue/test-utils'
import { describe, expect, test } from 'vitest'
import EmptyMascot from '../../src/components/EmptyMascot.vue'

describe('EmptyMascot', () => {
  test('is a scalable outline drawn in the current text color', () => {
    const svg = mount(EmptyMascot).get('svg')
    expect(svg.attributes('viewBox')).toBeTruthy()
    expect(svg.attributes('width')).toBeUndefined()
    expect(svg.attributes('fill')).toBe('none')
    expect(svg.attributes('stroke')).toBe('currentColor')
    // Only the pupils and the question mark's dot are filled, and in the same color. The mask that hides the
    // grass behind the body is not drawn.
    const filled = mount(EmptyMascot)
      .findAll('[fill]')
      .filter((el) => !el.element.closest('mask'))
      .map((el) => el.attributes('fill'))
      .filter((fill) => fill !== 'none')
    expect(new Set(filled)).toEqual(new Set(['currentColor']))
  })

  test('stands on a solid ground line with tall grass outlines behind it', () => {
    const wrapper = mount(EmptyMascot)
    expect(wrapper.find('[stroke-dasharray]').exists()).toBe(false)
    expect(wrapper.find('[data-part="ground"]').exists()).toBe(true)
    const grass = wrapper.find('[data-part="grass"]')
    expect(grass.findAll('path').length).toBeGreaterThanOrEqual(2)
    // The grass is masked by the body, so it reads as behind the mascot.
    const mask = grass.attributes('mask')
    expect(mask).toMatch(/^url\(#.+\)$/)
    expect(wrapper.find(`mask#${mask!.slice(5, -1)}`).exists()).toBe(true)
  })

  test('two mascots on one screen do not share a mask id', () => {
    const a = mount(EmptyMascot).get('mask').attributes('id')
    const b = mount(EmptyMascot).get('mask').attributes('id')
    expect(a).not.toBe(b)
  })

  test('is decoration only, since the message next to it says the same', () => {
    const svg = mount(EmptyMascot).get('svg')
    expect(svg.attributes('aria-hidden')).toBe('true')
    expect(svg.attributes('role')).toBeUndefined()
  })

  test('takes a size and a color from its classes', () => {
    const svg = mount(EmptyMascot, { attrs: { class: 'size-24 text-muted-foreground' } }).get('svg')
    expect(svg.classes()).toEqual(expect.arrayContaining(['size-24', 'text-muted-foreground']))
  })
})
