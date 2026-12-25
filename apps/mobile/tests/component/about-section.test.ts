// The map data credit, now that the map no longer shows it (research.md section 9).
// OpenStreetMap's licence requires the credit, and the map style's CC BY 4.0 design asks for the attribution the
// tile source returns: OpenFreeMap, OpenMapTiles, OpenStreetMap (T184).
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import AboutSection from '../../src/features/settings/AboutSection.vue'
import SettingsView from '../../src/features/settings/SettingsView.vue'
import { createAppRouter } from '../../src/router'

const links = (wrapper: ReturnType<typeof mount>) =>
  Object.fromEntries(wrapper.findAll('a').map((a) => [a.text(), a.attributes('href')]))

describe('AboutSection', () => {
  test('credits OpenFreeMap, OpenMapTiles, and OpenStreetMap contributors for the map', () => {
    const text = mount(AboutSection).text()
    expect(text).toMatch(/OpenFreeMap/)
    expect(text).toMatch(/©\s*OpenMapTiles/)
    expect(text).toMatch(/©\s*OpenStreetMap contributors/)
    expect(text).not.toMatch(/CARTO/)
  })

  test('links the credit to the pages the tile source names', () => {
    const found = links(mount(AboutSection))
    expect(found['OpenFreeMap']).toBe('https://openfreemap.org')
    expect(found['OpenMapTiles']).toBe('https://www.openmaptiles.org/')
    expect(found['OpenStreetMap']).toBe('https://www.openstreetmap.org/copyright')
  })

  test('opens the links safely, away from the app', () => {
    for (const a of mount(AboutSection).findAll('a')) {
      expect(a.attributes('target')).toBe('_blank')
      expect(a.attributes('rel')).toContain('noopener')
      expect(a.attributes('rel')).toContain('noreferrer')
    }
  })

  test('says what the map data is used for, so the credit is not a bare logo line', () => {
    expect(mount(AboutSection).text()).toMatch(/map/i)
  })

  test('has a heading, so it can be found by someone using a screen reader', () => {
    expect(mount(AboutSection).get('h2').text()).toBe('About')
  })
})

describe('the Settings screen', () => {
  beforeEach(() => setActivePinia(createPinia()))
  const settings = () =>
    mount(SettingsView, { global: { plugins: [createAppRouter(createMemoryHistory())] } })

  test('shows the About section', () => {
    const wrapper = settings()
    expect(wrapper.text()).toContain('About')
    expect(wrapper.text()).toMatch(/OpenStreetMap contributors/)
  })

  test('keeps clear of the floating tab bar', () => {
    expect(settings().get('section').classes()).toContain('pb-tabbar')
  })
})
