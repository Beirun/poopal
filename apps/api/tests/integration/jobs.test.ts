// Maintenance jobs: tombstone purge and the runner (data-model.md poop_entry.deleted_at).
import { describe, expect, test } from 'vitest'
import { db, sql } from '../../src/db/client'
import { createJobRunner } from '../../src/jobs'
import { purgeTombstones } from '../../src/jobs/purge-tombstones'
import { signUp, sleep } from '../helpers'
import { buildApp } from '../../src/app'

const DAY = 86_400_000

describe('purgeTombstones', () => {
  test('removes entries deleted more than 30 days ago and keeps everything else', async () => {
    const { user } = await signUp(buildApp())
    const now = new Date('2026-12-24T12:00:00Z')
    const add = async (deletedAt: Date | null) => {
      const id = crypto.randomUUID()
      await sql`insert into poop_entry (id, user_id, logged_at, place_kind, deleted_at)
        values (${id}, ${user!.id}, ${now.toISOString()}, 'home', ${deletedAt ? deletedAt.toISOString() : null})`
      return id
    }
    const old = await add(new Date(now.getTime() - 31 * DAY))
    const edge = await add(new Date(now.getTime() - 29 * DAY))
    const recent = await add(new Date(now.getTime() - 1 * DAY))
    const live = await add(null)

    const removed = await purgeTombstones(db, now)
    expect(removed).toBeGreaterThanOrEqual(1)
    const left = (await sql`select id from poop_entry where user_id = ${user!.id}`).map(
      (row) => row.id,
    )
    expect(left).not.toContain(old)
    expect(left).toEqual(expect.arrayContaining([edge, recent, live]))
  })
})

describe('createJobRunner', () => {
  test('runs each job on its own interval until stopped', async () => {
    let runs = 0
    const runner = createJobRunner([{ name: 'count', everyMs: 20, run: async () => void runs++ }])
    runner.start()
    await sleep(110)
    runner.stop()
    const stopped = runs
    expect(stopped).toBeGreaterThanOrEqual(3)
    await sleep(80)
    expect(runs).toBe(stopped)
  })

  test('starting twice does not run a job twice as often', async () => {
    let runs = 0
    const runner = createJobRunner([{ name: 'count', everyMs: 50, run: async () => void runs++ }])
    runner.start()
    runner.start()
    await sleep(120)
    runner.stop()
    expect(runs).toBeLessThanOrEqual(3)
  })

  test('a failing job is reported and does not stop the others', async () => {
    let good = 0
    const failures: string[] = []
    const runner = createJobRunner(
      [
        { name: 'bad', everyMs: 20, run: async () => Promise.reject(new Error('boom')) },
        { name: 'good', everyMs: 20, run: async () => void good++ },
      ],
      { onError: (name) => failures.push(name) },
    )
    runner.start()
    await sleep(110)
    runner.stop()
    expect(good).toBeGreaterThanOrEqual(3)
    expect(failures).toContain('bad')
    expect(failures).not.toContain('good')
  })

  test('does not start a job again while the last run is still going', async () => {
    let active = 0
    let overlaps = 0
    const runner = createJobRunner([
      {
        name: 'slow',
        everyMs: 10,
        run: async () => {
          active++
          if (active > 1) overlaps++
          await sleep(60)
          active--
        },
      },
    ])
    runner.start()
    await sleep(150)
    runner.stop()
    expect(overlaps).toBe(0)
  })
})
