# Data Model: Poop Tracker and Toilet Finder

Phase 1 output for [plan.md](./plan.md). It covers the shared PostgreSQL database and the on-device SQLite database. Field lists describe meaning and rules. The exact column types live in the Drizzle schema and the local migrations once implementation starts.

## Overview

```text
user ──< poop_entry >── toilet_location ──< photo
 │                          ▲   └──< location_vote >── user
 ├──< activity_record       └── submitted_by / decided_by (user, nullable)
 └──< session, account, verification   (managed by Better Auth)
```

- A user owns many poop entries and many activity records.
- A poop entry points to at most one toilet location. Home and Unpinned Location entries point to none.
- A toilet location has at most 5 photos and records who suggested it and who decided it.
- "Entered here" figures are derived from poop entries, so there is no table for them.
- A toilet location has at most one vote per regular user, and its vote count is the sum of them.

## PostgreSQL (shared data)

### user (Better Auth, extended)

Better Auth owns the `user`, `session`, `account`, and `verification` tables. We add the role and the personal details.

| Field | Meaning and rules |
|-------|-------------------|
| id | Text id from Better Auth. |
| name | Display name (FR-074). |
| email | Unique. Used to sign in and to send reset links. |
| role | `user` or `admin`. Defaults to `user`. Clients can never set it, and sign-up always creates `user` (FR-028). Admins are created by the team (seed script or SQL). |
| created_at | Drives "new users today" and the registered-users chart. |
| first_name, last_name | 1 to 50 characters once trimmed. Required at sign-up, null for accounts made before Update 10 until set in Personal Info (FR-072a, FR-074a). |
| gender | `male`, `female`, or `unspecified` (Prefer not to say). Required at sign-up (FR-074b). |
| birthdate | A past day, not before 1900, giving an age of at least 13. Required at sign-up (FR-074a). |
| gender_changed_at, birthdate_changed_at | When each was last changed in Personal Info. Null after sign-up, so the first change is open at once. A change is refused until 60 days after the last one (FR-074c). Setting the value it already has is not a change. |
| terms_accepted_at | When the user agreed to the Terms and Conditions and the Privacy Policy at sign-up (FR-072b). |

Personal details change only through `PATCH /v1/me/profile`, which locks the row while it checks the 60-day rule. Better Auth's own update route accepts only the display name and image.

Deleting a user cascades to `session`, `account`, `poop_entry`, and `activity_record`. On `toilet_location`, `submitted_by` and `decided_by` become null instead (FR-075).

### toilet_location

A suggested or approved toilet.

| Field | Meaning and rules |
|-------|-------------------|
| id | UUID, server generated. |
| geom | Point on the map (`geography`, SRID 4326). Required, since the pin is the only required input (FR-044). |
| address_text | Readable location text. From reverse lookup of the pin, or the coordinates as text when none is found. Never empty. |
| has_bidet | Boolean, default false. |
| floor_number | Whole number from -10 to 200, null when not given. Zero is ground level and negative numbers are basements. |
| nearby | Text up to 200 characters, null when not given. |
| other_details | Text up to 1,000 characters, null when not given. |
| status | `pending`, `approved`, or `disapproved`. |
| submitted_by | User who suggested it, null after that account is deleted. |
| decided_by | Admin who decided it, null while pending and after that account is deleted. |
| decided_at | Time of the decision. Null exactly when status is `pending`. |
| created_at | Time of the suggestion. |

Indexes: a spatial index on `geom` for approved rows, `(status, created_at)` for the admin queue, `(submitted_by, status)` for the per-user pending count, and a trigram index on `address_text` for approved rows (search).

**State transitions**

```text
(create by regular user) ──► pending ──► approved       (admin confirms approve)
                                   └──► disapproved    (admin confirms disapprove)
(create by admin) ─────────────────────► approved
```

- `approved` and `disapproved` are final in this version (spec assumption).
- A decision applies only to a row that is still `pending`. The update checks the status inside the same statement, so the second of two concurrent admin decisions affects no row and the API answers `already_decided` (FR-057).
- Creating a `pending` row runs under the per-user advisory lock and counts that user's pending rows first. Five or more means the API answers `suggestion_limit_reached` (FR-038).

### location_vote

One regular user's vote on one suggestion (FR-052a to FR-052d).

| Field | Meaning and rules |
|-------|-------------------|
| location_id | The location voted on. Deleted with the location. |
| user_id | The voter. Deleted with the user, which takes the vote off every count (FR-075). |
| value | `1` for an upvote, `-1` for a downvote. Taking a vote back deletes the row. |
| updated_at | When the vote was last set or switched. |

The primary key is `(location_id, user_id)`, so a user has at most one vote per location, and an index on `user_id` serves account deletion. A vote count is the sum of `value` for a location, zero when it has none.

- A vote is written only while the location is `pending`, and never by an admin. A regular user's new suggestion is saved with its submitter's upvote (FR-045), which they can take back or switch like any vote. The API locks the location row first, the same row an admin's decision updates, so a vote and a decision cannot cross, and no vote lands after the decision (FR-052b).
- After the decision the rows stay, so the count stays as it was when the location was decided.

### photo

| Field | Meaning and rules |
|-------|-------------------|
| id | UUID. |
| location_id | The location it belongs to. Null until attached, and deleted with the location. |
| uploader_id | User who uploaded it, null after account deletion. |
| storage_key | Object key in storage. Unique. |
| content_type | `image/jpeg`, `image/png`, or `image/webp`. |
| size_bytes | At most 5 MB. |
| position | 0 to 4, unique per location, which caps a location at 5 photos in the database itself. |
| created_at | Upload time. Rows with no `location_id` older than 24 hours are deleted along with their objects. |

