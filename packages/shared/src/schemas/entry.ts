import { z } from 'zod'
import { PLACE_KINDS } from '../enums'

/**
 * data-model.md poop_entry.place_kind and poop_entry.location_id: a location id is required exactly
 * when the place is a pinned location (FR-017).
 */
export const NewEntrySchema = z
  .object({
    loggedAt: z.iso.datetime(),
    placeKind: z.enum(PLACE_KINDS),
    locationId: z.uuid().nullable().optional(),
  })
  .superRefine((entry, ctx) => {
    const hasLocation = entry.locationId != null
    if (entry.placeKind === 'location' && !hasLocation) {
      ctx.addIssue({
        code: 'custom',
        path: ['locationId'],
        message: 'A pinned place needs a location id',
      })
    }
    if (entry.placeKind !== 'location' && hasLocation) {
      ctx.addIssue({
        code: 'custom',
        path: ['locationId'],
        message: 'Home and Unpinned Location have no location id',
      })
    }
  })
export type NewEntry = z.infer<typeof NewEntrySchema>

export const EntrySchema = NewEntrySchema.and(z.object({ id: z.uuid() }))
export type Entry = z.infer<typeof EntrySchema>

export const EntryChangeSchema = z.object({
  id: z.uuid(),
  seq: z.number().int(),
  deleted: z.boolean(),
  entry: EntrySchema.optional(),
})
export type EntryChange = z.infer<typeof EntryChangeSchema>
