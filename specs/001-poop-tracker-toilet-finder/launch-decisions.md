# Launch decisions

What Poopal uses in production in place of the development stand-ins (research.md section 9, task T159).
Each decision gets an owner and a date once it is made. Until then the recommendation is only a
recommendation. Prices and free tiers change, so confirm each provider's current terms when deciding.

| # | Decision | Development today | Recommendation | Owner | Decided |
|---|---|---|---|---|---|
| 1 | Map tiles | OpenFreeMap tiles with openstreetmap-style (decided) | OpenFreeMap | Beirun | 2026-12-25 |
| 2 | Geocoder | Public Nominatim | LocationIQ (Nominatim-compatible) | | |
| 3 | Hosting: API, database, photo storage | Docker Compose on a laptop | One small VPS running the same Compose file, with photos on Cloudflare R2 | | |
| 4 | Email provider | Mailpit | Postmark or Amazon SES | | |
| 5 | CI provider | GitHub Actions | GitHub Actions (already in use) | | |
| 6 | Session token storage | Tauri store plugin | Keep the store plugin for launch, review after | | |

## 1. Map tiles

**Decided on 2026-12-25 (owner: Beirun): OpenFreeMap tiles and fonts, drawn with
[openstreetmap-style](https://github.com/Beirun/openstreetmap-style)**, a Google Maps-like light and dark style
built from OpenFreeMap's Bright style. Done in T184:

- The two styles and their icon sheets are bundled in the app (`apps/mobile/src/lib/map-styles/`,
  `apps/mobile/public/map/sprites/`), copied at a pinned commit, so each app version ships the style it was
  tested with and nothing loads from GitHub. Only the tiles and fonts come from `https://tiles.openfreemap.org`.
- The Content Security Policy allows `https://tiles.openfreemap.org` in place of CARTO.
- The About section in Settings gives the credit the style's CC BY 4.0 design asks for: OpenFreeMap,
  OpenMapTiles, OpenStreetMap contributors.

OpenFreeMap is free and needs no key, but volunteers run it and there is no service agreement. If it ever
proves unreliable, MapTiler or Stadia Maps can serve the same OpenMapTiles data with a key, and the style's
sources would point there.

The options weighed:

| Option | Cost | Notes |
|---|---|---|
| **OpenFreeMap** (chosen, with openstreetmap-style) | Free, no key | OpenStreetMap vector tiles. No usage limits are published. Run by volunteers, so no service agreement |
| CARTO basemaps (the development default before T184) | Free for non-commercial use | Fine for development, not for a public app |
| MapTiler | Free tier, then paid | Hosted styles and an API key. Also offers geocoding |
| Stadia Maps | Free tier, then paid | Hosted styles, an API key, and a geocoder |
| Self-hosted Protomaps (PMTiles) | Storage and bandwidth only | Most control, and the styles are ours to maintain |

## 2. Geocoder

The API calls Nominatim for place search (`GET /v1/geocode`) and for the address of a new pin. The public
service allows about one request a second and is not meant for an app's traffic.

| Option | Cost | Notes |
|---|---|---|
| **LocationIQ** | Free tier, then paid | Speaks the Nominatim API, so only the address and a key change |
| Self-hosted Nominatim | A server with plenty of disk | Same API. A country extract is manageable; the whole planet needs a large server and hours of import |
| Self-hosted Photon | A server | Fast search on OpenStreetMap data, but a different API, so the geocoder service needs a second adapter |
| MapTiler or Stadia geocoding | Free tier, then paid | Different APIs. Worth it only if the same provider also serves the tiles |

**Recommendation: LocationIQ.** It is the smallest change: the API already speaks Nominatim, and the
proxy, caching, and one-call-a-second limit stay as they are. If the app grows past its paid tiers, a
self-hosted Nominatim for the countries in use is the next step, with the same API.

Code change: the Nominatim address is a default in `apps/api/src/services/geocoder.ts`. Make it a setting
(`GEOCODER_URL`) and add a key setting (`GEOCODER_KEY`).

## 3. Hosting

The API needs Node 24, PostgreSQL with PostGIS, S3-compatible storage for photos, and SMTP. The design
uses plain versions of each, so any host works.

| Option | Notes |
|---|---|
| **One VPS running Docker Compose** (for example Hetzner or DigitalOcean) | The same Compose file as development, with production settings. Cheapest, and nothing new to learn. Backups, updates, and TLS are ours to run |
| A platform (Fly.io, Railway, Render) | Deploys from the repository. Managed Postgres with PostGIS is available on most. Costs more as it grows |
| A cloud provider (AWS: ECS, RDS, S3) | Most robust and most to set up. More than this app needs at launch |

For photos, **Cloudflare R2** charges nothing for downloads, which suits an app whose photos are read far
more often than written. Backblaze B2 is the cheaper-storage alternative.

**Recommendation: one VPS with Docker Compose, a managed database backup, and R2 for photos.** Before that:

- Write a production Compose file (no dev ports, a reverse proxy with TLS in front of the API).
- Set every value the API demands in production (README, "Running it for real").
- Rate limits are counted in each API process's memory. With one API process that is correct. Moving
  them to the database is needed only if more than one runs.

## 4. Email provider

Only password reset emails are sent, a few at a time.

| Option | Notes |
|---|---|
| **Postmark** | Known for fast, reliable delivery of transactional email. Paid after a small free allowance |
| **Amazon SES** | Very cheap at any volume. Needs domain verification and leaving the sandbox |
| Resend or Brevo | Simple setup, generous free tiers |

**Recommendation: Postmark** for reliable delivery with the least setup, or **Amazon SES** if hosting
ends up on AWS. Either way, set up SPF, DKIM, and DMARC for the sending domain, so reset emails do not land
in spam. The API only needs `SMTP_HOST`, `SMTP_PORT`, and credentials.

## 5. CI provider

**Recommendation: GitHub Actions, already in use.** It has run every pull request since the first release,
and `.github/workflows/ci.yml` says the choice was still open. Recording this decision means updating that
comment and research.md section 9.

## 6. Session token storage

The session token sits in the Tauri store plugin's file inside the app's private data folder. Android
keeps that folder away from other apps, but the token is not encrypted at rest, so a rooted phone or an
unencrypted backup could expose it.

| Option | Notes |
|---|---|
| **Keep the store plugin for launch** | Works today on Android (checked in T017). Sessions can be revoked from the server |
| Android Keystore and iOS Keychain through a plugin | Encrypted by the system. Needs a maintained plugin for Tauri 2, or a small one of our own |
| Tauri Stronghold plugin | Official and encrypted, but heavy for one token and needs a password or key of its own |

**Recommendation: keep the store plugin for launch**, and exclude the app's data from cloud backups in the
Android manifest. Move to the system keychain once a maintained plugin exists, or when the app holds
anything more sensitive than a revocable session.

## Also before launch

These are not decisions but follow from them:

- **Content Security Policy** for the native window (research.md section 9). It has the tile host from
  decision 1 and needs the production API and photo storage addresses from decision 3.
- **Release builds:** an Android signing key, and a version code that follows the release tags.
- **A real phone:** Android was checked on an emulator only (README, "Native builds").
