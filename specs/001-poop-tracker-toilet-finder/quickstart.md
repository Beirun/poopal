# Quickstart and validation guide

How to run Poopal in development and check each user story end to end. It links to the contracts and the data model for details and does not repeat them.

## Prerequisites

- Docker with Docker Compose: enough to run and try the app
- To run the checks and the native shells: Node.js 24 LTS and pnpm, and Rust stable, 1.94 or newer
- For Android: Android Studio with an emulator or a device, plus the Tauri Android prerequisites
- For iOS: a Mac with Xcode (not available on Linux)

## Start the environment

```bash
docker compose up -d          # every service and the app; the first start loads the sample data
docker compose down           # stop everything, keeping the data
bash scripts/env.sh reset     # drop data and start again with the sample data (or pnpm env:reset)
```

| Service | Address |
|---------|---------|
| App (browser build) | http://localhost:1420 |
| API | http://localhost:8787 |
| PostgreSQL | localhost:5433 |
| MinIO console (S3 on port 9000) | http://localhost:9001 |
| Mailpit (caught emails) | http://localhost:8025 |

Each port can be moved in `.env` (`WEB_PORT`, `API_PORT`, and so on; see `README.md`).

Seed accounts (development only; the password is also in `README.md`):

| Account | Email | Role |
|---------|-------|------|
| Test user | `user@poopal.test` | user |
| Second test user | `user2@poopal.test` | user |
| Test admin | `admin@poopal.test` | admin |
| Second test admin | `admin2@poopal.test` | admin |

The seed also holds eight approved locations around one test area, seven pending suggestions (the second test user has exactly five, so their add button starts grayed out), and 36 demo accounts with a year of activity that give the admin charts a shape. The demo accounts have no password. Run `pnpm --filter @poopal/api seed` to load the seed again without resetting.

## Run the app

The stack serves the browser build at http://localhost:1420 (it uses SQLite in WebAssembly). The native shells need port 1420 for their own dev server:

```bash
docker compose stop web   # free port 1420
pnpm dev:tauri            # desktop window
pnpm dev:android          # Android emulator or device
```

In the browser build, set the fake position from the browser's developer tools or through the `?pos=lat,lng` URL parameter so the nearest-toilet list has something to show.

## Reaching the services from a device

`localhost` on an Android emulator or a phone is the device itself. Set the addresses in `.env` (copy `.env.example`):

| Where the app runs | `VITE_API_BASE_URL` |
|--------------------|---------------------|
| Browser or desktop window | `http://localhost:8787` |
| Android emulator | `http://10.0.2.2:8787` |
| A phone on the same network | `http://<your computer's LAN address>:8787` |

Also set `S3_PUBLIC_ENDPOINT` to an address the device can reach, so photo upload and download links work. Debug builds on Android allow cleartext HTTP to these hosts. Release builds use HTTPS only.

## Run the checks

```bash
pnpm lint          # ESLint, Prettier check, cargo fmt --check, cargo clippy
pnpm typecheck     # vue-tsc and tsc
pnpm test          # unit and component tests
pnpm test:integration   # API tests against the Docker services
pnpm test:e2e      # Playwright against the browser build and the Docker services
```

These are the commands CI runs on every pull request.

## Validation scenarios

Each scenario names the user story it proves. A tick means the expected result in the spec happened. The automated version of each one is an end-to-end test.

Validated on 2026-12-25 against a fresh `pnpm env:reset`: every step below happened as written, and the whole suite passed on that data (192 browser tests, 316 API integration tests, the unit and component tests, lint, and type check). The gaps this found are fixed in the guide above: the demo accounts and the second admin, the search note, and a query to check the admin counts. The steps that need a real phone (the native builds) are not part of this guide yet; see T156.

### Story 1 and 2: log an entry and say where

- [x] 1. Open the app signed out. The Dashboard shows a count of 0 and an empty history that points to Log new entry.
- [x] 2. Tap Log new entry. A full-screen drawer opens with Home first and Unpinned Location second, followed by the seeded toilets nearest to the fake position, closest first, with distances.
- [x] 3. Save entry is disabled. Tap Home, then Save entry. The history shows one entry with the place Home, and the count is 1.
- [x] 4. Log a second entry at a pinned toilet and a third as Unpinned Location. After the third, a dialog offers Add and No Thanks. Tap No Thanks and confirm the dialog closes.
- [x] 5. Switch the period through Today, This week, This month, This year, and a custom range. The count and the history change together.
- [x] 6. Close and reopen the app with the network off. All entries are still there (FR-024).
- [x] 7. Turn off location permission and open the drawer. Only Home and Unpinned Location show, with a short note, and saving still works.

### Story 3: calendar and chart

