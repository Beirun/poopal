// The number on a cluster of toilets, in a round badge at the icon's top right (FR-032). A filled circle is drawn
// first and the number on top of it, both moved by the same amount, so the number sits in the circle's middle.
import type { CircleLayerSpecification, SymbolLayerSpecification } from 'maplibre-gl'

/** The badge's offset from the cluster icon's center, in screen pixels: up and to the right. */
const OFFSET: [number, number] = [15, -15]

export function clusterBadgeLayers(options: {
  source: string
  circleId: string
  textId: string
  /** The toilet icon's colors. The badge uses the icon's dark fill with a light edge and a light number. */
  palette: { background: string; foreground: string }
}): [
  CircleLayerSpecification & { paint: NonNullable<CircleLayerSpecification['paint']> },
  SymbolLayerSpecification & {
    paint: NonNullable<SymbolLayerSpecification['paint']>
    layout: NonNullable<SymbolLayerSpecification['layout']>
  },
] {
  const clusters: ['has', string] = ['has', 'point_count']
  return [
    {
      id: options.circleId,
      type: 'circle',
      source: options.source,
      filter: clusters,
      paint: {
        'circle-radius': 9,
        'circle-color': options.palette.background,
        'circle-stroke-color': options.palette.foreground,
        'circle-stroke-width': 1.5,
        'circle-translate': OFFSET,
      },
    },
    {
      id: options.textId,
      type: 'symbol',
      source: options.source,
      filter: clusters,
      layout: {
        'text-field': '{point_count_abbreviated}',
        'text-font': ['Noto Sans Bold'],
        'text-size': 11,
        'text-allow-overlap': true,
        'text-ignore-placement': true,
      },
      paint: {
        'text-color': options.palette.foreground,
        'text-translate': OFFSET,
      },
    },
  ]
}
