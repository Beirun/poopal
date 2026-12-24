// The toilet marker. Lucide's toilet shape is drawn into an image that MapLibre can place on the map, so
// toilets and clusters are one icon, in black or white to match the monochrome theme.
const TOILET_PATHS = [
  'M7 12h13a1 1 0 0 1 1 1 5 5 0 0 1-5 5h-.598a.5.5 0 0 0-.424.765l1.544 2.47a.5.5 0 0 1-.424.765H5.402a.5.5 0 0 1-.424-.765L7 18',
  'M8 18a5 5 0 0 1-5-5V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8',
]

export const TOILET_IMAGE = 'toilet-pin'
export const TOILET_SIZE = 36

/** Draws a round badge with a toilet in it, and returns its pixels (2x for sharp screens). */
export function drawToiletImage(options: {
  background: string
  foreground: string
  ratio?: number
}): ImageData {
  const ratio = options.ratio ?? 2
  const size = TOILET_SIZE * ratio
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')!
  context.scale(ratio, ratio)

  context.fillStyle = options.background
  context.strokeStyle = options.foreground
  context.lineWidth = 1.5
  context.beginPath()
  context.arc(TOILET_SIZE / 2, TOILET_SIZE / 2, TOILET_SIZE / 2 - 1.5, 0, Math.PI * 2)
  context.fill()
  context.stroke()

  // The icon is drawn on a 24 unit grid, centred in the badge.
  const scale = (TOILET_SIZE * 0.56) / 24
  const offset = (TOILET_SIZE - 24 * scale) / 2
  context.translate(offset, offset)
  context.scale(scale, scale)
  context.lineWidth = 2
  context.lineCap = 'round'
  context.lineJoin = 'round'
  for (const d of TOILET_PATHS) context.stroke(new Path2D(d))

  return context.getImageData(0, 0, size, size)
}
