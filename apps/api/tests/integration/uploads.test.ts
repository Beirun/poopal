// POST /v1/uploads/photos and attaching photos to a suggestion, against the real dev storage (US5 scenario 8).
import { GetObjectCommand, HeadObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3'
import { afterAll, describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app'
import { sql } from '../../src/db/client'
import { removeStaleUploads } from '../../src/jobs/cleanup-photos'
import { createGeocoder, type GeocodeProvider } from '../../src/services/geocoder'
import { photoStorage } from '../../src/services/storage'
import { violations } from '../contract/support'
import { bearer, call, signUp } from '../helpers'

const quiet: GeocodeProvider = { search: async () => [], reverse: async () => null }
const app = buildApp({ geocoder: createGeocoder({ provider: quiet, minGapMs: 0 }) })

const presign = (token: string | null, body: unknown) =>
  call(app, '/v1/uploads/photos', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? bearer(token) : {}) },
    body: JSON.stringify(body),
  })

type Presigned = { photoId: string; uploadUrl: string; headers: Record<string, string> }

async function upload(token: string | null, bytes: Uint8Array, contentType = 'image/jpeg') {
  const res = await presign(token, { contentType, sizeBytes: bytes.length })
  expect(res.status).toBe(201)
  const ticket = (await res.json()) as Presigned
  const put = await fetch(ticket.uploadUrl, {
    method: 'PUT',
    body: bytes as BodyInit,
    headers: ticket.headers,
  })
  return { ticket, put }
}

const suggest = (token: string | null, body: unknown) =>
  call(app, '/v1/locations', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? bearer(token) : {}) },
    body: JSON.stringify(body),
  })

const pin = (n: number) => ({ lat: -55 + n * 0.001, lng: -130 + n * 0.001 })

afterAll(async () => {
  await sql`delete from toilet_location where ST_Y(geom::geometry) between -56 and -54 and ST_X(geom::geometry) between -131 and -129`
  await sql`delete from photo where storage_key like ${'photos/' + '%'} and uploader_id is null`
})

describe('POST /v1/uploads/photos', () => {
  test('gives a presigned address, an id, and the headers to send, in the contract shape (FR-043)', async () => {
    const { token } = await signUp(app)
    const res = await presign(token, { contentType: 'image/jpeg', sizeBytes: 1234 })
    expect(res.status).toBe(201)
    const body = await res.json()
    expect(violations('POST', '/v1/uploads/photos', 201, body)).toBeNull()
    expect(body.photoId).toMatch(/^[0-9a-f-]{36}$/)
    expect(new URL(body.uploadUrl).origin).toBe(new URL(photoStorage().publicEndpoint).origin)
  })

  test('needs a signed-in user', async () => {
    const res = await presign(null, { contentType: 'image/jpeg', sizeBytes: 100 })
    expect(res.status).toBe(401)
    expect(violations('POST', '/v1/uploads/photos', 401, await res.json())).toBeNull()
  })

  test.each([
    ['a type that is not an image the app accepts', { contentType: 'image/gif', sizeBytes: 100 }],
    ['an executable', { contentType: 'application/x-msdownload', sizeBytes: 100 }],
    ['no size', { contentType: 'image/jpeg' }],
    ['a size of zero', { contentType: 'image/jpeg', sizeBytes: 0 }],
    ['a negative size', { contentType: 'image/jpeg', sizeBytes: -5 }],
    [
      'a size over 5 MB (data-model.md photo.size_bytes)',
      { contentType: 'image/jpeg', sizeBytes: 5 * 1024 * 1024 + 1 },
    ],
    ['a size that is not a whole number', { contentType: 'image/jpeg', sizeBytes: 10.5 }],
  ])('refuses %s with 422 and the contract error', async (_label, body) => {
    const { token } = await signUp(app)
    const res = await presign(token, body)
    expect(res.status).toBe(422)
    expect(violations('POST', '/v1/uploads/photos', 422, await res.json())).toBeNull()
  })

  test.each(['image/jpeg', 'image/png', 'image/webp'])(
    'accepts %s and exactly 5 MB (data-model.md photo.content_type)',
    async (type) => {
      const { token } = await signUp(app)
      expect((await presign(token, { contentType: type, sizeBytes: 5 * 1024 * 1024 })).status).toBe(
        201,
      )
    },
  )

  test('records the upload as unattached, owned by the caller, with a storage key (photo.storage_key, photo.location_id)', async () => {
    const { token, user } = await signUp(app)
    const { photoId } = (await (
      await presign(token, { contentType: 'image/png', sizeBytes: 500 })
    ).json()) as Presigned
    const [row] =
      await sql`select uploader_id, location_id, storage_key, content_type, size_bytes, position from photo where id = ${photoId}`
    expect(row).toMatchObject({
      uploader_id: user!.id,
      location_id: null,
      content_type: 'image/png',
      size_bytes: 500,
      position: null,
    })
    expect(String(row!.storage_key)).toMatch(/^photos\/.+\.png$/)
  })
})

