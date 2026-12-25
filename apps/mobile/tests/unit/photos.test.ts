// @vitest-environment node
// Getting a photo ready and uploading it (US5 scenario 8; FR-043; research.md section 3.6).
import { PHOTO_CONTENT_TYPES } from '@poopal/shared'
import { describe, expect, test, vi } from 'vitest'
import { ApiError, NetworkError } from '../../src/lib/api-client'
import {
  checkPhotoFile,
  fitWithin,
  uploadPhoto,
  type PhotoUploadDeps,
  type PreparedPhoto,
} from '../../src/lib/photos'

const MB = 1024 * 1024
const file = (type: string, size: number) => ({ type, size, name: 'x' }) as unknown as File

describe('fitWithin (the long side is at most 1600 px)', () => {
  test('leaves a small picture alone', () => {
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600, scaled: false })
    expect(fitWithin(1600, 1200, 1600)).toEqual({ width: 1600, height: 1200, scaled: false })
  })

  test('shrinks a wide picture so its width is 1600, keeping the shape', () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200, scaled: true })
  })

  test('shrinks a tall picture so its height is 1600', () => {
    expect(fitWithin(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600, scaled: true })
  })

  test('never gives a side less than 1 pixel', () => {
    expect(fitWithin(100_000, 10, 1600)).toEqual({ width: 1600, height: 1, scaled: true })
  })

  test('rounds to whole pixels', () => {
    const r = fitWithin(3333, 2222, 1600)
    expect(Number.isInteger(r.width) && Number.isInteger(r.height)).toBe(true)
    expect(r.width).toBe(1600)
  })
})

describe('checkPhotoFile (type and size)', () => {
  test.each(PHOTO_CONTENT_TYPES)('accepts %s', (type) => {
    expect(checkPhotoFile(file(type, 1000))).toEqual({ ok: true })
  })

  test.each(['image/gif', 'image/heic', 'application/pdf', 'text/plain', ''])(
    'refuses %s with a message about the type',
    (type) => {
      const result = checkPhotoFile(file(type, 1000))
      expect(result).toMatchObject({ ok: false })
      expect((result as { message: string }).message).toMatch(/jpeg|png|webp/i)
    },
  )

  test('refuses an empty file', () => {
    expect(checkPhotoFile(file('image/jpeg', 0))).toMatchObject({ ok: false })
  })

  test('a big picture is allowed in, because it is shrunk before upload, up to a sensible ceiling', () => {
    expect(checkPhotoFile(file('image/jpeg', 30 * MB))).toEqual({ ok: true })
    const huge = checkPhotoFile(file('image/jpeg', 80 * MB))
    expect(huge).toMatchObject({ ok: false })
    expect((huge as { message: string }).message).toMatch(/too large|too big/i)
  })
})

function deps(overrides: Partial<PhotoUploadDeps> = {}) {
  const calls = { ticket: 0, put: 0, progress: [] as number[], waits: [] as number[] }
  const base: PhotoUploadDeps = {
    requestTicket: vi.fn(async () => {
      calls.ticket++
      return {
        photoId: crypto.randomUUID(),
        uploadUrl: 'http://storage.test/put',
        headers: { 'content-type': 'image/jpeg' },
      }
    }),
    put: vi.fn(async (_url, _body, _headers, onProgress) => {
      calls.put++
      onProgress?.(0.5)
      onProgress?.(1)
    }),
    wait: vi.fn(async (ms: number) => void calls.waits.push(ms)),
    maxAttempts: 3,
  }
  return { deps: { ...base, ...overrides }, calls }
}

const prepared = (bytes = 1234): PreparedPhoto => ({
  blob: { size: bytes, type: 'image/jpeg' } as Blob,
  contentType: 'image/jpeg',
  sizeBytes: bytes,
})

describe('uploadPhoto', () => {
  test('asks for a ticket with the real type and size, uploads to it, and returns the photo id', async () => {
    const { deps: d, calls } = deps()
    const result = await uploadPhoto(prepared(4321), d)
    expect(d.requestTicket).toHaveBeenCalledWith({ contentType: 'image/jpeg', sizeBytes: 4321 })
    expect(calls.put).toBe(1)
    expect(result.photoId).toMatch(/^[0-9a-f-]{36}$/)
  })

  test('sends the headers from the ticket, so the signature matches', async () => {
    const { deps: d } = deps()
    await uploadPhoto(prepared(), d)
    expect(d.put).toHaveBeenCalledWith(
      'http://storage.test/put',
      expect.anything(),
      { 'content-type': 'image/jpeg' },
      undefined,
    )
  })

  test('reports progress from 0 to 1', async () => {
    const { deps: d } = deps()
    const seen: number[] = []
    await uploadPhoto(prepared(), d, (p) => seen.push(p))
    expect(seen[0]).toBe(0)
    expect(seen.at(-1)).toBe(1)
    expect(seen).toEqual([...seen].sort((a, b) => a - b))
  })

  test('retries a dropped connection, waiting longer each time, and then succeeds', async () => {
    let n = 0
    const { deps: d, calls } = deps({
      put: vi.fn(async () => {
        if (++n < 3) throw new NetworkError()
      }),
    })
    const result = await uploadPhoto(prepared(), d)
    expect(result.photoId).toBeTruthy()
    expect(n).toBe(3)
    expect(calls.waits).toEqual([1000, 2000])
  })

  test('gives up after the last attempt with a clear error', async () => {
    const { deps: d } = deps({ put: vi.fn(async () => Promise.reject(new NetworkError())) })
    await expect(uploadPhoto(prepared(), d)).rejects.toThrow(/could not upload/i)
    expect(d.put).toHaveBeenCalledTimes(3)
  })

  test('a ticket that cannot be had is not retried more than a connection problem would be, and says why', async () => {
    const { deps: d } = deps({
      requestTicket: vi.fn(async () => {
        throw new ApiError('validation_failed', 422, 'Too big')
      }),
    })
    await expect(uploadPhoto(prepared(), d)).rejects.toThrow(/too big|not accepted/i)
    expect(d.requestTicket).toHaveBeenCalledTimes(1)
  })

  test('storage refusing the file is final, and is not retried', async () => {
    const { deps: d } = deps({
      put: vi.fn(async () => Promise.reject(Object.assign(new Error('403'), { status: 403 }))),
    })
    await expect(uploadPhoto(prepared(), d)).rejects.toThrow(/refused/i)
    expect(d.put).toHaveBeenCalledTimes(1)
  })

  test('uploading the same photo twice asks for two tickets, since each ticket is for one file', async () => {
    const { deps: d, calls } = deps()
    await uploadPhoto(prepared(), d)
    await uploadPhoto(prepared(), d)
    expect(calls.ticket).toBe(2)
  })
})
