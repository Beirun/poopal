-- Local database, version 1 (data-model.md, "SQLite (on device)").
-- The runner executes each statement on its own, so end every statement with a semicolon at the end of a
-- line and keep semicolons out of strings and comments.

create table if not exists local_entry (
  id text primary key,
  owner_id text,
  logged_at text not null,
  place_kind text not null check (place_kind in ('home', 'unpinned', 'location')),
  location_id text,
  location_label text,
  sync_state text not null check (sync_state in ('local', 'pending', 'synced')),
  deleted_at text,
  server_seq integer,
  created_at text not null,
  -- A location id is required exactly when the place is a pinned location.
  check ((place_kind = 'location') = (location_id is not null)),
  -- An entry made while signed out has no owner and is local. An owned entry is pending or synced.
  check ((owner_id is null) = (sync_state = 'local'))
);

create index if not exists local_entry_owner_logged_idx on local_entry (owner_id, logged_at);

create index if not exists local_entry_sync_idx on local_entry (sync_state);

create table if not exists sync_meta (
  key text primary key,
  value text not null
);

create table if not exists activity_outbox (
  day text primary key,
  occurred_at text not null,
  sent integer not null default 0 check (sent in (0, 1))
);

create table if not exists app_setting (
  key text primary key,
  value text not null
);
