// @vitest-environment node
// MapLibre runs in a worker file that has to be found at a real address. Vite moves dependencies around,
// so the app points MapLibre at the file explicitly. Without that, the map never draws.
import { describe, expect, test, vi } from 'vitest'

describe('configureMapWorker', () => {
  test('gives MapLibre the address of its worker file, once', async () => {
    const setWorkerUrl = vi.fn()
    const { configureMapWorker } = await import('../../src/features/map/worker')
    configureMapWorker({ setWorkerUrl }, 'http://localhost:1420/assets/maplibre-gl-worker.js')
    configureMapWorker({ setWorkerUrl }, 'http://localhost:1420/assets/maplibre-gl-worker.js')
    expect(setWorkerUrl).toHaveBeenCalledTimes(1)
    expect(setWorkerUrl).toHaveBeenCalledWith('http://localhost:1420/assets/maplibre-gl-worker.js')
  })

  test('uses the worker file that ships with MapLibre', async () => {
    const { workerUrl } = await import('../../src/features/map/worker')
    expect(workerUrl).toMatch(/maplibre-gl-worker.*\.m?js/)
  })
})