describe('the real upload to storage', () => {
  test('a PUT of real bytes to the presigned address succeeds, and the object is there with its type and size', async () => {
    const { token } = await signUp(app)
    const bytes = new Uint8Array(3000).fill(7)
    const { ticket, put } = await upload(token, bytes)
    expect(put.status).toBe(200)
    const [row] = await sql`select storage_key from photo where id = ${ticket.photoId}`
    const head = await photoStorage().client.send(
      new HeadObjectCommand({ Bucket: photoStorage().bucket, Key: row!.storage_key }),
    )
    expect(head.ContentLength).toBe(3000)
    expect(head.ContentType).toBe('image/jpeg')
    const got = await photoStorage().client.send(
      new GetObjectCommand({ Bucket: photoStorage().bucket, Key: row!.storage_key }),
    )
    expect(new Uint8Array(await got.Body!.transformToByteArray())).toEqual(bytes)
  })

  test('a file bigger than the size the ticket was signed for is refused by storage', async () => {
    const { token } = await signUp(app)
    const small = await presign(token, { contentType: 'image/jpeg', sizeBytes: 1000 })
    const ticket = (await small.json()) as Presigned
    const put = await fetch(ticket.uploadUrl, {
      method: 'PUT',
      body: new Uint8Array(5000).fill(1) as BodyInit,
      headers: ticket.headers,
    })
    expect(put.ok).toBe(false)
  })

  test('a different file type than the ticket was signed for is refused by storage', async () => {
    const { token } = await signUp(app)
    const ticket = (await (
      await presign(token, { contentType: 'image/jpeg', sizeBytes: 100 })
    ).json()) as Presigned
    const put = await fetch(ticket.uploadUrl, {
      method: 'PUT',
      body: new Uint8Array(100) as BodyInit,
      headers: { ...ticket.headers, 'content-type': 'text/html' },
    })
    expect(put.ok).toBe(false)
  })
})