- [x] 1. With the entries above, log two more on the same day. The calendar shows a poop icon on that day with a badge of the day's count. Days without entries show nothing.
- [x] 2. Move the calendar to the previous month and back.
- [x] 3. Switch the chart between weekly, monthly, and yearly. Each shows one point per day. A period with no entries shows a flat line at zero.

### Story 4: the map

- [x] 1. Open the Map tab. Approved seeded toilets appear and no pending ones do.
- [x] 2. Zoom out. Nearby toilets merge into one icon with a count badge. Zoom in to split them.
- [x] 3. Tap a toilet. A half-screen drawer shows its details and the "N have entered here" icon. For a toilet where the signed-in user has no entries, the icon is gray. For the one logged in Story 1, it is active, and N includes the user.
- [x] 4. Tapping the icon does nothing (FR-035).
- [x] 5. Submit the search bar with a place name. The map moves there. A seeded toilet's name (for example "Plaza Lawton") always works. A street or city name needs the geocoder to reach the internet.

### Story 5: suggest a location

- [x] 1. Sign in as `user@poopal.test`. Tap the add button. It turns into an X, the search bar, list button, and tab bar slide away, and a prompt asks for a pin.
- [x] 2. Tap the map, then tap another spot to move the pin. The X turns into a checkmark.
- [x] 3. Tap the checkmark. A full-screen form opens. Fill it, add a photo, and tap Add Location. A toast slides down saying it was submitted for approval, and the hidden controls return.
- [x] 4. The new toilet does not show on the map. It shows in the list drawer as Pending.
- [x] 5. Repeat until 5 suggestions are pending. The add button turns gray. Tapping it shows a tooltip that explains the limit and does not start the flow.
- [x] 6. Signed out, tap the add button. A sign-in prompt appears.

### Story 6: list and details

- [x] 1. As the signed-in user, open the list drawer. It shows approved locations and the user's own suggestions with status labels. A long location text is cut off with an ellipsis.
- [x] 2. Tap a row. The drawer shows a small map with the pin, the bidet answer, floor, nearby, other details, photos, and status, with a back button. Back returns to the list at the same scroll position.

### Story 7: admin review

- [x] 1. Sign in as `admin@poopal.test` on a second window or device. Open the list drawer. Pending suggestions come first with check and X buttons. Decided rows have no buttons.
- [x] 2. Tap check on a pending row. A dialog names the location and says it will be approved, with Proceed, Cancel, and a progress bar counting down from 10 seconds.
- [x] 3. Wait out the countdown. The dialog closes and the row stays pending. Open it again and tap Cancel. The row stays pending. Open it a third time and tap Proceed. The row becomes Approved.
- [x] 4. Without refreshing, the suggesting user's list shows Approved within 2 seconds, and the location appears on their map. Their pending count drops and their add button returns to normal if it was gray.
- [x] 5. Open the same pending row on two admin windows. Confirm in the first. In the second, confirming shows that it was already decided and changes nothing.

### Story 8: admin analytics

- [x] 1. As the admin, open the Dashboard. It shows the four counts, a registered-users line chart, and an active-users bar chart, and no personal tracking views.
- [x] 2. Compare each count with the database: users active today, new users today, approved locations, pending locations. For example:

   ```bash
   docker compose exec postgres psql -U poopal -d poopal -c "select
     (select count(*) from activity_record where day = current_date) as active_today,
     (select count(*) from \"user\" where created_at >= current_date) as new_today,
     (select count(*) from toilet_location where status = 'approved') as approved,
     (select count(*) from toilet_location where status = 'pending') as pending"
   ```
- [x] 3. Switch the bar chart between per day, per month, and per year. Days without activity have a bar of height zero.
- [x] 4. As a regular user, confirm the Dashboard never shows these figures, and that calling `/v1/admin/analytics/summary` returns 403.

### Story 9: settings and accounts

- [x] 1. Signed out, open Settings. A row with Sign in and Sign up replaces Logout.
- [x] 2. Sign up a new account with entries already logged on the device. After sign-in, those entries appear once each in the history, and a second device shows them too (FR-026).
- [x] 3. Turn on dark mode and restart. The dark look is remembered.
- [x] 4. On the sign-in form, use Forgot password. The email shows up in Mailpit. Open the link, set a new password, and sign in with it. Using the same link again is rejected.
- [x] 5. Turn the network off, log an entry while signed in, and confirm it shows at once. Turn the network on and confirm it reaches the account (FR-025).
- [x] 6. Open Account settings and delete the account with the password. The entries and personal details are gone, and the locations the user suggested remain with no name. An admin account shows no Delete account action.
- [x] 7. Sign out. The device shows only entries made while signed out.

## Where to look when something fails

- API contract and error codes: [contracts/openapi.yaml](./contracts/openapi.yaml)
- Live events: [contracts/realtime-events.md](./contracts/realtime-events.md)
- Tables, rules, and state changes: [data-model.md](./data-model.md)
- Why each tool was chosen: [research.md](./research.md)
