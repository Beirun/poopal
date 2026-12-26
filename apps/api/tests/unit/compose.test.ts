// The development stack in docker-compose.yml (FR-077 to FR-083). One `docker compose up` starts every service
// and the app in a browser, so these checks read the file that does it.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { parse } from 'yaml'

type Service = {
  image?: string
  build?: unknown
  command?: string | string[]
  ports?: string[]
  volumes?: string[]
  environment?: Record<string, string>
  depends_on?: Record<string, { condition: string }>
  healthcheck?: { test: string[] }
  restart?: string
}

const root = (path: string) => fileURLToPath(new URL(`../../../../${path}`, import.meta.url))
const raw = readFileSync(root('docker-compose.yml'), 'utf8')
const compose = parse(raw) as { name?: string; services: Record<string, Service> }
const services = compose.services
const tsconfig = JSON.parse(readFileSync(root('apps/api/tsconfig.json'), 'utf8')) as {
  extends: string
}
const commandText = (service: Service) =>
  Array.isArray(service.command) ? service.command.join(' ') : (service.command ?? '')

describe('the API development container', () => {
  // The container only sees what docker-compose.yml mounts. The API's tsconfig extends a file at the repository
  // root, and without it `tsx` silently falls back to its defaults: JSX then fails with "React is not defined",
  // which broke the emailed password reset page in the container while the tests passed.
  test('can see the tsconfig that the API extends', () => {
    expect(tsconfig.extends).toBe('../../tsconfig.base.json')
    const mounts = services.api!.volumes!.map((v) => v.split(':'))
    const base = mounts.find(([from]) => from === './tsconfig.base.json')
    expect(base, 'tsconfig.base.json is mounted').toBeTruthy()
    expect(base![1]).toBe('/repo/tsconfig.base.json')
  })
})

describe('one docker compose up starts everything (FR-077)', () => {
  test('the stack has a fixed project name and every service, the app included', () => {
    expect(compose.name).toBe('poopal')
    expect(Object.keys(services).sort()).toEqual(
      ['api', 'mailpit', 'postgres', 's3', 'setup', 'web'].sort(),
    )
  })

  // Fixed names, so `docker ps` shows poopal-api rather than poopal-api-1 (T195).
  test('every container has a fixed name: poopal- and the service, with no number suffix', () => {
    for (const [name, service] of Object.entries(services))
      expect((service as { container_name?: string }).container_name, name).toBe(`poopal-${name}`)
  })

  test('it needs no .env file: every setting it reads has a default', () => {
    const withoutDefault = [...raw.matchAll(/\$\{([A-Z0-9_]+)\}/g)].map((m) => m[1])
    expect(withoutDefault).toEqual([])
  })

  test('the app runs in the browser build with live reload, and talks to the API on the host port', () => {
    const web = services.web!
    expect(web.build).toBeTruthy()
    expect(commandText(web)).toContain('--host 0.0.0.0')
    expect(web.environment?.VITE_API_BASE_URL).toBe('http://localhost:${API_PORT:-8787}')
    const mounts = web.volumes!.map((v) => v.split(':')[0])
    expect(mounts).toEqual(expect.arrayContaining(['./apps/mobile', './packages/shared']))
  })

  test('the API allows the app origin, wherever its port was moved', () => {
    expect(services.api!.environment?.ALLOWED_ORIGINS).toContain(
      'http://localhost:${WEB_PORT:-1420}',
    )
  })
})

describe('the first start prepares everything (FR-078, FR-083)', () => {
  test('a one-shot setup service creates the bucket, applies migrations, then seeds an empty database', () => {
    const setup = services.setup!
    expect(setup.restart).toBe('no')
    const steps = commandText(setup)
    const order = ['bucket:create', 'db:migrate', 'seed:first-start'].map((s) => steps.indexOf(s))
    expect(order.every((i) => i >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(steps).toMatch(/^set -e|&&/)
  })

  test('setup waits for a healthy database and storage, and nothing starts on a failed setup', () => {
    expect(services.setup!.depends_on).toMatchObject({
      postgres: { condition: 'service_healthy' },
      s3: { condition: 'service_healthy' },
    })
    expect(services.s3!.healthcheck?.test.join(' ')).toContain('ready')
    expect(services.api!.depends_on).toMatchObject({
      setup: { condition: 'service_completed_successfully' },
      mailpit: { condition: 'service_healthy' },
    })
    expect(services.web!.depends_on).toHaveProperty('api')
  })
})

describe('ports can be moved with one setting each (FR-082)', () => {
  const expected: Record<string, string[]> = {
    postgres: ['${POSTGRES_PORT:-5433}:5432'],
    s3: ['${S3_PORT:-9000}:9000', '${S3_CONSOLE_PORT:-9001}:9001'],
    mailpit: ['${MAILPIT_SMTP_PORT:-1025}:1025', '${MAILPIT_PORT:-8025}:8025'],
    api: ['${API_PORT:-8787}:8787'],
    web: ['${WEB_PORT:-1420}:1420'],
  }

  test('every published port reads its own variable with the old default', () => {
    for (const [name, ports] of Object.entries(expected)) {
      expect(services[name]!.ports, name).toEqual(ports)
    }
    expect(services.setup!.ports).toBeUndefined()
  })

  test('addresses the browser uses follow the moved ports', () => {
    const env = services.api!.environment!
    expect(env.API_BASE_URL).toBe('${API_BASE_URL:-http://localhost:${API_PORT:-8787}}')
    expect(env.S3_PUBLIC_ENDPOINT).toBe('${S3_PUBLIC_ENDPOINT:-http://localhost:${S3_PORT:-9000}}')
  })
})
