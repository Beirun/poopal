// Dark mode (FR-071). The choice is kept in the device database (`app_setting`) and mirrored in
// localStorage, which can be read before the app has started, so the first paint is already the right look.
import { defineStore } from 'pinia'
import { ref } from 'vue'
import { openLocalDb } from './local-db'

export const DARK_KEY = 'dark_mode'
/** Read by the page itself before the app loads. Keep the name in step with index.html. */
export const DARK_CACHE_KEY = 'poopal.dark'

function apply(dark: boolean) {
  document.documentElement.classList.toggle('dark', dark)
  // Light is named too. Without it the map falls back to the device's appearance setting (FR-031a).
  document.documentElement.classList.toggle('light', !dark)
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
  try {
    localStorage.setItem(DARK_CACHE_KEY, dark ? '1' : '0')
  } catch {
    // Storage can be unavailable. The database still holds the choice.
  }
}

export const useThemeStore = defineStore('theme', () => {
  const dark = ref(false)

  /** Reads the saved choice and applies it. Call once at startup. Anything unexpected means light. */
  async function init() {
    try {
      const db = await openLocalDb()
      const rows = await db.select<{ value: string }>(
        'select value from app_setting where key = ?',
        [DARK_KEY],
      )
      dark.value = rows[0]?.value === '1'
    } catch {
      dark.value = false
    }
    apply(dark.value)
  }

  /** Switches at once, then saves. */
  async function setDark(value: boolean) {
    dark.value = value
    apply(value)
    const db = await openLocalDb()
    await db.execute(
      'insert into app_setting (key, value) values (?, ?) on conflict(key) do update set value = excluded.value',
      [DARK_KEY, value ? '1' : '0'],
    )
  }

  return { dark, init, setDark }
})
