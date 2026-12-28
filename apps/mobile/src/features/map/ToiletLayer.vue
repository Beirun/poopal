<script setup lang="ts">
import { clusterBadgeLayers } from './cluster-badge'
import type { MapPoint } from '@poopal/shared'
import type { GeoJSONSource, MapGeoJSONFeature, MapMouseEvent } from 'maplibre-gl'
import { onBeforeUnmount, useId, watch } from 'vue'
import { useMap } from '@/components/ui/map/composables/use-map'
import { useMapLayer } from '@/components/ui/map/composables/use-map-layer'
import { useResolvedTheme } from '@/components/ui/map/composables/use-resolved-theme'
import {
  toFeatureCollection,
  type Bounds,
  type ToiletProperties,
  type MapTarget,
  STREET_ZOOM,
} from './map-data'
import { drawToiletImage, TOILET_IMAGE } from './toilet-icon'

const props = defineProps<{
  points: readonly MapPoint[]
  target: MapTarget | null
  selectedId: string | null
  /** The user is placing a pin. Taps on toilets and clusters then mean "put the pin here", not "open it". */
  pinning: boolean
  pin: { lat: number; lng: number } | null
}>()
const emit = defineEmits<{
  select: [id: string]
  move: [bounds: Bounds]
  tap: [point: { lat: number; lng: number }]
  /** A finger or the mouse went down on the map, or the wheel turned: the user is using it. */
  interact: []
}>()

const { map, isLoaded } = useMap()
const id = useId()
const source = `toilets-${id}`
const clusterLayer = `toilet-clusters-${id}`
const clusterCount = `toilet-cluster-count-${id}`
const clusterBadge = `toilet-cluster-badge-${id}`
const pointLayer = `toilet-points-${id}`
const selectedLayer = `toilet-selected-${id}`
const pinSource = `new-pin-${id}`
const pinLayer = `new-pin-layer-${id}`
const theme = useResolvedTheme(() => undefined)

/** Light map: black badge, white toilet. Dark map: white badge, black toilet. */
const colors = () =>
  theme.value === 'dark'
    ? { background: '#fafafa', foreground: '#0a0a0a' }
    : { background: '#0a0a0a', foreground: '#fafafa' }

const pinData = (
  pin: { lat: number; lng: number } | null,
): import('maplibre-gl').GeoJSONSourceSpecification['data'] => ({
  type: 'FeatureCollection',
  features: pin
    ? [
        {
          type: 'Feature',
          properties: {},
          geometry: { type: 'Point', coordinates: [pin.lng, pin.lat] },
        },
      ]
    : [],
})

function reportBounds() {
  const m = map.value
  if (!m) return
  const b = m.getBounds()
  emit('move', { west: b.getWest(), south: b.getSouth(), east: b.getEast(), north: b.getNorth() })
}

