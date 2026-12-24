// MapLibre does its heavy work in a worker. Vite prebundles dependencies into its own folder, and from
// there MapLibre cannot find its worker file. Importing the file with `?url` gives its real address, and
// `setWorkerUrl` hands that to MapLibre before any map is created.
import workerAddress from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'

export const workerUrl: string = workerAddress

let configured = false

/** Safe to call more than once. Only the first call does anything. */
export function configureMapWorker(
  maplibre: { setWorkerUrl(url: string): void },
  url: string = workerUrl,
) {
  if (configured) return
  configured = true
  maplibre.setWorkerUrl(url)
}
