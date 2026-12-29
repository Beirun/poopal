// @vitest-environment node
// The app icon from poopal-appicon.png: every native size Tauri builds from, the Android launcher icon, and the
// browser tab icon.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import background from '../../src-tauri/gen/android/app/src/main/res/values/ic_launcher_background.xml?raw'
import adaptive from '../../src-tauri/gen/android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml?raw'
import html from '../../index.html?raw'

const file = (path: string) =>
  readFileSync(fileURLToPath(new URL(`../../${path}`, import.meta.url)))
/** Width and height from a PNG's header. */
const size = (png: Buffer) => [png.readUInt32BE(16), png.readUInt32BE(20)]

describe('the app icon', () => {
  test('the source icon Tauri builds from is a large square PNG', () => {
    const png = file('src-tauri/icons/icon.png')
    expect(png.subarray(1, 4).toString()).toBe('PNG')
    const [w, h] = size(png)
    expect(w).toBe(h)
    expect(w).toBeGreaterThanOrEqual(512)
  })

  test('Android uses an adaptive icon on the brand brown, so no white shows around it', () => {
    expect(adaptive).toMatch(/<foreground android:drawable="@mipmap\/ic_launcher_foreground"\/>/)
    expect(adaptive).toMatch(/<background android:drawable="@color\/ic_launcher_background"\/>/)
    expect(background).toMatch(/<color name="ic_launcher_background">#945A30<\/color>/)
  })

  test('the browser tab shows it too', () => {
    expect(html).toMatch(/<link rel="icon" type="image\/png" href="\/favicon.png"/)
    expect(file('public/favicon.png').subarray(1, 4).toString()).toBe('PNG')
  })
})