### poop_entry

One recorded poop, shared across a user's devices.

| Field | Meaning and rules |
|-------|-------------------|
| id | UUID generated on the device. Idempotent upserts use it (FR-025, FR-026). |
| user_id | Owner. Deleted with the user. |
| logged_at | Time the poop was logged, a UTC timestamp. Not more than 5 minutes in the future. |
| place_kind | `home`, `unpinned`, or `location`. |
| location_id | Required when `place_kind` is `location`, and null otherwise (a check constraint enforces both directions, FR-017). Points to an approved location. Never changes after the entry is saved (FR-023). |
| deleted_at | Set when the user deletes the entry. The row stays as a tombstone so other devices can learn about it, then is purged after 30 days. |
| change_seq | Number from a global sequence, assigned on every insert and every delete. It is the sync cursor for `GET /entries/changes`. |
| created_at | Row creation time. |

Indexes: `(user_id, change_seq)` for sync, `(location_id)` where `deleted_at` is null for the "entered here" figures, and `(user_id, logged_at)`.

**Derived figures**

- "N have entered here" for a location: the number of different `user_id` values among its rows where `deleted_at` is null.
- "Has entered" for the viewer: any such row for that user.
- Entries that are still waiting on a device are not in this table, so they are not counted until sent (spec assumption).

### activity_record

| Field | Meaning and rules |
|-------|-------------------|
| user_id | Deleted with the user. |
| day | UTC date. |
| created_at | When the first ping for that day arrived. |

The primary key is `(user_id, day)`, so repeat pings the same day change nothing (FR-066). The API rejects pings dated in the future or more than 7 days old.

### Admin figures (queries over the tables above)

| Figure | Source |
|--------|--------|
| Users active today | Count of `activity_record` rows for today's UTC date. |
| New users today | Count of `user` rows created today (UTC). |
| Total locations | Count of `toilet_location` with status `approved`. |
| Current suggested locations | Count of `toilet_location` with status `pending`. |
| Registered users over time | Running total of `user.created_at` per day, month, or year. Day covers 30 days, month covers 12 months, year covers every year since launch. |
| Active users per period | Count of distinct `user_id` in `activity_record` per day, month, or year, with the same ranges. |

Periods with no data return zero values, not gaps (spec scenario for admin analytics). Only counts leave the API (FR-067).

### Validation rules from the spec

- Only the pin is required to suggest a location. Every other field is optional (FR-044).
- At most 5 photos per location, 5 MB each, in JPEG, PNG, or WebP.
- A regular user has at most 5 pending locations. Admins have no limit and their locations are approved on creation (FR-038, FR-046).
- Only an admin may decide a location, and only while it is pending (FR-053 to FR-057).
- Only a regular user may vote, once per location, and only while it is pending. A new suggestion starts with its submitter's upvote (FR-045, FR-052a to FR-052d).
- Passwords, reset links, and sessions follow Better Auth's rules, with a 1-hour reset link lifetime (FR-073).

## SQLite (on device)

The device database holds everything the tracker Dashboard reads. It is created by migrations that run when the app starts.

### local_entry

| Field | Meaning and rules |
|-------|-------------------|
| id | UUID, the same value later used in PostgreSQL. |
| owner_id | Null for entries made while signed out. The user id for entries made while signed in. |
| logged_at | UTC time as ISO-8601 text. Views convert it to the device's time zone for days and weeks. |
| place_kind | `home`, `unpinned`, or `location`. |
| location_id | Set when `place_kind` is `location`. |
| location_label | The location text copied at save time, so the history can show the name offline. |
| sync_state | `local` for entries with no owner, `pending` when a create or delete still has to be sent, `synced` once the server has it. |
| deleted_at | Set when the user deletes the entry. A pending delete is sent, then the row is removed. A delete of an entry that never left the device removes the row at once. |
| server_seq | The server `change_seq` last seen for this row. |
| created_at | Local creation time. |

Rules:

- Signed-out screens read rows where `owner_id` is null. Signed-in screens read rows where `owner_id` is the current user.
- **Sign-in carry-over**: every row with a null `owner_id` gets the user's id and the state `pending`. The push is idempotent, so a retry cannot duplicate anything (FR-026).
- **Sign-out**: rows owned by the user are removed from the device after the pending-entries warning. Rows with no owner remain (FR-076).
- **Account deletion**: rows owned by the user are removed from the device.

### sync_meta

Key and value pairs. Holds the last `change_seq` pulled, and the last time the entries were pulled.

### activity_outbox

| Field | Meaning and rules |
|-------|-------------------|
| day | UTC date text, primary key. |
| occurred_at | When the app opened or returned. |
| sent | 0 or 1. Unsent rows are posted when the network returns (FR-066). |

### app_setting

Key and value pairs for device settings, such as the dark mode choice (FR-071).

### Views the screens need

All of these are plain queries over `local_entry` filtered by owner, with deleted rows left out:

- **Count card and history**: rows inside the selected period, newest first.
- **Calendar**: rows grouped by local calendar day, giving the icon and the badge count.
- **Chart**: rows grouped by local day across the selected week, month, or year.

## Realtime events

The event types and payloads are in [contracts/realtime-events.md](./contracts/realtime-events.md). The HTTP endpoints are in [contracts/openapi.yaml](./contracts/openapi.yaml).
