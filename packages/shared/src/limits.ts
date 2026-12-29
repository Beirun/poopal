// Numbers that the app and the API must agree on. Each one comes from the spec or data-model.md.
export const LIMITS = {
  /** A regular user may have this many suggestions waiting for review (FR-038). */
  suggestionPending: 5,
  photosPerLocation: 5,
  photoMaxBytes: 5 * 1024 * 1024,
  /** The app shrinks photos to this many pixels on the long side before uploading. */
  photoMaxDimension: 1600,
  /** Lifetime of a presigned photo read URL. */
  photoUrlTtlSeconds: 3600,
  /** Nearest toilets shown in the Log new entry drawer (FR-015). */
  nearbyLimit: 10,
  /** Most map points returned for one map area. */
  mapPointsMax: 5000,
  listPageMax: 100,
  /** The server sends a ping this often, and the app reconnects after the watchdog time. */
  pingIntervalMs: 25_000,
  watchdogMs: 60_000,
  reconnectBackoffMinMs: 1000,
  reconnectBackoffMaxMs: 30_000,
  /** The admin confirmation dialog counts down from this (FR-054). */
  decisionCountdownSeconds: 10,
  /** data-model.md poop_entry.logged_at: not more than this far in the future. */
  entryFutureSkewMs: 5 * 60_000,
  /** data-model.md activity_record: pings older than this many days are rejected. */
  activityMaxAgeDays: 7,
  /** data-model.md poop_entry.deleted_at: tombstones are purged after this many days. */
  tombstoneRetentionDays: 30,
  /** Password reset links last one hour (FR-073). */
  resetTokenTtlSeconds: 3600,
  /** data-model.md toilet_location.floor_number */
  floorMin: -10,
  floorMax: 200,
  /** data-model.md toilet_location.nearby */
  nearbyMaxLength: 200,
  /** data-model.md toilet_location.other_details */
  otherDetailsMaxLength: 1000,
  /** data-model.md user.first_name, user.last_name, user.name (FR-074a) */
  nameMaxLength: 50,
  /** data-model.md user.birthdate: the earliest year, and the youngest age (FR-074a). */
  birthYearMin: 1900,
  minimumAge: 13,
  /** Gender and birthdate can be changed again this many days after a change (FR-074c). */
  profileLockDays: 60,
} as const
