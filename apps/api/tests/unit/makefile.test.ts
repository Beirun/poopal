// `make up` builds and starts the whole stack in the background and prints the addresses, like the team's other
// project (T195). `make -n` prints the commands a target would run without running them.
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'

const root = fileURLToPath(new URL('../../../../', import.meta.url))
const dryRun = (...args: string[]) =>
  execFileSync('make', ['-n', '--no-print-directory', ...args], { cwd: root, encoding: 'utf8' })

describe('make up', () => {
  test('builds and starts everything detached, waits until it is ready, then prints the addresses', () => {
    const out = dryRun('up')
    expect(out).toMatch(/^docker compose up -d --build --wait\s*$/m)
    for (const line of [
      'web     http://localhost:1420',
      'api     http://localhost:8787/openapi.json',
      'mailpit http://localhost:8025',
      'minio   http://localhost:9001',
    ])
      expect(out).toContain(line)
  })

  test('the printed addresses follow a moved port', () => {
    expect(dryRun('up', 'WEB_PORT=1421')).toContain('web     http://localhost:1421')
  })

  test('starts only the named services when asked', () => {
    expect(dryRun('up', 'SERVICES=api')).toMatch(/^docker compose up -d --build --wait api\s*$/m)
  })
})

describe('make reset and make down', () => {
  test('reset deletes the data, then starts again and waits', () => {
    const lines = dryRun('reset', 'SERVICES=api').split('\n')
    const down = lines.findIndex((l) => l.trim() === 'docker compose down -v')
    const up = lines.findIndex((l) => l.trim() === 'docker compose up -d --build --wait api')
    expect(down).toBeGreaterThanOrEqual(0)
    expect(up).toBeGreaterThan(down)
  })

  test('down stops everything and keeps the data', () => {
    expect(dryRun('down')).toMatch(/^docker compose down\s*$/m)
  })
})
