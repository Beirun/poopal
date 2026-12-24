/// <reference types="vite/client" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<object, object, unknown>
  export default component
}

interface Window {
  /** Set by src/lib/test-hooks.ts in development builds only. */
  __poopal?: {
    seed(entries: import('./lib/test-hooks').SeedEntry[]): Promise<void>
    clear(): Promise<void>
    toast(message: string): void
    map(): import('./lib/test-hooks').TestMap | null
    registerMap(map: import('./lib/test-hooks').TestMap | null): void
  }
}

declare module 'maplibre-gl/dist/maplibre-gl-worker.mjs?url' {
  const url: string
  export default url
}
