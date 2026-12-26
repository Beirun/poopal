// The number on a cluster of toilets sits in a round badge (FR-032, T192), not in a square text halo.
import { describe, expect, test } from 'vitest'
import { clusterBadgeLayers } from '../../src/features/map/cluster-badge'

const palette = { background: '#0a0a0a', foreground: '#fafafa' }
const [circle, text] = clusterBadgeLayers({
  source: 'toilets',
  circleId: 'badge-circle',
  textId: 'badge-text',
  palette,
})

describe('the cluster badge', () => {
  test('is a filled circle drawn under the number, on clusters only', () => {
    expect(circle.type).toBe('circle')
    expect(text.type).toBe('symbol')
    for (const layer of [circle, text]) expect(layer.filter).toEqual(['has', 'point_count'])
    expect(circle.paint['circle-radius']).toBeGreaterThanOrEqual(8)
    expect(circle.paint['circle-color']).toBe(palette.background)
    expect(text.paint['text-color']).toBe(palette.foreground)
  })

  test('the number is centered on the circle, with no square halo around it', () => {
    expect(text.paint['text-translate']).toEqual(circle.paint['circle-translate'])
    expect(text.layout['text-offset']).toBeUndefined()
    expect(text.paint['text-halo-width'] ?? 0).toBe(0)
  })

  test('the circle has a light edge, so it stands out from the toilet icon under it', () => {
    expect(circle.paint['circle-stroke-color']).toBe(palette.foreground)
    expect(circle.paint['circle-stroke-width']).toBeGreaterThan(0)
  })
})
