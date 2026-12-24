// A small in-process runner for the two maintenance jobs (research.md section 3.10). One instance is
// enough for now, and each job's delete is safe to run twice if more instances run later.
import type { Db } from '../db/client'
import { systemClock } from '../lib/clock'
import { logger } from '../lib/logger'
import { photoStorage } from '../services/storage'
import { removeStaleUploads } from './cleanup-photos'
import { purgeTombstones } from './purge-tombstones'

export interface Job {
  name: string
  everyMs: number
  run: () => Promise<unknown>
}

export interface JobRunner {
  start(): void
  stop(): void
}

export function createJobRunner(
  jobs: Job[],
  options: { onError?: (name: string, error: unknown) => void } = {},
): JobRunner {
  const onError =
    options.onError ?? ((name, error) => logger.error({ err: error, job: name }, 'job failed'))
  let timers: ReturnType<typeof setInterval>[] = []

  return {
    start() {
      if (timers.length > 0) return
      timers = jobs.map((job) => {
        let running = false
        const tick = async () => {
          // A slow run is never joined by a second one.
          if (running) return
          running = true
          try {
            await job.run()
          } catch (error) {
            onError(job.name, error)
          } finally {
            running = false
          }
        }
        const timer = setInterval(() => void tick(), job.everyMs)
        timer.unref()
        return timer
      })
    },
    stop() {
      for (const timer of timers) clearInterval(timer)
      timers = []
    },
  }
}

const HOUR = 3_600_000

/** The jobs the server runs. More are added here as features need them. */
export const defaultJobs = (db: Db): Job[] => [
  {
    name: 'purge-tombstones',
    everyMs: 6 * HOUR,
    run: () => purgeTombstones(db, systemClock.now()),
  },
  {
    name: 'cleanup-photos',
    everyMs: HOUR,
    run: () => removeStaleUploads(db, photoStorage(), systemClock.now()),
  },
]