useMapLayer(map, isLoaded, (m) => {
  const palette = colors()
  if (m.hasImage(TOILET_IMAGE)) m.removeImage(TOILET_IMAGE)
  const image = drawToiletImage(palette)
  m.addImage(TOILET_IMAGE, image, { pixelRatio: 2 })

  m.addSource(source, {
    type: 'geojson',
    data: toFeatureCollection(props.points),
    cluster: true,
    clusterMaxZoom: 15,
    clusterRadius: 50,
  })
  // A cluster is one toilet icon, bigger than a single one, with the number of toilets as a badge (FR-022).
  m.addLayer({
    id: clusterLayer,
    type: 'symbol',
    source,
    filter: ['has', 'point_count'],
    layout: { 'icon-image': TOILET_IMAGE, 'icon-size': 1.25, 'icon-allow-overlap': true },
  })
  // The count sits in a round badge at the cluster icon's top right (FR-032).
  for (const layer of clusterBadgeLayers({
    source,
    circleId: clusterBadge,
    textId: clusterCount,
    palette,
  }))
    m.addLayer(layer)
  m.addLayer({
    id: pointLayer,
    type: 'symbol',
    source,
    filter: ['!', ['has', 'point_count']],
    layout: { 'icon-image': TOILET_IMAGE, 'icon-size': 0.9, 'icon-allow-overlap': true },
  })
  m.addLayer({
    id: selectedLayer,
    type: 'circle',
    source,
    filter: ['all', ['!', ['has', 'point_count']], ['==', ['get', 'id'], props.selectedId ?? '']],
    paint: {
      'circle-radius': 22,
      'circle-color': 'transparent',
      'circle-stroke-width': 2,
      'circle-stroke-color': palette.background,
    },
  })

  // The pin the user is placing: a ring and a dot, drawn above everything else.
  m.addSource(pinSource, { type: 'geojson', data: pinData(props.pin) })
  m.addLayer({
    id: pinLayer,
    type: 'circle',
    source: pinSource,
    paint: {
      'circle-radius': 9,
      'circle-color': palette.background,
      'circle-stroke-width': 4,
      'circle-stroke-color': palette.foreground,
    },
  })

  const onCluster = async (e: MapMouseEvent) => {
    if (props.pinning) return
    const feature = m.queryRenderedFeatures(e.point, { layers: [clusterLayer] })[0]
    if (!feature) return
    const clusterId = feature.properties?.cluster_id as number
    const coordinates = (feature.geometry as unknown as { coordinates: [number, number] })
      .coordinates
    const zoom = await (m.getSource(source) as GeoJSONSource).getClusterExpansionZoom(clusterId)
    m.easeTo({ center: coordinates, zoom })
  }
  const onPoint = (e: MapMouseEvent & { features?: MapGeoJSONFeature[] }) => {
    if (props.pinning) return
    const properties = e.features?.[0]?.properties as ToiletProperties | undefined
    if (properties?.id) emit('select', properties.id)
  }
  const pointer = () => (m.getCanvas().style.cursor = 'pointer')
  const plain = () => (m.getCanvas().style.cursor = '')
  // Any tap on the map is a pin while the user is adding a toilet, even over a toilet icon.
  const onMapTap = (e: MapMouseEvent) => {
    if (props.pinning) emit('tap', { lat: e.lngLat.lat, lng: e.lngLat.lng })
  }
  const onInteract = () => emit('interact')
  for (const kind of ['mousedown', 'touchstart', 'wheel'] as const) m.on(kind, onInteract)
  m.on('click', onMapTap)
  m.on('click', clusterLayer, onCluster)
  m.on('click', pointLayer, onPoint)
  for (const layer of [clusterLayer, pointLayer]) {
    m.on('mouseenter', layer, pointer)
    m.on('mouseleave', layer, plain)
  }
  m.on('moveend', reportBounds)
  reportBounds()

  return () => {
    for (const kind of ['mousedown', 'touchstart', 'wheel'] as const) m.off(kind, onInteract)
    m.off('click', onMapTap)
    m.off('click', clusterLayer, onCluster)
    m.off('click', pointLayer, onPoint)
    for (const layer of [clusterLayer, pointLayer]) {
      m.off('mouseenter', layer, pointer)
      m.off('mouseleave', layer, plain)
    }
    m.off('moveend', reportBounds)
    try {
      for (const layer of [
        pinLayer,
        selectedLayer,
        pointLayer,
        clusterCount,
        clusterBadge,
        clusterLayer,
      ])
        if (m.getLayer(layer)) m.removeLayer(layer)
      for (const name of [pinSource, source]) if (m.getSource(name)) m.removeSource(name)
      if (m.hasImage(TOILET_IMAGE)) m.removeImage(TOILET_IMAGE)
    } catch {
      // The style may already be gone, for example after a theme switch.
    }
  }
})

watch(
  () => props.points,
  (points) => {
    const data = map.value?.getSource(source) as GeoJSONSource | undefined
    data?.setData(toFeatureCollection(points))
  },
)

watch(
  () => props.pin,
  (pin) => {
    const data = map.value?.getSource(pinSource) as GeoJSONSource | undefined
    data?.setData(pinData(pin) as never)
  },
)

