# Realtime events

The API pushes live updates over server-sent events from `GET /v1/events` (see [openapi.yaml](./openapi.yaml)). They cover FR-052 (status changes on open lists), SC-007 (decisions reach other screens within 2 seconds), the add button re-enabling at the suggestion limit (FR-038), and the "entries changed" ping that tells another device to sync.

## Connection

- The app reads the stream with `fetch` so it can send `Authorization: Bearer <token>`. A signed-out app connects without the header.
- Each message has an `event:` line with the type and a `data:` line with a JSON payload.
- The server sends a `ping` event about every 25 seconds so idle connections stay open. It is a normal named event, not an SSE comment line, because some server frameworks cannot emit comment lines and the app parses the stream itself. The app ignores `ping` apart from noting that the connection is alive.
- Watchdog: if the app receives nothing at all, pings included, for 60 seconds, it closes the connection and reconnects. Phones and proxies can drop a connection without telling either side, and this is how the app notices.
- There is no replay. After a reconnect, the app refetches what it shows: the locations list, the quota from `/v1/me`, and entry changes from `/v1/entries/changes`. It reconnects with exponential backoff, starting at 1 second and capped at 30 seconds.
- Events never carry personal details. Payloads hold ids, statuses, and counts only.

## Who receives what

| Event | Signed out | Signed-in user | Admin |
|-------|-----------|----------------|-------|
| `location.approved` | Yes | Yes | Yes |
| `ping` | Yes | Yes | Yes |
| `location.submitted` | No | Yes, for every suggestion | Yes, for every suggestion |
| `location.decided` | No | Yes, for every decision | Yes, for every decision |
| `location.voted` | No | Yes, for every vote | Yes, for every vote |
| `quota.changed` | No | Yes, for themselves | No |
| `entries.changed` | No | Yes, for their own entries | Yes, for their own entries |

The server decides who receives an event. A client cannot subscribe to someone else's events by changing a request.

## Events

### `location.approved`

A location became visible on the map. The app adds it to the map data and refreshes any open list.

```json
{
  "id": "7b1c1f0e-5a2d-4c1e-9a7e-3f0c2d9b8a11",
  "lat": 14.5995,
  "lng": 120.9842,
  "addressText": "Rizal Park, Ermita, Manila"
}
```

### `location.submitted`

A new suggestion was saved as pending. For admins it adds a row to the top of the review list and raises the pending count. Every signed-in list shows pending suggestions (FR-049), so every signed-in app refreshes its open list.

```json
{
  "id": "7b1c1f0e-5a2d-4c1e-9a7e-3f0c2d9b8a11",
  "status": "pending",
  "addressText": "Rizal Park, Ermita, Manila",
  "lat": 14.5995,
  "lng": 120.9842
}
```

### `location.decided`

An admin approved or disapproved a suggestion. The row's status changes and, for other admins, the check and X buttons disappear. This is how the second of two admins learns the location was already decided. A regular user's list drops someone else's suggestion once it is disapproved, and turns its vote buttons off once it is approved.

```json
{
  "id": "7b1c1f0e-5a2d-4c1e-9a7e-3f0c2d9b8a11",
  "status": "approved",
  "decidedAt": "2026-12-23T10:15:30Z"
}
```

`status` is `approved` or `disapproved`. An approved decision is also followed by `location.approved` for everyone.

### `location.voted`

A regular user voted on a pending suggestion, changed their vote, or took it back (FR-052a). The app puts the new count on that row of an open list. The voter's own app shows its change at once from the answer to `PUT /v1/locations/{id}/vote`, and the event carries no voter, so nobody learns who voted which way.

```json
{
  "id": "7b1c1f0e-5a2d-4c1e-9a7e-3f0c2d9b8a11",
  "voteCount": 3
}
```

### `ping`

A heartbeat sent to every open stream about every 25 seconds. It carries no information.

```json
{}
```

### `quota.changed`

The signed-in user's count of pending suggestions changed. When `pending` drops below `limit`, the add button returns to normal (FR-038).

```json
{ "pending": 4, "limit": 5 }
```

### `entries.changed`

An entry was created or deleted from another device of the same user. The app pulls from `/v1/entries/changes` using its saved cursor.

```json
{ "seq": 1284 }
```

## Delivery path

The API writes the change, then runs `NOTIFY` on a PostgreSQL channel in the same transaction. Each API instance listens on the channels, filters by recipient, and writes to its open streams. This keeps the design working with more than one API instance, with no extra infrastructure.

## Tests that cover this contract

- An approval produces `location.approved` for a signed-out stream and `location.decided` for the submitter and for admins, within 2 seconds.
- A stream without the bearer header never receives `location.submitted`, `location.decided`, `quota.changed`, or `entries.changed`.
- A regular user never receives another user's events.
- The pending count drop after a decision produces `quota.changed` for the submitter.
- An idle stream receives a `ping` at least every 30 seconds.
- The app reconnects after 60 seconds of silence, and refetches what it shows (a test with a fake clock).
