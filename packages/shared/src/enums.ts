export const ROLES = ['user', 'admin'] as const
export type Role = (typeof ROLES)[number]

/** Where an entry happened. Home and unpinned are placeholders with no location record. */
export const PLACE_KINDS = ['home', 'unpinned', 'location'] as const
export type PlaceKind = (typeof PLACE_KINDS)[number]

export const LOCATION_STATUSES = ['pending', 'approved', 'disapproved'] as const
export type LocationStatus = (typeof LOCATION_STATUSES)[number]

/** A vote as it is sent: `none` takes the user's vote back (FR-052a). */
export const VOTES = ['up', 'down', 'none'] as const
export type VoteChoice = (typeof VOTES)[number]

/** data-model.md user.gender. `unspecified` is "Prefer not to say" (FR-074b). */
export const GENDERS = ['male', 'female', 'unspecified'] as const
export type Gender = (typeof GENDERS)[number]

export const DECISIONS = ['approve', 'disapprove'] as const
export type Decision = (typeof DECISIONS)[number]

export const PHOTO_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export type PhotoContentType = (typeof PHOTO_CONTENT_TYPES)[number]

export const GRANULARITIES = ['day', 'month', 'year'] as const
export type Granularity = (typeof GRANULARITIES)[number]

/** The sync state of an entry stored on the device. */
export const SYNC_STATES = ['local', 'pending', 'synced'] as const
export type SyncState = (typeof SYNC_STATES)[number]
