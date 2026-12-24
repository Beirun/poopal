// The development container only sees what docker-compose.yml mounts. The API's tsconfig extends a file at the
// repository root, and without it `tsx` silently falls back to its defaults: JSX then fails with "React is not
// defined", which broke the emailed password reset page in the container while the tests passed.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { parse } from 'yaml'

const root = (path: string) => fileURLToPath(new URL(`../../../../${path}`, import.meta.url))
const compose = parse(readFileSync(root('docker-compose.yml'), 'utf8')) as {
  services: { api: { volumes: string[] } }
}
const tsconfig = JSON.parse(readFileSync(root('apps/api/tsconfig.json'), 'utf8')) as {
  extends: string
}

describe('the API development container', () => {
  test('can see the tsconfig that the API extends', () => {
    expect(tsconfig.extends).toBe('../../tsconfig.base.json')
    const mounts = compose.services.api.volumes.map((v) => v.split(':'))
    const base = mounts.find(([from]) => from === './tsconfig.base.json')
    expect(base, 'tsconfig.base.json is mounted').toBeTruthy()
    expect(base![1]).toBe('/repo/tsconfig.base.json')
  })
})