describe('attaching photos to a suggestion', () => {
  test('attaches them in the order given, and the details show them (photo.position, photo.location_id)', async () => {
    const { token } = await signUp(app)
    const first = await upload(token, new Uint8Array(100).fill(1))
    const second = await upload(token, new Uint8Array(100).fill(2), 'image/png')
    const res = await suggest(token, {
      ...pin(1),
      photoIds: [second.ticket.photoId, first.ticket.photoId],
    })
    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body.photos.map((p: { id: string }) => p.id)).toEqual([
      second.ticket.photoId,
      first.ticket.photoId,
    ])
    const rows =
      await sql`select id, position, location_id from photo where location_id = ${body.id} order by position`
    expect(rows.map((r) => r.id)).toEqual([second.ticket.photoId, first.ticket.photoId])
    expect(rows.map((r) => r.position)).toEqual([0, 1])
    const fetched = await fetch(body.photos[0].url)
    expect(fetched.status).toBe(200)
  })

  test('a photo that was never uploaded is refused, and the suggestion is not saved', async () => {
    const { token, user } = await signUp(app)
    const res = await suggest(token, { ...pin(2), photoIds: [crypto.randomUUID()] })
    expect(res.status).toBe(422)
    const rows = await sql`select 1 from toilet_location where submitted_by = ${user!.id}`
    expect(rows).toHaveLength(0)
  })

  test('someone else’s photo cannot be used', async () => {
    const [owner, thief] = [await signUp(app), await signUp(app)]
    const theirs = await upload(owner.token, new Uint8Array(100))
    const res = await suggest(thief.token, { ...pin(3), photoIds: [theirs.ticket.photoId] })
    expect(res.status).toBe(422)
    const [row] = await sql`select location_id from photo where id = ${theirs.ticket.photoId}`
    expect(row!.location_id).toBeNull()
  })

  test('a photo that is already on a location cannot be used again', async () => {
    const { token } = await signUp(app)
    const photo = await upload(token, new Uint8Array(100))
    expect((await suggest(token, { ...pin(4), photoIds: [photo.ticket.photoId] })).status).toBe(201)
    expect((await suggest(token, { ...pin(5), photoIds: [photo.ticket.photoId] })).status).toBe(422)
  })

  test('the same photo listed twice is refused', async () => {
    const { token } = await signUp(app)
    const photo = await upload(token, new Uint8Array(100))
    expect(
      (await suggest(token, { ...pin(6), photoIds: [photo.ticket.photoId, photo.ticket.photoId] }))
        .status,
    ).toBe(422)
  })

  test('five photos are allowed and six are not (photo.position stays 0 to 4)', async () => {
    const { token } = await signUp(app)
    const five = await Promise.all(
      Array.from({ length: 5 }, (_, i) => upload(token, new Uint8Array(50).fill(i))),
    )
    expect(
      (await suggest(token, { ...pin(7), photoIds: five.map((p) => p.ticket.photoId) })).status,
    ).toBe(201)
    const six = await Promise.all(
      Array.from({ length: 6 }, (_, i) => upload(token, new Uint8Array(50).fill(i))),
    )
    expect(
      (await suggest(token, { ...pin(8), photoIds: six.map((p) => p.ticket.photoId) })).status,
    ).toBe(422)
  })

  test('a photo that was ticketed but never uploaded to storage is refused', async () => {
    const { token } = await signUp(app)
    const res = await presign(token, { contentType: 'image/jpeg', sizeBytes: 100 })
    const { photoId } = (await res.json()) as Presigned
    expect((await suggest(token, { ...pin(9), photoIds: [photoId] })).status).toBe(422)
  })

  test('a stored file that is not the size the ticket promised is refused', async () => {
    const { token } = await signUp(app)
    const { photoId } = (await (
      await presign(token, { contentType: 'image/jpeg', sizeBytes: 100 })
    ).json()) as Presigned
    const [row] = await sql`select storage_key from photo where id = ${photoId}`
    await photoStorage().client.send(
      new PutObjectCommand({
        Bucket: photoStorage().bucket,
        Key: row!.storage_key,
        Body: new Uint8Array(40),
        ContentType: 'image/jpeg',
      }),
    )
    expect((await suggest(token, { ...pin(10), photoIds: [photoId] })).status).toBe(422)
  })
})

describe('removing uploads nobody used (data-model.md photo.location_id, photo.created_at)', () => {
  test('deletes unattached uploads older than a day, with their stored files, and keeps everything else', async () => {
    const { token } = await signUp(app)
    const old = await upload(token, new Uint8Array(100).fill(1))
    const recent = await upload(token, new Uint8Array(100).fill(2))
    const attachedUpload = await upload(token, new Uint8Array(100).fill(3))
    await suggest(token, { ...pin(11), photoIds: [attachedUpload.ticket.photoId] })

    const keyOf = async (id: string) =>
      String((await sql`select storage_key from photo where id = ${id}`)[0]!.storage_key)
    const oldKey = await keyOf(old.ticket.photoId)
    await sql`update photo set created_at = now() - interval '25 hours' where id = ${old.ticket.photoId}`
    await sql`update photo set created_at = now() - interval '25 hours' where id = ${attachedUpload.ticket.photoId}`

    const removed = await removeStaleUploads(
      (await import('../../src/db/client')).db,
      photoStorage(),
      new Date(),
    )
    expect(removed).toBeGreaterThanOrEqual(1)
    expect(await sql`select 1 from photo where id = ${old.ticket.photoId}`).toHaveLength(0)
    expect(await sql`select 1 from photo where id = ${recent.ticket.photoId}`).toHaveLength(1)
    expect(await sql`select 1 from photo where id = ${attachedUpload.ticket.photoId}`).toHaveLength(
      1,
    )
    await expect(
      photoStorage().client.send(
        new HeadObjectCommand({ Bucket: photoStorage().bucket, Key: oldKey }),
      ),
    ).rejects.toThrow()
  })

  test('is one of the jobs the server runs, so it happens without anyone asking', async () => {
    const { defaultJobs } = await import('../../src/jobs')
    const { db } = await import('../../src/db/client')
    expect(defaultJobs(db).map((job) => job.name)).toEqual(
      expect.arrayContaining(['purge-tombstones', 'cleanup-photos']),
    )
  })
})
