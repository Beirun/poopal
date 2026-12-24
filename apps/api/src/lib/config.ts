import { z } from 'zod'

const DEV_SECRET = 'dev-only-secret-change-me-dev-only-secret-change-me'

const list = (value: string) =>
  value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)

const EnvSchema = z
  .object({
    NODE_ENV: z.string().default('development'),
    PORT: z.coerce.number().int().default(8787),
    DATABASE_URL: z.string().default('postgres://poopal:poopal@localhost:5433/poopal'),
    API_BASE_URL: z.string().default('http://localhost:8787'),
    ALLOWED_ORIGINS: z
      .string()
      .default(
        'http://localhost:1420,tauri://localhost,http://tauri.localhost,https://tauri.localhost',
      ),
    SMTP_HOST: z.string().default('localhost'),
    SMTP_PORT: z.coerce.number().int().default(1025),
    S3_ENDPOINT: z.string().default('http://localhost:9000'),
    S3_PUBLIC_ENDPOINT: z.string().optional(),
    S3_REGION: z.string().default('us-east-1'),
    S3_ACCESS_KEY: z.string().default('poopaladmin'),
    S3_SECRET_KEY: z.string().default('poopaladmin123'),
    S3_BUCKET: z.string().default('poopal-photos'),
    AUTH_SECRET: z.string().default(DEV_SECRET),
    GEOCODER_USER_AGENT: z.string().default('Poopal/0.1 (+https://github.com/Beirun/poopal)'),
    LOG_LEVEL: z.string().optional(),
  })
  .refine(
    (env) =>
      env.NODE_ENV !== 'production' ||
      (env.AUTH_SECRET !== DEV_SECRET && env.AUTH_SECRET.length >= 32),
    {
      message: 'AUTH_SECRET must be set to a value of at least 32 characters in production',
      path: ['AUTH_SECRET'],
    },
  )

export function loadConfig(env: Record<string, string | undefined>) {
  const e = EnvSchema.parse(env)
  return {
    nodeEnv: e.NODE_ENV,
    port: e.PORT,
    databaseUrl: e.DATABASE_URL,
    baseUrl: e.API_BASE_URL,
    allowedOrigins: list(e.ALLOWED_ORIGINS),
    smtp: { host: e.SMTP_HOST, port: e.SMTP_PORT },
    s3: {
      endpoint: e.S3_ENDPOINT,
      /** The address clients use. It goes into presigned URLs, so a phone must be able to reach it. */
      publicEndpoint: e.S3_PUBLIC_ENDPOINT ?? e.S3_ENDPOINT,
      region: e.S3_REGION,
      accessKey: e.S3_ACCESS_KEY,
      secretKey: e.S3_SECRET_KEY,
      bucket: e.S3_BUCKET,
    },
    authSecret: e.AUTH_SECRET,
    /** Names the app to the geocoding service, which refuses library default agents. */
    geocoderUserAgent: e.GEOCODER_USER_AGENT,
    logLevel: e.LOG_LEVEL,
  }
}

export type Config = ReturnType<typeof loadConfig>

export const config: Config = loadConfig(process.env)
