// The Content Security Policy of the native window (T182). It stays least privilege: the app's own scripts and
// files, the API, photo storage, and the map tiles, and nothing else.
import { describe, expect, test } from 'vitest'
import conf from '../../src-tauri/tauri.conf.json'

const csp = (conf.app.security as { csp: unknown }).csp as Record<string, string>
const sources = (directive: string) => (csp[directive] ?? '').split(/\s+/).filter(Boolean)

describe('the native Content Security Policy', () => {
  test('is turned on', () => {
    expect(csp).toBeTypeOf('object')
    expect(csp).not.toBeNull()
    expect(sources('default-src')).toEqual(["'self'"])
  })

  test('runs only the app’s own scripts: no inline code and no eval', () => {
    // Tauri adds a hash for the inline theme script in index.html when it builds the app.
    expect(sources('script-src')).toEqual(["'self'"])
    expect(Object.values(csp).join(' ')).not.toMatch(/'unsafe-eval'/)
  })

  test('blocks plugins, foreign base URLs, and foreign form targets', () => {
    expect(sources('object-src')).toEqual(["'none'"])
    expect(sources('base-uri')).toEqual(["'self'"])
    expect(sources('form-action')).toEqual(["'self'"])
  })

  test('connects only to Tauri, the API, photo storage, and the map tiles', () => {
    expect(sources('connect-src').sort()).toEqual(
      [
        "'self'",
        'ipc:',
        'http://ipc.localhost',
        'http://*:8787',
        'http://*:9000',
        'https://tiles.openfreemap.org',
      ].sort(),
    )
  })

  test('shows images from the app, previews, photo storage, and the map tiles', () => {
    expect(sources('img-src').sort()).toEqual(
      ["'self'", 'data:', 'blob:', 'http://*:9000', 'https://tiles.openfreemap.org'].sort(),
    )
  })

  test('never allows any host at all', () => {
    for (const [directive, value] of Object.entries(csp)) {
      expect(value.split(/\s+/), directive).not.toContain('*')
      expect(value.split(/\s+/), directive).not.toContain('https:')
      expect(value.split(/\s+/), directive).not.toContain('http:')
    }
  })
})
