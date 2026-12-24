import { isTauri } from './platform'

/** Where the session token lives. Research.md section 2.4: the Tauri store plugin on a device. */
export interface TokenStorage {
  get(): Promise<string | null>
  set(token: string): Promise<void>
  clear(): Promise<void>
}

export function createMemoryTokenStorage(): TokenStorage {
  let token: string | null = null
  return {
    get: async () => token,
    set: async (value) => {
      token = value
    },
    clear: async () => {
      token = null
    },
  }
}

export function createBrowserTokenStorage(key = 'poopal.token'): TokenStorage {
  return {
    get: async () => localStorage.getItem(key),
    set: async (value) => localStorage.setItem(key, value),
    clear: async () => localStorage.removeItem(key),
  }
}

export function createTauriTokenStorage(file = 'session.json'): TokenStorage {
  const open = async () => {
    const { load } = await import('@tauri-apps/plugin-store')
    return load(file, { defaults: {}, autoSave: false })
  }
  return {
    get: async () => (await (await open()).get<string>('token')) ?? null,
    set: async (value) => {
      const store = await open()
      await store.set('token', value)
      await store.save()
    },
    clear: async () => {
      const store = await open()
      await store.delete('token')
      await store.save()
    },
  }
}

export const createTokenStorage = (): TokenStorage =>
  isTauri() ? createTauriTokenStorage() : createBrowserTokenStorage()
