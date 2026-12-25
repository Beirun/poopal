# Launch decisions

What Poopal uses in production in place of the development stand-ins (research.md section 9, task T159).
All six were decided on 2026-12-25, choosing free options throughout. Free tiers have limits, usually no
uptime promise, and change over time, so check each provider's current terms when setting it up.

| # | Decision | Chosen | Owner | Decided |
|---|---|---|---|---|
| 1 | Map tiles | OpenFreeMap tiles with the bundled openstreetmap-style | Beirun | 2026-12-25 |
| 2 | Geocoder | LocationIQ's free tier | Beirun | 2026-12-25 |
| 3 | Hosting: API, database, photo storage | An Oracle Cloud Always Free server running the same Compose file, with photos on Cloudflare R2's free tier | Beirun | 2026-12-25 |
| 4 | Email provider | Resend's free plan | Beirun | 2026-12-25 |
| 5 | CI provider | GitHub Actions (free for public repositories) | Beirun | 2026-12-25 |
| 6 | Session token storage | The Tauri store plugin, with the app's data kept out of Android backups | Beirun | 2026-12-25 |

The only cost is a domain name (about $10 a year), needed for HTTPS and for sending email.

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

**Decided: LocationIQ's free tier.** It speaks the Nominatim API the code already uses, and its free tier
allows far more requests than a new app makes: the search bar only searches on enter, and the API caches
results and makes at most one call a second. Done in T186: the address and the key are settings
(`GEOCODER_URL=https://us1.locationiq.com/v1`, `GEOCODER_KEY`), and the API refuses to start in production on
the public Nominatim service, whose rules do not allow an app's traffic.

If usage outgrows the free tier, a self-hosted Nominatim for the countries in use keeps the same API, so only
the address changes.

| Option | Cost | Notes |
|---|---|---|
| **LocationIQ** (chosen) | Free tier, then paid | Speaks the Nominatim API, so only the address and a key change |
| Photon's public server | Free, fair use | No key, but a different API that needs a second adapter, and no promise of service |
| Self-hosted Nominatim | A server with plenty of disk | Same API. A country extract is manageable; the whole planet is a large import |
| Public Nominatim | Free | For light use only. Development uses it, production refuses it |

## 3. Hosting

**Decided: an Oracle Cloud Always Free server running the same Docker Compose stack, with photos on Cloudflare
R2's free tier.** Oracle's free ARM server has enough memory for the API and PostgreSQL with PostGIS, so
production runs what development runs. R2's free tier covers several gigabytes of photos and charges nothing
for downloads.

Things to know:

- Oracle asks for a card at sign-up, although the free tier is not charged. Free servers can be scarce in some
  regions, and Oracle may reclaim servers it considers idle.
- Backups, updates, and HTTPS are ours to run. Plan a nightly database dump copied to R2.
- If Oracle's limits become a problem, a small paid server (Hetzner, about $5 a month) runs the same Compose
  file unchanged.

Still to do before launch: a production Compose file (no development ports, a reverse proxy with HTTPS in
front of the API), the server, the R2 bucket, and every setting the API requires in production (README,
"Running it for real"). Rate limits are counted in each API process's memory, which is correct with one API
process.

| Option | Cost | Notes |
|---|---|---|
| **Oracle Cloud Always Free + R2** (chosen) | Free | Same stack as development. The quirks above |
| Render, Neon, Supabase free plans | Free | Pause or sleep when idle, and spread the app across three services |
| A home server behind Cloudflare Tunnel | Free | Up only while the home internet and power are |
| A small paid server (Hetzner, DigitalOcean) | About $5 a month | The fallback. Same Compose file |

## 4. Email provider

**Decided: Resend's free plan.** The app only sends password reset emails, and the free plan's daily and
monthly caps are far above that. Set up SPF, DKIM, and DMARC for the sending domain, so reset emails do not
land in spam (Resend walks through it, and it costs nothing).

Code it needs: the mailer has to sign in to the SMTP server and send from the verified domain. That is T188
(`SMTP_USER`, `SMTP_PASSWORD`, and the sender address as settings).

| Option | Cost | Notes |
|---|---|---|
| **Resend** (chosen) | Free plan | Simple setup, SMTP and an API |
| Brevo | Free plan | A daily cap, also enough for resets |
| Postmark | A tiny free allowance, then paid | Known for delivery, but not free |
| Amazon SES | Very cheap | More setup, best if hosting is on AWS |

## 5. CI provider

**Decided: GitHub Actions**, which has run every pull request since the first release and is free for public
repositories. The branch protection on `main` and `staging` depends on its three checks.

## 6. Session token storage

**Decided: keep the Tauri store plugin for launch, with the app's data kept out of Android backups.** The
token sits in the app's private folder, which other apps cannot read, and sessions can be revoked from the
server. Done in T187: the manifest turns off backups and excludes every domain from cloud backups and
device-to-device transfers, so the token and the device database never leave the phone that way.

Move the token to the system keychain once a maintained Tauri plugin exists, or when the app holds anything
more sensitive than a revocable session.

| Option | Notes |
|---|---|
| **The store plugin, no backups** (chosen) | Works today on Android (checked in T017) |
| Android Keystore and iOS Keychain through a plugin | Encrypted by the system. Needs a maintained plugin for Tauri 2 |
| Tauri Stronghold plugin | Official and encrypted, but heavy for one token |

## Also before launch

These are not decisions but follow from them:

- **Content Security Policy** for the native window (research.md section 9). It has the tile host from
  decision 1 and needs the production API and photo storage addresses from decision 3.
- **Release builds:** an Android signing key, and a version code that follows the release tags.
- **A real phone:** Android was checked on an emulator only (README, "Native builds").
