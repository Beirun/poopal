// The map's look: openstreetmap-style, light and dark, bundled with the app (src/lib/map-styles/README.md).
// The styles name their icons by an absolute address on GitHub. Each app version ships the icons it was tested
// with, so the address is pointed at the app's own copy, under whatever origin the app runs on (the dev server,
// the browser build, or a phone's WebView). Tiles and fonts come from OpenFreeMap.
import type { StyleSpecification } from 'maplibre-gl'
import dark from './map-styles/roadmap-dark.json'
import light from './map-styles/roadmap-light.json'

function withLocalIcons(style: unknown, name: string): StyleSpecification {
  const path = `${import.meta.env.BASE_URL}map/sprites/${name}`
  // MapLibre needs a full address for the icons, so it is resolved against the page's own.
  const sprite = typeof window === 'undefined' ? path : new URL(path, window.location.href).href
  const spec = style as StyleSpecification
  // Below zoom 15 the building footprints have the land's color, so they cannot be seen, but drawing them
  // halved the frame rate on a map full of toilets (SC-008). They start at zoom 15, where they first show.
  const layers = spec.layers.map((layer) =>
    layer.id.startsWith('building') ? { ...layer, minzoom: 15 } : layer,
  )
  return { ...spec, layers, sprite }
}

export const MAP_STYLES = {
  light: withLocalIcons(light, 'roadmap-light'),
  dark: withLocalIcons(dark, 'roadmap-dark'),
}
