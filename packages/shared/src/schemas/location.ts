import { z } from 'zod'
import { LOCATION_STATUSES, VOTES } from '../enums'
import { LIMITS } from '../limits'

export const LatSchema = z.number().min(-90).max(90)
export const LngSchema = z.number().min(-180).max(180)

/** data-model.md toilet_location.*: only the pin is required (FR-044). */
export const NewLocationSchema = z.object({
  lat: LatSchema,
  lng: LngSchema,
  hasBidet: z.boolean().default(false),
  floorNumber: z.number().int().min(LIMITS.floorMin).max(LIMITS.floorMax).nullable().optional(),
  nearby: z.string().max(LIMITS.nearbyMaxLength).nullable().optional(),
  otherDetails: z.string().max(LIMITS.otherDetailsMaxLength).nullable().optional(),
  photoIds: z.array(z.uuid()).max(LIMITS.photosPerLocation).default([]),
})
export type NewLocation = z.infer<typeof NewLocationSchema>
export type NewLocationInput = z.input<typeof NewLocationSchema>

export const MapPointSchema = z.object({
  id: z.uuid(),
  lat: LatSchema,
  lng: LngSchema,
  addressText: z.string(),
})
export type MapPoint = z.infer<typeof MapPointSchema>

export const NearbyPointSchema = MapPointSchema.extend({ distanceMeters: z.number().min(0) })
export type NearbyPoint = z.infer<typeof NearbyPointSchema>

export const LocationStatusSchema = z.enum(LOCATION_STATUSES)

/** The viewer's own vote on a location: up, down, or none yet. */
export const MyVoteSchema = z.enum(['up', 'down']).nullable()
export type MyVote = z.infer<typeof MyVoteSchema>

/**
 * A row of the list drawer. `voteCount` is upvotes minus downvotes (data-model.md location_vote),
 * `myVote` is the viewer's own, and `isOwn` says the viewer suggested it, so they cannot vote on it.
 */
export const ListItemSchema = z.object({
  id: z.uuid(),
  addressText: z.string(),
  status: LocationStatusSchema,
  lat: LatSchema,
  lng: LngSchema,
  voteCount: z.number().int(),
  myVote: MyVoteSchema,
  isOwn: z.boolean(),
})
export type ListItem = z.infer<typeof ListItemSchema>

/** A row of Suggestion History: one of the caller's own suggestions, in any status (FR-052e). */
export const SuggestionItemSchema = z.object({
  id: z.uuid(),
  addressText: z.string(),
  status: LocationStatusSchema,
  lat: LatSchema,
  lng: LngSchema,
  createdAt: z.iso.datetime(),
})
export type SuggestionItem = z.infer<typeof SuggestionItemSchema>

/** PUT /v1/locations/{id}/vote (FR-052a). */
export const VoteRequestSchema = z.object({ vote: z.enum(VOTES) })
export const VoteResultSchema = z.object({
  id: z.uuid(),
  voteCount: z.number().int(),
  myVote: MyVoteSchema,
})
export type VoteResult = z.infer<typeof VoteResultSchema>

export const PhotoSchema = z.object({ id: z.uuid(), url: z.url() })

export const LocationDetailsSchema = MapPointSchema.extend({
  hasBidet: z.boolean(),
  floorNumber: z.number().int().nullable().optional(),
  nearby: z.string().nullable().optional(),
  otherDetails: z.string().nullable().optional(),
  status: LocationStatusSchema,
  photos: z.array(PhotoSchema).max(LIMITS.photosPerLocation),
  enteredHereCount: z.number().int().min(0),
  viewerHasEntered: z.boolean(),
  createdAt: z.iso.datetime(),
})
export type LocationDetails = z.infer<typeof LocationDetailsSchema>
