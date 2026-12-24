// Photo storage over the S3 API (research.md section 3.6). The bucket is private. Photos are read through
// presigned URLs that last an hour, built with the public storage address so a phone can reach them.
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { LIMITS } from '@poopal/shared'
import { config } from '../lib/config'

export interface PhotoStorage {
  /** The client that talks to the storage service itself. */
  client: S3Client
  bucket: string
  /** The address clients use. It goes into presigned URLs. */
  publicEndpoint: string
  /** A time-limited URL that returns one stored photo. */
  readUrl(storageKey: string): Promise<string>
}

function createClient(endpoint: string) {
  return new S3Client({
    endpoint,
    region: config.s3.region,
    forcePathStyle: true,
    credentials: { accessKeyId: config.s3.accessKey, secretAccessKey: config.s3.secretKey },
    // The AWS default bakes a checksum of an empty body into presigned URLs, which breaks real uploads on
    // some servers. WHEN_REQUIRED leaves it out (research.md section 3.6).
    requestChecksumCalculation: 'WHEN_REQUIRED',
  })
}

export function createPhotoStorage(): PhotoStorage {
  const client = createClient(config.s3.endpoint)
  // A URL is signed for the address the caller will use, so signing needs a client for that address.
  const signer =
    config.s3.publicEndpoint === config.s3.endpoint
      ? client
      : createClient(config.s3.publicEndpoint)
  return {
    client,
    bucket: config.s3.bucket,
    publicEndpoint: config.s3.publicEndpoint,
    readUrl: (storageKey) =>
      getSignedUrl(signer, new GetObjectCommand({ Bucket: config.s3.bucket, Key: storageKey }), {
        expiresIn: LIMITS.photoUrlTtlSeconds,
      }),
  }
}

let shared: PhotoStorage | null = null

/** The storage the running server uses. */
export const photoStorage = (): PhotoStorage => (shared ??= createPhotoStorage())
