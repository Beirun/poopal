import { sql } from 'drizzle-orm'
import {
  bigint,
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  pgSequence,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core'
import { user } from './auth-schema'

// Better Auth's tables (user, session, account, verification) are generated into auth-schema.ts.
// data-model.md user.role and user.email live there.
export * from './auth-schema'

/**
 * PostGIS geography point in SRID 4326. drizzle-kit quotes custom type names, so the first migration
 * was edited by hand to write `geography(Point,4326)` without quotes. Keep that in mind if the
 * migration is ever regenerated.
 */
const geography = customType<{ data: string; driverData: string }>({
  dataType: () => 'geography(Point,4326)',
})

/** Every insert and delete of an entry takes the next number. It is the sync cursor. */
export const entryChangeSeq = pgSequence('entry_change_seq')

/** data-model.md toilet_location */
export const toiletLocation = pgTable(
  'toilet_location',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    geom: geography('geom').notNull(),
    addressText: text('address_text').notNull(),
    hasBidet: boolean('has_bidet').notNull().default(false),
    floorNumber: smallint('floor_number'),
    nearby: text('nearby'),
    otherDetails: text('other_details'),
    status: text('status').notNull().default('pending'),
    submittedBy: text('submitted_by').references(() => user.id, { onDelete: 'set null' }),
    decidedBy: text('decided_by').references(() => user.id, { onDelete: 'set null' }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check(
      'toilet_location_status_check',
      sql`${t.status} in ('pending', 'approved', 'disapproved')`,
    ),
    // decided_at is null exactly while the suggestion is pending.
    check(
      'toilet_location_decided_check',
      sql`(${t.status} = 'pending') = (${t.decidedAt} is null)`,
    ),
    check('toilet_location_floor_check', sql`${t.floorNumber} between -10 and 200`),
    check('toilet_location_address_check', sql`length(btrim(${t.addressText})) > 0`),
    check('toilet_location_nearby_check', sql`length(${t.nearby}) <= 200`),
    check('toilet_location_details_check', sql`length(${t.otherDetails}) <= 1000`),
    index('toilet_location_geom_idx')
      .using('gist', t.geom)
      .where(sql`${t.status} = 'approved'`),
    index('toilet_location_status_created_idx').on(t.status, t.createdAt),
    index('toilet_location_submitter_idx').on(t.submittedBy, t.status),
    index('toilet_location_address_trgm_idx')
      .using('gin', sql`${t.addressText} gin_trgm_ops`)
      .where(sql`${t.status} = 'approved'`),
  ],
)

/** data-model.md photo */
export const photo = pgTable(
  'photo',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    locationId: uuid('location_id').references(() => toiletLocation.id, { onDelete: 'cascade' }),
    uploaderId: text('uploader_id').references(() => user.id, { onDelete: 'set null' }),
    storageKey: text('storage_key').notNull().unique(),
    contentType: text('content_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    // Null until the photo is attached to a location. Then 0 to 4, which caps a location at 5.
    position: smallint('position'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('photo_location_position_unique').on(t.locationId, t.position),
    check('photo_position_check', sql`${t.position} between 0 and 4`),
    check('photo_size_check', sql`${t.sizeBytes} > 0 and ${t.sizeBytes} <= 5242880`),
    check('photo_type_check', sql`${t.contentType} in ('image/jpeg', 'image/png', 'image/webp')`),
  ],
)

/** data-model.md poop_entry. The id is generated on the device. */
export const poopEntry = pgTable(
  'poop_entry',
  {
    id: uuid('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    loggedAt: timestamp('logged_at', { withTimezone: true }).notNull(),
    placeKind: text('place_kind').notNull(),
    locationId: uuid('location_id').references(() => toiletLocation.id, { onDelete: 'restrict' }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    changeSeq: bigint('change_seq', { mode: 'number' })
      .notNull()
      .default(sql`nextval('entry_change_seq')`),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('poop_entry_place_check', sql`${t.placeKind} in ('home', 'unpinned', 'location')`),
    // A location id is required exactly when the place is a pinned location.
    check(
      'poop_entry_location_check',
      sql`(${t.placeKind} = 'location') = (${t.locationId} is not null)`,
    ),
    index('poop_entry_user_seq_idx').on(t.userId, t.changeSeq),
    index('poop_entry_location_idx')
      .on(t.locationId)
      .where(sql`${t.deletedAt} is null`),
    index('poop_entry_user_logged_idx').on(t.userId, t.loggedAt),
  ],
)

/** data-model.md activity_record: one row per user per UTC day. */
export const activityRecord = pgTable(
  'activity_record',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    day: date('day', { mode: 'string' }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] }), index('activity_record_day_idx').on(t.day)],
)

/**
 * data-model.md location_vote: one regular user's upvote (1) or downvote (-1) on one suggestion. The
 * primary key keeps it to one vote per user per location (FR-052a). Votes go with the account and with the
 * location.
 */
export const locationVote = pgTable(
  'location_vote',
  {
    locationId: uuid('location_id')
      .notNull()
      .references(() => toiletLocation.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    value: smallint('value').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.locationId, t.userId] }),
    check('location_vote_value_check', sql`${t.value} in (-1, 1)`),
    index('location_vote_user_idx').on(t.userId),
  ],
)
