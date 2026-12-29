// The Poopal mascot as an SVG component, traced from poopal-mascot.png.
import { mount } from '@vue/test-utils'
import { describe, expect, test } from 'vitest'
import PoopalMascot from '../../src/components/PoopalMascot.vue'

describe('PoopalMascot', () => {
  test('is a scalable SVG named for screen readers', () => {
    const wrapper = mount(PoopalMascot)
    const svg = wrapper.get('svg')
    expect(svg.attributes('viewBox')).toBe('0 0 897 854')
    expect(svg.attributes('width')).toBeUndefined()
    expect(svg.attributes('height')).toBeUndefined()
    expect(svg.attributes('role')).toBe('img')
    expect(svg.attributes('aria-label')).toBe('Poopal mascot')
  })

  test('takes its own label', () => {
    const wrapper = mount(PoopalMascot, { props: { label: 'Poopal waving' } })
    expect(wrapper.get('svg').attributes('aria-label')).toBe('Poopal waving')
  })

  test('can be decoration only, hidden from screen readers', () => {
    const svg = mount(PoopalMascot, { props: { decorative: true } }).get('svg')
    expect(svg.attributes('aria-hidden')).toBe('true')
    expect(svg.attributes('role')).toBeUndefined()
    expect(svg.attributes('aria-label')).toBeUndefined()
  })

  test('is drawn in the mascot’s few flat colors: the browns, the outline, white, pink, and the shadow', () => {
    const fills = new Set(
      mount(PoopalMascot)
        .findAll('path')
        .map((p) => p.attributes('fill')),
    )
    expect([...fills].sort()).toEqual(
      ['#3B1F07', '#8B5426', '#AE7038', '#E5DDD6', '#E97368', '#F5908B', '#FFFFFF'].sort(),
    )
  })

  test('takes a size from a class and keeps its proportions', () => {
    const svg = mount(PoopalMascot, { attrs: { class: 'size-32' } }).get('svg')
    expect(svg.classes()).toContain('size-32')
  })
})
