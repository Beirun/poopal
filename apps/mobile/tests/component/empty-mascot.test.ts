// The empty-state drawing that sits on empty lists, traced from poopal-empty-state.png (FR-004d).
import { mount } from '@vue/test-utils'
import { describe, expect, test } from 'vitest'
import EmptyMascot from '../../src/components/EmptyMascot.vue'

describe('EmptyMascot', () => {
  test('is a scalable SVG traced from the drawing', () => {
    const svg = mount(EmptyMascot).get('svg')
    expect(svg.attributes('viewBox')).toBe('0 0 1170 808')
    expect(svg.attributes('width')).toBeUndefined()
    expect(svg.attributes('height')).toBeUndefined()
    expect(mount(EmptyMascot).findAll('path').length).toBeGreaterThan(5)
  })

  test('is drawn in the current text color, so it follows light and dark mode', () => {
    const svg = mount(EmptyMascot).get('svg')
    expect(svg.attributes('fill')).toBe('currentColor')
    const colors = mount(EmptyMascot)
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