// A crosshair tells the user the next tap places a pin.
watch(
  () => props.pinning,
  (pinning) => {
    const canvas = map.value?.getCanvas()
    if (canvas) canvas.style.cursor = pinning ? 'crosshair' : ''
  },
)

watch(
  () => props.selectedId,
  (selected) => {
    const m = map.value
    if (m?.getLayer(selectedLayer))
      m.setFilter(selectedLayer, [
        'all',
        ['!', ['has', 'point_count']],
        ['==', ['get', 'id'], selected ?? ''],
      ])
  },
)

watch(
  () => props.target,
  (target) => {
    const m = map.value
    if (!target || !m) return
    if (target.bounds) {
      // An area such as a city fits on screen as a whole, clear of the search bar and the controls at the
      // bottom, and never closer than street level (FR-036).
      const { south, west, north, east } = target.bounds
      m.fitBounds(
        [
          [west, south],
          [east, north],
        ],
        {
          padding: { top: 96, bottom: 120, left: 24, right: 24 },
          maxZoom: STREET_ZOOM,
          duration: 600,
        },
      )
      return
    }
    m.easeTo({
      center: [target.lng, target.lat],
      // A point keeps the current zoom when asked, and is otherwise shown at street level, never closer
      // (FR-036).
      ...(target.keepZoom ? {} : { zoom: Math.min(target.zoom ?? STREET_ZOOM, STREET_ZOOM) }),
      // The drawer covers the bottom half, so the point goes to the middle of the top half: a quarter of the
      // map's height above its center (FR-033).
      ...(target.aboveDrawer
        ? { offset: [0, -m.getContainer().clientHeight / 4] as [number, number] }
        : {}),
      duration: 600,
    })
  },
)

// In development the browser tests drive the map through this handle. It is not part of a production build.
if (import.meta.env.DEV) {
  watch(
    map,
    (m) => {
      if (!m) {
        window.__poopal?.registerMap(null)
        return
      }
      const settle = () => new Promise<void>((resolve) => m.once('idle', () => resolve()))
      window.__poopal?.registerMap({
        pointOf(id) {
          const feature = m
            .querySourceFeatures(source)
            .find((f) => f.properties?.id === id && !f.properties?.cluster)
          if (!feature) return null
          const [lng, lat] = (feature.geometry as unknown as { coordinates: [number, number] })
            .coordinates
          const { x, y } = m.project([lng, lat])
          return { x, y }
        },
        pin: () => (props.pin ? { lat: props.pin.lat, lng: props.pin.lng } : null),
        rendered() {
          // The layers appear a moment after the map loads, and while the map switches theme.
          if (!m.getLayer(clusterLayer) || !m.getLayer(pointLayer))
            return { clusters: [], toilets: [] }
          const found = m.queryRenderedFeatures({ layers: [clusterLayer, pointLayer] })
          const clusters = found
            .filter((f) => f.properties?.cluster)
            .map((f) => {
              const [lng, lat] = (f.geometry as unknown as { coordinates: [number, number] })
                .coordinates
              return { count: Number(f.properties?.point_count), ...m.project([lng, lat]) }
            })
          const toilets = found
            .filter((f) => !f.properties?.cluster)
            .map((f) => {
              const [lng, lat] = (f.geometry as unknown as { coordinates: [number, number] })
                .coordinates
              return { id: String(f.properties?.id), ...m.project([lng, lat]) }
            })
          return { clusters, toilets }
        },
        zoom: () => m.getZoom(),
        center: () => {
          const c = m.getCenter()
          return { lat: c.lat, lng: c.lng }
        },
        async setZoom(zoom) {
          m.jumpTo({ zoom })
          await settle()
        },
        async moveTo(lat, lng, zoom) {
          m.jumpTo({ center: [lng, lat], ...(zoom === undefined ? {} : { zoom }) })
          await settle()
        },
      })
    },
    { immediate: true },
  )
}

onBeforeUnmount(() => map.value?.off('moveend', reportBounds))
</script>

<template>
  <span class="hidden" aria-hidden="true" />
</template>
