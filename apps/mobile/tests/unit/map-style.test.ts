// The map's look comes from openstreetmap-style, bundled with the app (T184). The tiles and fonts come from
// OpenFreeMap. The styles and their icons ship inside the app, so each version uses the style it was tested
// with and nothing loads from GitHub.
import { describe, expect, test } from 'vitest'
import lightIcons from '../../public/map/sprites/roadmap-light.json'
import darkIcons from '../../public/map/sprites/roadmap-dark.json'
import dark from '../../src/lib/map-styles/roadmap-dark.json'
import light from '../../src/lib/map-styles/roadmap-light.json'
import { MAP_STYLES } from '../../src/lib/map-style'

const urlsIn = (style: object) => JSON.stringify(style).match(/https?:\/\/[^"\s]+/g) ?? []

describe('the map styles', () => {
  test('there is a light and a dark one', () => {
    expect(MAP_STYLES.light).toMatchObject({ version: 8 })
    expect(MAP_STYLES.dark).toMatchObject({ version: 8 })
  })

  test('their icons load from the app itself, under whatever origin it runs on', () => {
    expect(MAP_STYLES.light.sprite).toBe(`${window.location.origin}/map/sprites/roadmap-light`)
    expect(MAP_STYLES.dark.sprite).toBe(`${window.location.origin}/map/sprites/roadmap-dark`)
    // The icon sheets the styles name are in the app.
    expect(Object.keys(lightIcons).length).toBeGreaterThan(10)
    expect(Object.keys(darkIcons).length).toBeGreaterThan(10)
  })

  test('tiles and fonts come from OpenFreeMap, and nothing else outside the app', () => {
    for (const style of [MAP_STYLES.light, MAP_STYLES.dark]) {
      const outside = urlsIn(style).filter((u) => !u.startsWith(window.location.origin))
      expect(outside.length).toBeGreaterThan(0)
      for (const url of outside) expect(url).toMatch(/^https:\/\/tiles\.openfreemap\.org\//)
    }
  })

  test('nothing points at GitHub or CARTO', () => {
    const all = JSON.stringify(MAP_STYLES)
    expect(all).not.toMatch(/raw\.githubusercontent\.com|cartocdn|carto\.com/)
  })
})

// Below zoom 15 the building footprints are the same color as the land, so they cannot be seen, yet drawing
// them halved the frame rate on the 5,000-toilet map (SC-008: 21 fps against 40). They start at zoom 15 instead.
describe('the building footprints', () => {
  test('start at zoom 15, where they first differ from the land, in both themes', () => {
    for (const style of [MAP_STYLES.light, MAP_STYLES.dark]) {
      const buildings = style.layers.filter((l) => l.id.startsWith('building'))
      expect(buildings.map((l) => l.id)).toEqual(['building', 'building-top'])
      for (const layer of buildings) expect(layer.minzoom, layer.id).toBe(15)
    }
  })

  test('nothing else about the style changes', () => {
    const others = (layers: { id: string }[]) =>
      layers.filter((l) => !l.id.startsWith('building')).map((l) => JSON.stringify(l))
    expect(others(MAP_STYLES.light.layers)).toEqual(others(light.layers))
    expect(others(MAP_STYLES.dark.layers)).toEqual(others(dark.layers))
  })
})
