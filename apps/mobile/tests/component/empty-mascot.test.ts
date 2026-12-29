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
    // Only the pupils and the question mark's dot are filled, and in the same color.
    const filled = mount(EmptyMascot)
      .findAll('[fill]')
      .map((el) => el.attributes('fill'))
      .filter((fill) => fill !== 'none')
    expect(new Set(filled)).toEqual(new Set(['currentColor']))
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
