// @vitest-environment node
// One place that says whether the floating tab bar is out of the way.
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test } from 'vitest'
import { useChrome } from '../../src/stores/chrome'

beforeEach(() => setActivePinia(createPinia()))

describe('the chrome store', () => {
  test('the tab bar is shown by default', () => {
    expect(useChrome().tabBarHidden).toBe(false)
  })

  test('several things can ask to hide it, and it comes back only when all of them let go', () => {
    const chrome = useChrome()
    chrome.hideTabBar('add-flow')
    chrome.hideTabBar('something-else')
    expect(chrome.tabBarHidden).toBe(true)
    chrome.showTabBar('add-flow')
    expect(chrome.tabBarHidden).toBe(true)
    chrome.showTabBar('something-else')
    expect(chrome.tabBarHidden).toBe(false)
  })

  test('asking twice, or letting go of something that never asked, does no harm', () => {
    const chrome = useChrome()
    chrome.hideTabBar('a')
    chrome.hideTabBar('a')
    chrome.showTabBar('a')
    expect(chrome.tabBarHidden).toBe(false)
    chrome.showTabBar('never-asked')
    expect(chrome.tabBarHidden).toBe(false)
  })
})
