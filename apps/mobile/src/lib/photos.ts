// Getting a photo ready and uploading it (FR-043; research.md section 3.6). A photo is shrunk so its long side
// is at most 1600 px, which keeps it small enough to upload quickly and under the 5 MB limit. The app asks the
// API for a ticket, then sends the file straight to storage.
import { LIMITS, PHOTO_CONTENT_TYPES, type PhotoContentType } from '@poopal/shared'
import { ApiError, NetworkError } from './api-client'
import { services } from './services'

/** Phone cameras make big files. They are allowed in, up to this, because they are shrunk before upload. */
const MAX_ORIGINAL_BYTES = 50 * 1024 * 1024

export interface PreparedPhoto {
  blob: Blob
  contentType: PhotoContentType
  sizeBytes: number
}

export type FileCheck = { ok: true } | { ok: false; message: string }

/** Rejects what the app cannot take, with a message the user can act on. */
export function checkPhotoFile(file: Pick<File, 'type' | 'size'>): FileCheck {
  if (!(PHOTO_CONTENT_TYPES as readonly string[]).includes(file.type)) {
    return { ok: false, message: 'Use a JPEG, PNG, or WebP picture.' }
  }
  if (file.size <= 0) return { ok: false, message: 'That picture is empty.' }
  if (file.size > MAX_ORIGINAL_BYTES)
    return { ok: false, message: 'That picture is too large. Pick a smaller one.' }
  return { ok: true }
}

/** The size a picture should be drawn at so its long side is at most `max`, keeping its shape. */
export function fitWithin(width: number, height: number, max: number) {
  const long = Math.max(width, height)
  if (long <= max) return { width, height, scaled: false }
  const ratio = max / long
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
    scaled: true,
  }
}

/**
 * Shrinks a picture and returns it as a JPEG or WebP-safe blob under the size limit. A browser or the app's
 * webview does the drawing. PNG and WebP pictures are kept in their own type when small enough.
 */
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  const bitmap = await createImageBitmap(file)
  const { width, height, scaled } = fitWithin(bitmap.width, bitmap.height, LIMITS.photoMaxDimension)
  const keepOriginal = !scaled && file.size <= LIMITS.photoMaxBytes
  if (keepOriginal) {
    bitmap.close()
    return { blob: file, contentType: file.type as PhotoContentType, sizeBytes: file.size }
  }
  const canvas = new OffscreenCanvas(width, height)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
  // Lower the quality a little at a time until it fits, so a very detailed picture still goes through.
  for (const quality of [0.85, 0.7, 0.55, 0.4]) {
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality })
    if (blob.size <= LIMITS.photoMaxBytes)
      return { blob, contentType: 'image/jpeg', sizeBytes: blob.size }
  }
  throw new Error('That picture is too large to upload. Pick a smaller one.')
}

export interface PhotoUploadDeps {
  requestTicket(input: { contentType: PhotoContentType; sizeBytes: number }): Promise<{
    photoId: string
    uploadUrl: string
    headers: Record<string, string>
  }>
  /** Sends the bytes to storage. Reports progress from 0 to 1 when it can. */
  put(
    url: string,
    body: Blob,
    headers: Record<string, string>,
    onProgress?: (fraction: number) => void,
  ): Promise<void>
  wait(ms: number): Promise<void>
  maxAttempts: number
}

const BACKOFF_START_MS = 1000

/**
 * Uploads one prepared photo and returns its id for the suggestion. A dropped connection is retried with a
 * longer wait each time. Storage refusing the file is final, because trying again would not change the answer.
 */
export async function uploadPhoto(
  photo: PreparedPhoto,
  deps: PhotoUploadDeps,
  onProgress?: (fraction: number) => void,
): Promise<{ photoId: string }> {
  let ticket: Awaited<ReturnType<PhotoUploadDeps['requestTicket']>>
  try {
    ticket = await deps.requestTicket({
      contentType: photo.contentType,
      sizeBytes: photo.sizeBytes,
    })
  } catch (error) {
    if (error instanceof ApiError)
      throw new Error(`This picture was not accepted: ${error.message}`, { cause: error })
    throw new Error('Could not upload the picture. Check your connection and try again.', {
      cause: error,
    })
  }

  onProgress?.(0)
  for (let attempt = 1; ; attempt++) {
    try {
      await deps.put(
        ticket.uploadUrl,
        photo.blob,
        ticket.headers,
        onProgress ? (f) => onProgress(Math.min(1, Math.max(0, f))) : undefined,
      )
      onProgress?.(1)
      return { photoId: ticket.photoId }
    } catch (error) {
      const status = (error as { status?: number }).status
      if (status !== undefined && status >= 400 && status < 500)
        throw new Error('Storage refused the picture. Try a different one.', { cause: error })
      if (attempt >= deps.maxAttempts)
        throw new Error('Could not upload the picture. Check your connection and try again.', {
          cause: error,
        })
      await deps.wait(BACKOFF_START_MS * 2 ** (attempt - 1))
    }
  }
}

/** Sends bytes with XMLHttpRequest, because `fetch` cannot report upload progress. */
function putWithProgress(
  url: string,
  body: Blob,
  headers: Record<string, string>,
  onProgress?: (fraction: number) => void,
) {
  return new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open('PUT', url)
    for (const [name, value] of Object.entries(headers)) request.setRequestHeader(name, value)
    request.upload.onprogress = (event) =>
      event.lengthComputable && onProgress?.(event.loaded / event.total)
    request.onload = () =>
      request.status >= 200 && request.status < 300
        ? resolve()
        : reject(
            Object.assign(new Error(`Storage answered ${request.status}`), {
              status: request.status,
            }),
          )
    request.onerror = () => reject(new NetworkError())
    request.ontimeout = () => reject(new NetworkError())
    request.send(body)
  })
}

/** The real dependencies: the API for tickets, XMLHttpRequest for the upload. */
export const realUploadDeps = (): PhotoUploadDeps => ({
  requestTicket: (input) => services().api.post('/v1/uploads/photos', input),
  put: putWithProgress,
  wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  maxAttempts: 3,
})
