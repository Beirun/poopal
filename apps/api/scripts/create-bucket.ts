// Creates the photo bucket in the development storage. Safe to run more than once.
import { CreateBucketCommand, S3Client } from '@aws-sdk/client-s3'

const bucket = process.env.S3_BUCKET ?? 'poopal-photos'

const client = new S3Client({
  endpoint: process.env.S3_HOST_ENDPOINT ?? 'http://localhost:9000',
  region: process.env.S3_REGION ?? 'us-east-1',
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY ?? 'poopaladmin',
    secretAccessKey: process.env.S3_SECRET_KEY ?? 'poopaladmin123',
  },
  // The default adds a checksum of an empty body to presigned URLs and breaks uploads.
  requestChecksumCalculation: 'WHEN_REQUIRED',
})

try {
  await client.send(new CreateBucketCommand({ Bucket: bucket }))
  console.log(`Created bucket ${bucket}`)
} catch (error) {
  const name = (error as { name?: string }).name
  if (name === 'BucketAlreadyOwnedByYou' || name === 'BucketAlreadyExists') {
    console.log(`Bucket ${bucket} already exists`)
  } else {
    throw error
  }
}
