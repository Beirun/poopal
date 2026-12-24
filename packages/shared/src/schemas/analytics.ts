import { z } from 'zod'
import { GRANULARITIES } from '../enums'

export const GranularitySchema = z.enum(GRANULARITIES)

export const AnalyticsSummarySchema = z.object({
  activeUsersToday: z.number().int().min(0),
  newUsersToday: z.number().int().min(0),
  totalLocations: z.number().int().min(0),
  pendingLocations: z.number().int().min(0),
  asOf: z.iso.datetime(),
})
export type AnalyticsSummary = z.infer<typeof AnalyticsSummarySchema>

export const SeriesSchema = z.object({
  granularity: GranularitySchema,
  points: z.array(z.object({ period: z.string(), value: z.number().int().min(0) })),
})
export type Series = z.infer<typeof SeriesSchema>
