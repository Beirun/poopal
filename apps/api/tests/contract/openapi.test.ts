import { describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app'
import { bearer, call, signUp } from '../helpers'
import { contract, violations } from './support'

const app = buildApp()

describe('the served OpenAPI document', () => {
  test('documents only routes that exist in contracts/openapi.yaml', async () => {
    const res = await call(app, '/openapi.json')
    expect(res.status).toBe(200)
    const served = (await res.json()) as { paths: Record<string, Record<string, unknown>> }
    for (const [path, methods] of Object.entries(served.paths)) {
      const template = path.replace(/:([A-Za-z]+)/g, '{$1}')
      expect(contract.paths[template], `${path} is missing from the contract`).toBeDefined()
      for (const method of Object.keys(methods)) {
        expect(
          contract.paths[template]?.[method],
          `${method} ${path} is missing from the contract`,
        ).toBeDefined()
      }
    }
  })
})

describe('real responses match the contract', () => {
  test('GET /v1/me', async () => {
    const { token } = await signUp(app)
    const res = await call(app, '/v1/me', { headers: bearer(token) })
    expect(res.status).toBe(200)
    expect(violations('GET', '/v1/me', 200, await res.json())).toBeNull()
  })

  test('the checker catches a response that breaks the contract', () => {
    const errors = violations('GET', '/v1/me', 200, { id: 1, role: 'owner' })
    expect(errors).not.toBeNull()
    expect(errors?.length).toBeGreaterThan(0)
  })

  test('the checker reports routes and statuses that are not in the contract', () => {
    expect(violations('GET', '/v1/nothing', 200, {})?.[0]).toMatch(/not in the contract/)
    expect(violations('GET', '/v1/me', 418, {})?.[0]).toMatch(/no 418 response/)
  })
})
